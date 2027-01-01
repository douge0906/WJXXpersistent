import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DIFFICULTY,
  DIFFICULTIES,
  DIFFICULTY_IDS,
  ELITE_DAMAGE_MULT,
  ELITE_HP_MULT,
  ELITE_REWARD_MULT,
  difficultyDef,
  difficultyLabel,
  difficultyRewardMult,
  difficultySpawnOptions,
  normalizeDifficulty,
} from '../src/core/difficulty';
import {
  ENEMY_BASE,
  ENEMY_KINDS,
  ENEMY_NAMES,
  ENEMY_REWARDS,
  combatReward,
  createEnemy,
  enemyKindsForPoi,
  spawnEnemies,
  type EnemyKind,
} from '../src/core/combat';
import { ENEMY_ELEMENT } from '../src/core/sword';
import { createNewGame } from '../src/core/game';
import { rollCharacter } from '../src/core/character';
import { defaultMeta, loadGameFromSlot, saveGameToSlot, setActiveSlot } from '../src/core/save';
import { createRng } from '../src/core/rng';
import { CODEX_ENTRIES, codexProgress } from '../src/core/codex';
import { simulate, simulateCombat } from '../src/sim/simulate';
import type { CharacterDraft, GameState } from '../src/core/types';

function draft(): CharacterDraft {
  const d = rollCharacter(2026);
  d.name = '顾长歌';
  d.spiritRoot = '伪灵根';
  d.attributes = { physique: 50, comprehension: 50, luck: 50, mind: 50 };
  return d;
}

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => Array.from(data.keys())[i] ?? null,
    removeItem: (k) => {
      data.delete(k);
    },
    setItem: (k, v) => {
      data.set(k, v);
    },
  };
}

describe('战斗难度（阶段 12）', () => {
  it('难度目录：四档难度、标签与默认值', () => {
    expect(DIFFICULTY_IDS).toEqual(['easy', 'normal', 'hard', 'nightmare']);
    expect(DIFFICULTIES.map((d) => d.name)).toEqual(['轻松', '标准', '艰难', '炼狱']);
    expect(DEFAULT_DIFFICULTY).toBe('normal');
    expect(difficultyLabel('nightmare')).toBe('炼狱');
    expect(difficultyLabel(undefined)).toBe('标准');
    expect(difficultyDef('hard').id).toBe('hard');
    expect(normalizeDifficulty('hard')).toBe('hard');
    expect(normalizeDifficulty('bogus')).toBe('normal');
    expect(normalizeDifficulty(null)).toBe('normal');
    // 数值递增：难度越高，敌人越强、精英越多
    const hp = DIFFICULTIES.map((d) => d.enemyHp);
    const dmg = DIFFICULTIES.map((d) => d.enemyDamage);
    const elite = DIFFICULTIES.map((d) => d.eliteChance);
    expect(hp).toEqual([...hp].sort((a, b) => a - b));
    expect(dmg).toEqual([...dmg].sort((a, b) => a - b));
    expect(elite).toEqual([...elite].sort((a, b) => a - b));
    expect(difficultySpawnOptions('hard')).toEqual({
      hpMult: difficultyDef('hard').enemyHp,
      damageMult: difficultyDef('hard').enemyDamage,
      eliteChance: difficultyDef('hard').eliteChance,
    });
    expect(difficultyRewardMult('normal')).toBe(1);
    expect(difficultyRewardMult('nightmare')).toBeGreaterThan(difficultyRewardMult('normal'));
  });

  it('敌人种类扩充为 9 种：新增鬼修、傀儡、魔将，且都有基础数值、奖励与五行属性', () => {
    expect(ENEMY_KINDS).toHaveLength(9);
    for (const k of ['ghost', 'puppet', 'demonLord'] as EnemyKind[]) {
      expect(ENEMY_KINDS).toContain(k);
      expect(ENEMY_BASE[k].hp).toBeGreaterThan(0);
      expect(ENEMY_BASE[k].damage).toBeGreaterThan(0);
      expect(ENEMY_REWARDS[k].stones).toBeGreaterThan(0);
      expect(ENEMY_ELEMENT[k]).toBeTruthy();
    }
    expect(ENEMY_NAMES.ghost).toBe('鬼修');
    expect(ENEMY_NAMES.puppet).toBe('傀儡');
    expect(ENEMY_NAMES.demonLord).toBe('魔将');
    expect(ENEMY_BASE.demonLord.hp).toBeGreaterThan(ENEMY_BASE.puppet.hp);
    expect(ENEMY_BASE.puppet.hp).toBeGreaterThan(ENEMY_BASE.ghost.hp);
  });

  it('createEnemy 应用难度倍率与精英加成', () => {
    const rng = createRng(1);
    const plain = createEnemy('bandit', 0, 0, 0, rng);
    expect(plain.name).toBe('山匪');
    expect(plain.elite).toBe(false);
    expect(plain.maxHp).toBe(ENEMY_BASE.bandit.hp);
    expect(plain.damage).toBe(ENEMY_BASE.bandit.damage);

    const hard = createEnemy('bandit', 0, 0, 0, rng, undefined, difficultySpawnOptions('hard'));
    expect(hard.maxHp).toBe(Math.round(ENEMY_BASE.bandit.hp * difficultyDef('hard').enemyHp));
    expect(hard.damage).toBe(Math.round(ENEMY_BASE.bandit.damage * difficultyDef('hard').enemyDamage));
    expect(hard.elite).toBe(false);

    const elite = createEnemy('bandit', 0, 0, 0, rng, undefined, { hpMult: 2, damageMult: 2, elite: true });
    expect(elite.name).toBe('精英·山匪');
    expect(elite.elite).toBe(true);
    expect(elite.maxHp).toBe(Math.round(ENEMY_BASE.bandit.hp * 2 * ELITE_HP_MULT));
    expect(elite.damage).toBe(Math.round(ENEMY_BASE.bandit.damage * 2 * ELITE_DAMAGE_MULT));
    expect(elite.maxHp).toBeGreaterThan(hard.maxHp);
  });

  it('spawnEnemies 按精英概率生成精英；难度越高敌人越强', () => {
    const kinds: EnemyKind[] = ['bandit', 'rogue', 'demonCultivator'];
    const easy = spawnEnemies(kinds, { x: 0, y: 0 }, 0, createRng(7), {
      ...difficultySpawnOptions('easy'),
      eliteChance: 0,
    });
    const nightmare = spawnEnemies(kinds, { x: 0, y: 0 }, 0, createRng(7), {
      ...difficultySpawnOptions('nightmare'),
      eliteChance: 0,
    });
    expect(easy.every((e) => !e.elite)).toBe(true);
    expect(nightmare.every((e) => !e.elite)).toBe(true);
    for (let i = 0; i < kinds.length; i++) {
      expect(nightmare[i].maxHp).toBeGreaterThan(easy[i].maxHp);
      expect(nightmare[i].damage).toBeGreaterThan(easy[i].damage);
    }
    const allElite = spawnEnemies(kinds, { x: 0, y: 0 }, 0, createRng(7), {
      hpMult: 1,
      damageMult: 1,
      eliteChance: 1,
    });
    expect(allElite.every((e) => e.elite)).toBe(true);
    expect(allElite[0].name.startsWith('精英·')).toBe(true);
  });

  it('combatReward 按敌人种类 × 精英 × 难度结算', () => {
    const group: Array<{ kind: EnemyKind; elite: boolean }> = [
      { kind: 'bandit', elite: false },
      { kind: 'bandit', elite: true },
      { kind: 'wolf', elite: false },
    ];
    const baseStones =
      ENEMY_REWARDS.bandit.stones * (1 + ELITE_REWARD_MULT) + ENEMY_REWARDS.wolf.stones;
    const baseCult =
      ENEMY_REWARDS.bandit.cultivation * (1 + ELITE_REWARD_MULT) + ENEMY_REWARDS.wolf.cultivation;
    expect(combatReward(group, 'normal')).toEqual({
      stones: Math.round(baseStones),
      cultivation: Math.round(baseCult),
    });
    const hard = combatReward(group, 'hard');
    const nightmare = combatReward(group, 'nightmare');
    expect(hard.stones).toBe(Math.round(baseStones * difficultyDef('hard').rewardMult));
    expect(nightmare.stones).toBeGreaterThan(hard.stones);
    expect(nightmare.cultivation).toBeGreaterThan(0);
    expect(combatReward([], 'nightmare')).toEqual({ stones: 0, cultivation: 0 });
  });

  it('enemyKindsForPoi：低境界保持原有敌人组合', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const rng = createRng(seed);
      expect(enemyKindsForPoi('den', rng, 0).every((k) => ['wolf', 'serpent', 'tiger'].includes(k))).toBe(true);
      expect(enemyKindsForPoi('vein', rng, 0).every((k) => ['serpent', 'tiger'].includes(k))).toBe(true);
      expect(enemyKindsForPoi('ruin', rng, 0).every((k) => ['bandit', 'rogue'].includes(k))).toBe(true);
      expect(enemyKindsForPoi('secret', rng, 0).every((k) => ['demonCultivator', 'rogue'].includes(k))).toBe(true);
      expect(enemyKindsForPoi('village', rng, 9)).toEqual(['bandit']);
    }
  });

  it('enemyKindsForPoi：高境界会出现鬼修、傀儡、魔将', () => {
    const seen = new Set<EnemyKind>();
    for (let seed = 1; seed <= 200; seed++) {
      const rng = createRng(seed);
      for (const kind of ['den', 'vein', 'ruin', 'secret']) {
        for (const k of enemyKindsForPoi(kind, rng, 6)) seen.add(k);
      }
    }
    expect(seen.has('ghost')).toBe(true);
    expect(seen.has('puppet')).toBe(true);
    expect(seen.has('demonLord')).toBe(true);
    for (const k of seen) expect(ENEMY_KINDS).toContain(k);
  });

  it('图鉴自动收录新敌人与魔君掉落物（共 60 项）', () => {
    const ids = CODEX_ENTRIES.map((e) => e.id);
    expect(ids).toContain('enemy:ghost');
    expect(ids).toContain('enemy:puppet');
    expect(ids).toContain('enemy:demonLord');
    expect(CODEX_ENTRIES).toHaveLength(60);
    expect(codexProgress(defaultMeta()).total).toBe(60);
  });

  it('新局默认标准难度，可指定难度；旧存档缺失或非法难度时归一化为标准', () => {
    const normal = createNewGame(draft(), 1);
    expect(normal.state.difficulty).toBe('normal');
    const hard = createNewGame(draft(), 1, 'hard');
    expect(hard.state.difficulty).toBe('hard');
    const nightmare = createNewGame(draft(), 1, 'nightmare');
    expect(nightmare.state.difficulty).toBe('nightmare');
  });

  it('存档读写保留难度，非法值归一化', () => {
    const store = memoryStorage();
    const prev = globalThis.localStorage;
    Object.defineProperty(globalThis, 'localStorage', { value: store, configurable: true });
    try {
      setActiveSlot(1);
      const { state } = createNewGame(draft(), 4242, 'hard');
      expect(saveGameToSlot(1, state)).toBe(true);
      expect(loadGameFromSlot(1)?.difficulty).toBe('hard');

      const bad = JSON.parse(store.getItem('wjxx.save.v3.slot1')!) as GameState;
      bad.difficulty = 'bogus' as never;
      store.setItem('wjxx.save.v3.slot1', JSON.stringify(bad));
      expect(loadGameFromSlot(1)?.difficulty).toBe('normal');

      delete bad.difficulty;
      store.setItem('wjxx.save.v3.slot1', JSON.stringify(bad));
      expect(loadGameFromSlot(1)?.difficulty).toBe('normal');
    } finally {
      Object.defineProperty(globalThis, 'localStorage', { value: prev, configurable: true });
    }
  });

  it('simulateCombat 受难度影响：同一场景下炼狱更难', () => {
    const makeState = (difficulty: 'easy' | 'nightmare'): GameState => {
      const { state } = createNewGame(draft(), 111, difficulty);
      state.character.mp = 0;
      state.character.realmIndex = 0;
      state.character.attributes = { physique: 20, comprehension: 20, luck: 20, mind: 20 };
      state.character.maxHp = 60 + Math.round(20 * 1.2);
      state.character.hp = state.character.maxHp;
      state.character.maxMp = 40 + Math.round(20 * 1.1);
      return state;
    };
    const easy = simulateCombat(makeState('easy'), ['demonCultivator', 'rogue', 'bandit'], createRng(99));
    const nightmare = simulateCombat(makeState('nightmare'), ['demonCultivator', 'rogue', 'bandit'], createRng(99));
    expect(easy.won).toBe(true);
    expect(nightmare.won).toBe(false);
    expect(nightmare.kills).toBeLessThanOrEqual(easy.kills);
  });

  it('模拟器：难度写入摘要且影响结果与哈希，炼狱会出现战败', async () => {
    const normal = await simulate({ games: 20, seed: 20261231, difficulty: 'normal' });
    const nightmare = await simulate({ games: 20, seed: 20261231, difficulty: 'nightmare' });
    expect(normal.summary.difficulty).toBe('normal');
    expect(normal.summary.difficultyName).toBe('标准');
    expect(nightmare.summary.difficulty).toBe('nightmare');
    expect(nightmare.summary.difficultyName).toBe('炼狱');
    expect(normal.summary.hash).not.toBe(nightmare.summary.hash);
    expect(normal.summary.ended).toBe(20);
    expect(nightmare.summary.ended).toBe(20);
    expect(normal.summary.totals.wins + normal.summary.totals.losses).toBe(normal.summary.totals.combats);
    expect(nightmare.summary.totals.wins + nightmare.summary.totals.losses).toBe(
      nightmare.summary.totals.combats,
    );
    expect(nightmare.summary.totals.losses).toBeGreaterThan(0);

    // 同一难度同种子可复现
    const again = await simulate({ games: 20, seed: 20261231, difficulty: 'nightmare' });
    expect(again.summary.hash).toBe(nightmare.summary.hash);
    expect(again.summary.totals.losses).toBe(nightmare.summary.totals.losses);
  }, 60000);
});
