import { describe, expect, it } from 'vitest';
import {
  SECTS,
  SECT_JOIN_STONES,
  SECT_QUESTS,
  SECT_RANKS,
  SECT_QUEST_COOLDOWN_MS,
  TOURNAMENT_COOLDOWN_MS,
  TOURNAMENT_ROUNDS,
  defaultSect,
  ensureSect,
  holdTournament,
  joinSect,
  questCooldownLeft,
  sectDef,
  sectForElement,
  sectOf,
  sectQuestCheck,
  sectRankName,
  sectRankOf,
  takeSectQuest,
  tournamentCooldownLeft,
  tournamentOpponentPower,
  tournamentPower,
} from '../src/core/sect';
import { itemCount, pillKey } from '../src/core/arts';
import { rollCharacter } from '../src/core/character';
import { createNewGame } from '../src/core/game';
import { simulate } from '../src/sim/simulate';
import type { GameState } from '../src/core/types';

function makeState(seed = 99): GameState {
  const d = rollCharacter(20261231);
  d.name = '宗门试炼者';
  const { state } = createNewGame(d, seed);
  state.character.spiritStones = 100;
  return state;
}

/** 造一个足以在大比夺冠的高战力状态 */
function makeStrongState(): GameState {
  const state = makeState();
  joinSect(state, 'qingyun');
  state.sect!.contribution = 100;
  state.character.realmIndex = 5;
  state.character.attributes = {
    ...state.character.attributes,
    physique: 30,
    comprehension: 30,
    luck: 30,
    mind: 30,
  };
  state.arts.weapon = { id: 'sword_cold', name: '寒霜剑', quality: 'high', bonus: 18 };
  return state;
}

describe('宗门 · 规则层（阶段 10）', () => {
  it('宗门目录：三大宗门、id 唯一、五行推荐宗门正确', () => {
    expect(SECTS).toHaveLength(3);
    const ids = SECTS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(['qingyun', 'danxia', 'xuanming']);
    for (const s of SECTS) {
      expect(s.name.length).toBeGreaterThan(0);
      expect(s.gift.length).toBeGreaterThan(0);
      expect(sectDef(s.id)).toBe(s);
    }
    expect(sectDef(null)).toBeNull();
    expect(sectDef('nope')).toBeNull();
    expect(sectForElement('fire').id).toBe('danxia');
    expect(sectForElement('wood').id).toBe('danxia');
    expect(sectForElement('water').id).toBe('xuanming');
    expect(sectForElement('metal').id).toBe('qingyun');
    expect(sectForElement('earth').id).toBe('qingyun');
  });

  it('位阶阈值：外门/内门/真传/执法长老/副宗主', () => {
    expect(SECT_RANKS.map((r) => r.name)).toEqual(['外门弟子', '内门弟子', '真传弟子', '执法长老', '副宗主']);
    expect(sectRankOf(0)).toBe(0);
    expect(sectRankOf(79)).toBe(0);
    expect(sectRankOf(80)).toBe(1);
    expect(sectRankOf(219)).toBe(1);
    expect(sectRankOf(220)).toBe(2);
    expect(sectRankOf(500)).toBe(3);
    expect(sectRankOf(1000)).toBe(4);
    expect(sectRankOf(99999)).toBe(4);
  });

  it('ensureSect：旧存档缺字段时补默认值，非法宗门 id 被清空', () => {
    const state = makeState();
    delete state.sect;
    expect(ensureSect(state)).toEqual(defaultSect());
    expect(state.sect).toEqual(defaultSect());
    state.sect = { ...defaultSect(), id: 'ghost_sect', contribution: 50 };
    ensureSect(state);
    expect(state.sect?.id).toBeNull();
    expect(state.sect.contribution).toBe(50);
    expect(sectOf(state)).toBeNull();
  });

  it('拜入宗门：发放灵石与赠礼、贡献 +10、重投本宗被拒（阶段26起可献礼转投他门）', () => {
    const state = makeState();
    const beforeStones = state.character.spiritStones;
    const res = joinSect(state, 'danxia');
    expect(res.ok).toBe(true);
    expect(res.msg).toContain('拜入「丹霞谷」');
    expect(res.msg).toContain('灵石 +30');
    expect(state.character.spiritStones).toBe(beforeStones + SECT_JOIN_STONES);
    expect(itemCount(state, 'herb_dew')).toBe(2);
    expect(itemCount(state, 'herb_fire')).toBe(2);
    expect(state.sect?.id).toBe('danxia');
    expect(state.sect?.contribution).toBe(10);
    expect(sectOf(state)?.name).toBe('丹霞谷');
    expect(sectRankName(state)).toBe('外门弟子');

    const again = joinSect(state, 'danxia');
    expect(again.ok).toBe(false);
    expect(again.msg).toContain('无需重复拜入');
    const switched = joinSect(state, 'qingyun');
    expect(switched.ok).toBe(true);
    expect(switched.msg).toContain('转投');
    expect(state.sect?.id).toBe('qingyun');

    const bad = joinSect(makeState(), 'no_such_sect');
    expect(bad.ok).toBe(false);
    expect(bad.msg).toBe('并无此宗门。');
  });

  it('宗门任务：未入宗、境界、材料、丹药、位阶、冷却的拦截提示', () => {
    const state = makeState();
    expect(sectQuestCheck(state, 'q_patrol')).toEqual({ ok: false, hint: '尚未拜入宗门。' });
    expect(takeSectQuest(state, 'q_patrol').ok).toBe(false);
    expect(sectQuestCheck(state, 'nope')).toEqual({ ok: false, hint: '并无此任务。' });

    joinSect(state, 'qingyun');
    expect(sectQuestCheck(state, 'q_patrol')).toEqual({ ok: true, hint: '可接取' });
    expect(sectQuestCheck(state, 'q_gather').hint).toContain('尚缺 凝露草 ×2（现有 0）');
    expect(sectQuestCheck(state, 'q_alchemy').hint).toBe('需达到「炼气」境界。');
    expect(sectQuestCheck(state, 'q_hunt').hint).toBe('需达到「筑基」境界。');

    state.character.realmIndex = 2;
    expect(sectQuestCheck(state, 'q_alchemy').hint).toBe('尚缺丹药 ×1。');
    expect(sectQuestCheck(state, 'q_hunt').hint).toBe('需为「内门弟子」以上。');
  });

  it('完成巡山护道：贡献/灵石/修为增加，并进入冷却', () => {
    const state = makeState();
    joinSect(state, 'qingyun');
    const before = {
      stones: state.character.spiritStones,
      cultivation: state.character.cultivation,
    };
    const res = takeSectQuest(state, 'q_patrol');
    expect(res.ok).toBe(true);
    expect(res.msg).toBe('完成「巡山护道」：贡献 +15，灵石 +20，修为 +6。');
    expect(state.sect?.contribution).toBe(25);
    expect(state.sect?.questsDone).toBe(1);
    expect(state.character.spiritStones).toBe(before.stones + 20);
    expect(state.character.cultivation).toBe(before.cultivation + 6);
    expect(questCooldownLeft(state, 'q_patrol')).toBe(SECT_QUEST_COOLDOWN_MS);
    expect(sectQuestCheck(state, 'q_patrol').hint).toBe('尚需再候 60 息方可再接此务。');
    const again = takeSectQuest(state, 'q_patrol');
    expect(again.ok).toBe(false);
    expect(again.msg).toBe('尚需再候 60 息方可再接此务。');

    state.playTimeMs += SECT_QUEST_COOLDOWN_MS;
    expect(questCooldownLeft(state, 'q_patrol')).toBe(0);
    expect(sectQuestCheck(state, 'q_patrol').ok).toBe(true);
  });

  it('上交灵材与献纳丹药：扣除对应物品并获得奖励', () => {
    const state = makeState();
    joinSect(state, 'danxia'); // 入门赠礼含凝露草 ×2
    expect(itemCount(state, 'herb_dew')).toBe(2);
    const g = takeSectQuest(state, 'q_gather');
    expect(g.ok).toBe(true);
    expect(g.msg).toContain('完成「上交灵材」：贡献 +25，灵石 +30，修为 +8。');
    expect(itemCount(state, 'herb_dew')).toBe(0);
    expect(state.sect?.contribution).toBe(35);

    state.character.realmIndex = 1;
    state.inventory[pillKey('pill_heal', 'low')] = 1;
    const a = takeSectQuest(state, 'q_alchemy');
    expect(a.ok).toBe(true);
    expect(a.msg).toContain('完成「献纳丹药」：贡献 +30，灵石 +36，修为 +10。');
    expect(itemCount(state, pillKey('pill_heal', 'low'))).toBe(0);
    expect(state.sect?.contribution).toBe(65);
  });

  it('贡献跨过位阶阈值时提示晋升', () => {
    const state = makeState();
    joinSect(state, 'qingyun');
    state.sect!.contribution = 70;
    const res = takeSectQuest(state, 'q_patrol');
    expect(res.ok).toBe(true);
    expect(res.msg).toContain('贡献卓著，晋升为「内门弟子」！');
    expect(sectRankName(state)).toBe('内门弟子');
  });

  it('除妖试炼：需要筑基 + 内门弟子，奖励最高', () => {
    const state = makeState();
    joinSect(state, 'qingyun');
    state.character.realmIndex = 2;
    state.sect!.contribution = 80;
    expect(sectQuestCheck(state, 'q_hunt').ok).toBe(true);
    const before = state.character.spiritStones;
    const res = takeSectQuest(state, 'q_hunt');
    expect(res.ok).toBe(true);
    expect(res.msg).toContain('完成「除妖试炼」：贡献 +50，灵石 +60，修为 +16。');
    expect(state.sect?.contribution).toBe(130);
    expect(state.character.spiritStones).toBe(before + 60);
  });

  it('宗门大比：三胜夺魁获得最高赏赐并记录夺冠', () => {
    const state = makeStrongState();
    const power = tournamentPower(state);
    expect(power).toBeGreaterThan(tournamentOpponentPower(state, 2));
    const before = {
      stones: state.character.spiritStones,
      cultivation: state.character.cultivation,
      contribution: state.sect!.contribution,
    };
    const res = holdTournament(state);
    expect(res.ok).toBe(true);
    expect(res.rounds).toBe(TOURNAMENT_ROUNDS);
    expect(res.wins).toBe(TOURNAMENT_ROUNDS);
    expect(res.log).toHaveLength(TOURNAMENT_ROUNDS);
    expect(res.log[0]).toContain('第 1 场：我方战力');
    expect(res.msg).toBe('宗门大比：3 胜，力压群雄夺得头名！贡献 +90，灵石 +110，修为 +35。');
    expect(state.sect?.contribution).toBe(before.contribution + 90);
    expect(state.sect?.tournaments).toBe(1);
    expect(state.sect?.tournamentWins).toBe(1);
    expect(state.character.spiritStones).toBe(before.stones + 110);
    expect(state.character.cultivation).toBe(before.cultivation + 35);

    // 冷却中不可再战
    expect(tournamentCooldownLeft(state)).toBe(TOURNAMENT_COOLDOWN_MS);
    const cooling = holdTournament(state);
    expect(cooling.ok).toBe(false);
    expect(cooling.msg).toBe('大比方歇，尚需再候 60 息。');
    expect(state.sect?.tournaments).toBe(1);
  });

  it('宗门大比：弱者首战失利无赏赐，只记参赛', () => {
    const state = makeState();
    expect(holdTournament(state).msg).toBe('尚未拜入宗门。');
    joinSect(state, 'qingyun');
    state.character.attributes = { physique: 1, comprehension: 1, luck: 1, mind: 1 };
    expect(tournamentPower(state)).toBeLessThan(tournamentOpponentPower(state, 0));
    const before = state.character.spiritStones;
    const res = holdTournament(state);
    expect(res.ok).toBe(false);
    expect(res.wins).toBe(0);
    expect(res.rounds).toBe(1);
    expect(res.msg).toBe('宗门大比：首战失利，未得赏赐，且候来日再战。');
    expect(state.sect?.tournaments).toBe(1);
    expect(state.sect?.tournamentWins).toBe(0);
    expect(state.sect?.contribution).toBe(10);
    expect(state.character.spiritStones).toBe(before);
  });

  it('宗门大比：部分胜场按胜场结算，落败即止', () => {
    const state = makeState();
    joinSect(state, 'qingyun');
    state.character.realmIndex = 0;
    state.character.attributes = { physique: 22, comprehension: 22, luck: 22, mind: 22 };
    const power = tournamentPower(state);
    const opp0 = tournamentOpponentPower(state, 0);
    expect(power).toBeGreaterThanOrEqual(opp0);
    const opp1 = tournamentOpponentPower(state, 1);
    expect(power).toBeLessThan(opp1);
    const res = holdTournament(state);
    expect(res.wins).toBe(1);
    expect(res.rounds).toBe(2);
    expect(res.ok).toBe(true);
    expect(res.msg).toContain('宗门大比：1 胜！贡献 +25，灵石 +30，修为 +10。');
    expect(state.sect?.tournaments).toBe(1);
    expect(state.sect?.tournamentWins).toBe(0);
  });

  it('宗门目录的任务定义完整且 id 唯一', () => {
    const ids = SECT_QUESTS.map((q) => q.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(['q_patrol', 'q_gather', 'q_alchemy', 'q_hunt']);
    for (const q of SECT_QUESTS) {
      expect(q.contribution).toBeGreaterThan(0);
      expect(q.stones).toBeGreaterThan(0);
      expect(q.cultivation).toBeGreaterThan(0);
      expect(q.cooldownMs).toBe(SECT_QUEST_COOLDOWN_MS);
    }
  });

  it('批量模拟器接入宗门：每世入宗并产生宗门任务与大比记录', async () => {
    const run = await simulate({ games: 5, seed: 20261231, maxSteps: 400 });
    expect(run.summary.games).toBe(5);
    expect(run.summary.lives).toHaveLength(5);
    for (const life of run.summary.lives) {
      expect(life.sectId).toBeTruthy();
      expect(['qingyun', 'danxia', 'xuanming']).toContain(life.sectId);
      expect(life.sectQuests).toBeGreaterThan(0);
      expect(life.tournaments).toBeGreaterThan(0);
      expect(life.tournamentWins).toBeLessThanOrEqual(life.tournaments);
    }
    const t = run.summary.totals;
    expect(t.sectQuests).toBe(run.summary.lives.reduce((a, l) => a + l.sectQuests, 0));
    expect(t.tournaments).toBe(run.summary.lives.reduce((a, l) => a + l.tournaments, 0));
    expect(t.tournamentWins).toBe(run.summary.lives.reduce((a, l) => a + l.tournamentWins, 0));
    expect(t.sectQuests).toBeGreaterThan(0);
    expect(t.tournaments).toBeGreaterThan(0);

    const again = await simulate({ games: 5, seed: 20261231, maxSteps: 400 });
    expect(again.summary.hash).toBe(run.summary.hash);
  });
});
