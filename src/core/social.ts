import { getRealm, SOCIAL_GIFT_COOLDOWN } from './constants';
import { hash01, npcById, npcsAt } from './npc';
import { randInt, type RngState } from './rng';
import { neighborsOf } from './world';
import { tickWorldSim } from './world-sim';
import { updateFactionMonthly } from './factions';
import { addAgentMemory, tickAgents } from './agent';
import { evaluatePlayer, npcReactsToPlayer, askHelpBonus, talkTrustScale, opinionLabel, recordRipple, tickRipples } from './player-agency';
import type { GameState, KarmaEntry, KarmaKind, Npc } from './types';

export type SocialAction = 'talk' | 'gift' | 'askHelp' | 'pact' | 'provoke';

function log(state: GameState, text: string, kind: 'event' | 'system' | 'death' = 'event'): void {
  state.logs.push({ year: state.year, month: state.month, age: state.character.age, text, kind });
  if (state.logs.length > 200) state.logs.splice(0, state.logs.length - 200);
}

function addMemory(npc: Npc, turn: number, text: string, weight: number): void {
  npc.memories.push({ turn, text, weight });
  if (npc.memories.length > 8) npc.memories.splice(0, npc.memories.length - 8);
  // P15：同步写入结构化记忆（供代理检索）
  if (!npc.agentMemories) npc.agentMemories = [];
  const importance = weight >= 3 ? 4 : weight >= 2 ? 3 : 2;
  const mem = addAgentMemory(npc, {
    turn,
    kind: weight >= 3 ? 'betrayal' : 'social',
    subjectPlayer: true,
    text,
    importance: importance as 2 | 3 | 4,
    emotional: weight,
  });
  void mem;
}

/** 写入一条因果账本条目，返回条目 id */
export function createKarma(
  state: GameState,
  kind: KarmaKind,
  npcId: number,
  text: string,
  dueTurn: number,
  weight = 1,
): KarmaEntry {
  const entry: KarmaEntry = {
    id: state.karma.length,
    kind,
    npcId,
    text,
    createdTurn: state.turn,
    dueTurn,
    weight,
    resolved: false,
  };
  state.karma.push(entry);
  return entry;
}

/** 兑现一条因果（直接作用到角色身上），返回描述行 */
export function resolveKarmaEntry(state: GameState, entry: KarmaEntry): string {
  const c = state.character;
  const npc = npcById(state.npcs, entry.npcId);
  const who = npc ? npc.name : '故人';
  let text = '';
  const w = Math.max(1, entry.weight);
  switch (entry.kind) {
    case '恩':
      c.spiritStones += 10 + w * 2;
      c.cultivation = Math.min(getRealm(c.realmId).cultivationNeeded, c.cultivation + 6 + w);
      if (npc) npc.trust = Math.min(100, npc.trust + 10);
      text = `${who}不忘旧恩，送来灵石 ${10 + w * 2} 与一份修行心得（修为 +${6 + w}）。`;
      break;
    case '仇':
      c.hp = Math.max(1, c.hp - (12 + w * 2));
      c.spiritStones = Math.max(0, c.spiritStones - 5);
      c.heartDemon = Math.min(100, c.heartDemon + 4);
      if (npc) npc.grudge = Math.min(100, npc.grudge + 5);
      text = `${who}寻上门来寻仇，一番恶斗后你负伤而归（气血 -${12 + w * 2}，灵石 -5，心魔 +4）。`;
      break;
    case '债':
      c.spiritStones += 15;
      if (npc) npc.trust = Math.min(100, npc.trust + 5);
      text = `${who}如约还债，奉上灵石 15。`;
      break;
    case '约':
      c.cultivation = Math.min(getRealm(c.realmId).cultivationNeeded, c.cultivation + 8);
      c.attributes.mood = Math.min(100, c.attributes.mood + 2);
      if (npc) npc.trust = Math.min(100, npc.trust + 8);
      text = `你与${who}的约定到期，对方如约相助（修为 +8，心境 +2）。`;
      break;
    case '缘':
      c.attributes.mood = Math.min(100, c.attributes.mood + 4);
      c.hp = Math.min(c.maxHp, c.hp + 10);
      if (npc) npc.trust = Math.min(100, npc.trust + 10);
      text = `故人${who}来访，煮茶论道（心境 +4，气血 +10）。`;
      break;
  }
  entry.resolved = true;
  if (npc) addMemory(npc, state.turn, `因果兑现：${entry.text}`, entry.weight);
  state.stats.karmaResolved = (state.stats.karmaResolved ?? 0) + 1;
  log(state, `【因果·${entry.kind}】${text}`);
  return text;
}

/** 每月世界演化：NPC 移动/修炼/衰老/死亡、势力涨落、因果到期兑现。原地修改 state，不消耗 rngCounter */
export function tickWorld(state: GameState): void {
  const seed = state.seed;
  const turn = state.turn;
  const world = state.world ?? [];
  if (world.length === 0 || state.npcs.length === 0) return;

  // 1) 活跃 NPC 移动（每 3 月一次判定）
  if (turn % 3 === 0) {
    for (const npc of state.npcs) {
      if (!npc.alive || !npc.active) continue;
      if (hash01(seed, turn, npc.id * 13 + 1) >= 0.3) continue;
      const nbrs = neighborsOf(world, npc.locationId);
      if (nbrs.length === 0) continue;
      npc.locationId = nbrs[Math.floor(hash01(seed, turn, npc.id * 13 + 2) * nbrs.length)];
    }
  }

  // 2) 活跃 NPC 修炼（每 12 月一次判定，上限化神 realmId 5）
  if (turn % 12 === 0) {
    for (const npc of state.npcs) {
      if (!npc.alive || !npc.active || npc.realmId >= 5) continue;
      if (hash01(seed, turn, npc.id * 17 + 3) >= 0.12) continue;
      npc.realmId += 1;
      npc.lifespan = getRealm(npc.realmId).lifespan;
    }
  }

  // 3) 每年：衰老与死亡
  if (state.month === 1) {
    for (const npc of state.npcs) {
      if (!npc.alive) continue;
      npc.age += 1;
      if (npc.age > npc.lifespan) {
        npc.alive = false;
        if (npc.active) {
          const tile = world[npc.locationId];
          log(state, `${npc.name}寿元耗尽，坐化于${tile ? tile.name : '荒野'}。`, 'system');
        }
      }
    }
    // 势力力量与财富小幅漂移
    for (const f of state.factions) {
      f.power = Math.max(10, Math.min(100, f.power + (hash01(seed, turn, f.name.length * 31 + 5) < 0.5 ? -1 : 1)));
      f.wealth = Math.max(10, Math.min(100, f.wealth + (hash01(seed, turn, f.name.length * 31 + 6) < 0.5 ? -1 : 1)));
    }
  }

  // 4) P15 世界模拟层：灵气潮汐 / 地格资源 / 世界大事件 / 编年史 / 传闻
  // tickWorldSim 内部会在缺字段时自动初始化，兼容老存档
  tickWorldSim(state);

  // 5) 势力运行层：继位、职位、资源开采、经营决策
  const factionLines = updateFactionMonthly(state, turn);
  for (const line of factionLines) log(state, line, 'system');

  // 6) 代理层：装备需求评估、目标制定与分步推进
  const agentLines = tickAgents(state, turn);
  for (const line of agentLines) log(state, line, 'system');

  // 6.5) P18 玩家涟漪：口耳相传，同格/同宗/涉事 NPC 得知并写入记忆
  const rippleLines = tickRipples(state, turn);
  for (const line of rippleLines) log(state, line, 'event');

  // 7) 因果到期兑现
  for (const entry of state.karma) {
    if (entry.resolved || entry.failed) continue;
    if (entry.dueTurn > turn) continue;
    const npc = npcById(state.npcs, entry.npcId);
    if (!npc || !npc.alive) {
      entry.failed = true;
      continue;
    }
    const overdue = turn - entry.dueTurn >= 6;
    if (!overdue && hash01(seed, turn, entry.id * 23 + 9000) >= 0.8) continue;
    resolveKarmaEntry(state, entry);
  }
}

/** 判断某社交行动当前是否可用（不考虑精力） */
export function socialAvailable(state: GameState, npc: Npc, action: SocialAction): boolean {
  if (!npc.alive) return false;
  switch (action) {
    case 'gift':
      return state.character.spiritStones >= 5
        && (npc.lastGiftTurn === undefined || state.turn - npc.lastGiftTurn >= SOCIAL_GIFT_COOLDOWN);
    case 'askHelp':
      return npc.gratitude + npc.trust >= 40;
    case 'pact':
      return npc.trust >= 30 && !state.character.flags[`pact_${npc.id}`];
    default:
      return true;
  }
}

/**
 * 执行一次社交行动：原地修改 state（调用方负责 clone 与扣精力），返回描述行。
 * rng 用于数值浮动。
 */
export function applySocial(
  state: GameState,
  npcId: number,
  action: SocialAction,
  rng: RngState,
): { next: RngState; lines: string[]; ok: boolean } {
  const npc = npcById(state.npcs, npcId);
  if (!npc || !npc.alive) return { next: rng, lines: [], ok: false };
  if (!socialAvailable(state, npc, action)) return { next: rng, lines: [], ok: false };
  const c = state.character;
  const lines: string[] = [];
  let r = rng;
  npc.lastMetTurn = state.turn;
  npc.met = true;

  // P18：先看对方如何评价玩家，再决定本次互动的分支与修正
  const op = evaluatePlayer(state, npc.id);
  const reaction = npcReactsToPlayer(state, npc.id, action);
  if (!reaction.ok) {
    if (action === 'askHelp') {
      npc.gratitude = Math.max(0, npc.gratitude - 5);
      lines.push(reaction.line);
      addMemory(npc, state.turn, `${c.name}前来求助，被冷脸拒绝`, 2);
      if (reaction.tone === 'hostile') {
        lines.push(`（对方对你${opinionLabel(op)}，不愿援手。）`);
      }
      return { next: r, lines, ok: true };
    }
    lines.push(reaction.line);
    return { next: r, lines, ok: true };
  }
  if (action === 'provoke' && reaction.cower) {
    // 畏惧 ≥ 60：不敢应战，隐忍记恨，并押后一次报复
    npc.grudge = Math.min(100, npc.grudge + 15);
    npc.trust = Math.max(0, npc.trust - 5);
    addMemory(npc, state.turn, `${c.name}当众羞辱我，不敢声张，只把恨意咽下`, 4);
    const mem = npc.agentMemories?.[npc.agentMemories.length - 1];
    if (mem) { mem.importance = 4; mem.emotional = -3; mem.subjectPlayer = true; }
    createKarma(state, '仇', npc.id, `隐忍记恨：${c.name}的羞辱`, state.turn + 4 + Math.floor(hash01(state.seed, state.turn, npc.id + 23) * 9), 2);
    evaluatePlayer(state, npc.id);
    lines.push(`你出言挑衅${npc.name}，对方不敢应战，只将恨意咽回肚里（怨恨 +15，隐忍记恨）。`);
    recordRipple(state, { kind: 'provoke', text: `${c.name}当众羞辱了${npc.name}`, targetNpcId: npc.id, severity: 2 });
    return { next: r, lines, ok: true };
  }
  if (action === 'pact' && reaction.modifiers.includes('亲近：信任额外 +4')) {
    lines.push(reaction.modifiers.join(' '));
  }

  if (action === 'talk') {
    const d = randInt(r, 3, 8);
    r = d.next;
    const scale = talkTrustScale(op);
    const delta = Math.round(d.value * scale);
    npc.trust = Math.min(100, npc.trust + delta);
    c.attributes.mood = Math.min(100, c.attributes.mood + 1);
    addMemory(npc, state.turn, `与${c.name}交谈，印象不错`, 1);
    lines.push(`与${npc.name}交谈，信任 +${delta}，心境 +1。`);
    if (reaction.modifiers.length > 0) lines.push(reaction.modifiers.join(' '));
  } else if (action === 'gift') {
    const d = randInt(r, 10, 14);
    r = d.next;
    c.spiritStones -= 5;
    npc.lastGiftTurn = state.turn;
    const trustGain = op.affinity >= 30 ? 6 : op.affinity <= -30 ? 2 : 4;
    npc.gratitude = Math.min(100, npc.gratitude + d.value);
    npc.trust = Math.min(100, npc.trust + trustGain);
    addMemory(npc, state.turn, `${c.name}赠礼 5 灵石`, 2);
    createKarma(state, '恩', npc.id, `赠礼 5 灵石`, state.turn + 12 + Math.floor(hash01(state.seed, state.turn, npc.id) * 25), 1);
    lines.push(`赠${npc.name}灵石 5，恩情 +${d.value}，信任 +${trustGain}。此恩来日或有所报。`);
    if (reaction.modifiers.length > 0) lines.push(reaction.modifiers.join(' '));
  } else if (action === 'askHelp') {
    const d = randInt(r, 0, 99);
    r = d.next;
    npc.gratitude = Math.max(0, npc.gratitude - 15);
    npc.trust = Math.max(0, npc.trust - 2);
    const threshold = 55 + askHelpBonus(op);
    const extra = reaction.modifiers.length > 0 ? `（${reaction.modifiers.join('，')}）` : '';
    if (d.value < threshold) {
      const gain = randInt(r, 8, 20);
      r = gain.next;
      c.cultivation = Math.min(getRealm(c.realmId).cultivationNeeded, c.cultivation + gain.value);
      lines.push(`${npc.name}念及旧情，指点你修行（修为 +${gain.value}），恩情 -15。${extra}`);
    } else {
      const stones = randInt(r, 10, 20);
      r = stones.next;
      c.spiritStones += stones.value;
      lines.push(`${npc.name}慷慨解囊，赠灵石 ${stones.value}（恩情 -15，信任 -2）。${extra}`);
    }
    addMemory(npc, state.turn, `${c.name}前来求助`, 2);
  } else if (action === 'pact') {
    npc.trust = Math.min(100, npc.trust + 10);
    c.flags[`pact_${npc.id}`] = true;
    createKarma(state, '约', npc.id, `与${npc.name}结约`, state.turn + 12 + Math.floor(hash01(state.seed, state.turn, npc.id + 7) * 12), 2);
    addMemory(npc, state.turn, `与${c.name}立下约定`, 2);
    lines.push(`与${npc.name}立下约定，信任 +10。约定来日自见分晓。`);
  } else if (action === 'provoke') {
    npc.grudge = Math.min(100, npc.grudge + 25);
    npc.trust = Math.max(0, npc.trust - 20);
    c.heartDemon = Math.min(100, c.heartDemon + 2);
    addMemory(npc, state.turn, `被${c.name}当众羞辱`, 3);
    createKarma(state, '仇', npc.id, `与${npc.name}结仇`, state.turn + 6 + Math.floor(hash01(state.seed, state.turn, npc.id + 11) * 12), 2);
    recordRipple(state, { kind: 'provoke', text: `${c.name}当众羞辱了${npc.name}`, targetNpcId: npc.id, severity: 2 });
    lines.push(`你出言挑衅${npc.name}，怨恨 +25，心魔 +2。此仇必报。`);
  }

  // 情缘：信任很高且未结缘的 NPC 可生「缘」
  if (action === 'talk' && npc.trust >= 60 && !state.character.flags[`yuan_${npc.id}`]) {
    c.flags[`yuan_${npc.id}`] = true;
    createKarma(state, '缘', npc.id, `与${npc.name}结缘`, state.turn + 24, 1);
    lines.push(`你与${npc.name}相谈甚欢，竟生知己之感。`);
  }

  // 行动后刷新该 NPC 对玩家的评价（affinity/respect/fear/opinionOfPlayer）
  evaluatePlayer(state, npc.id);
  return { next: r, lines, ok: true };
}

export { npcsAt };
