// 模拟脚本：按月历 + 精力模型跑 N 局，支持多种策略，统计境界分布、终龄、事件数、死因
import { makeDraft, startGame, doAction, endMonth, retreat, resolveEventOption, canBreakthrough, attemptBreakthrough, socialize, buyFromShop, takePill, autoCombat, moveTo, joinSect, promoteSect, contributeStones, acceptSectTask, doSectTask, enterGrandExam, listSectTasks, optionAvailable, reincarnate } from '../src/core/engine.ts';
import { normalizeMeta, validateAllocation } from '../src/core/meta.ts';
import { shopEntries } from '../src/content/items.ts';
import { getTemplate } from '../src/content/events.ts';
import { getEnding, ENDINGS } from '../src/content/endings.ts';
import { getRealm } from '../src/core/constants.ts';
import { canBuy } from '../src/core/items.ts';
import { tileAt, isAdjacent, neighborsOf } from '../src/core/world.ts';
import { canJoinSect, canJoinSectHere, canEnterGrandExam, activeSectTask, nextRankRequirement, sectOf } from '../src/core/sect.ts';

// P21：模拟器内部策略随机改为可复现的 mulberry32，保证同种子同结果
let _simRngState = 1;
function srand(seed) { _simRngState = (Math.floor(seed) >>> 0) || 1; }
function rnd() {
  _simRngState = (_simRngState + 0x6D2B79F5) >>> 0;
  let t = _simRngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const pickOption = (s) => {
  const tpl = getTemplate(s.pendingEvent.templateId);
  const opts = tpl ? tpl.options : [];
  const avail = opts.filter((o) => optionAvailable(s, o));
  const safe = avail.filter((o) => !o.combat || s.character.hp >= s.character.maxHp * 0.55);
  const pool = safe.length > 0 ? safe : avail;
  const pick = pool[Math.floor(rnd() * pool.length)] || opts[0];
  if (pick) return resolveEventOption(s, pick.id);
  s.pendingEvent = null;
  s.phase = 'playing';
  return s;
};

/** 均衡：修炼与游历交替，心魔高就静养，不闭关；在城镇遇到 NPC 有概率社交 */
function stepBalanced(s) {
  if (s.energy <= 0) return endMonth(s);
  if (canBreakthrough(s)) return attemptBreakthrough(s);
  if (s.character.heartDemon >= 45) return doAction(s, 'rest');
  // 25% 概率与本地 NPC 社交（验证因果账本在模拟中的兑现率）；行动失败时回退到常规行动
  if (rnd() < 0.25 && s.npcs && s.npcs.length > 0) {
    const here = s.npcs.filter((n) => n.alive && n.locationId === s.pos);
    if (here.length > 0) {
      const npc = here[Math.floor(rnd() * here.length)];
      const next = s.character.spiritStones >= 20 && rnd() < 0.5
        ? socialize(s, npc.id, 'gift')
        : socialize(s, npc.id, 'talk');
      if (next !== s) return next;
    }
  }
  const need = getRealm(s.character.realmId).cultivationNeeded;
  // 修为超过 35% 后更愿意出门游历
  if (s.character.cultivation >= need * 0.35 && rnd() < 0.5) return doAction(s, 'wander');
  return doAction(s, 'cultivate');
}

/** 苦修：几乎只修炼，修为过半后闭关快进，不游历 */
function stepHermit(s) {
  if (s.energy <= 0) { if (canBreakthrough(s)) return endMonth(s); const need = getRealm(s.character.realmId).cultivationNeeded; return s.character.cultivation >= need * 0.5 ? retreat(s, 1) : endMonth(s); }
  if (canBreakthrough(s)) return attemptBreakthrough(s);
  if (s.character.heartDemon >= 45) return doAction(s, 'rest');
  if (s.energy > 0) return doAction(s, 'cultivate');
  const need = getRealm(s.character.realmId).cultivationNeeded;
  if (s.character.cultivation >= need * 0.5) return retreat(s, 1);
  return endMonth(s);
}

/** 游历：优先游历攒奇遇，剩余精力修炼 */
function stepWanderer(s) {
  if (s.energy <= 0) return endMonth(s);
  if (canBreakthrough(s)) return attemptBreakthrough(s);
  if (s.character.heartDemon >= 45) return doAction(s, 'rest');
  if (s.character.cultivation < getRealm(s.character.realmId).cultivationNeeded * 0.6) {
    return rnd() < 0.7 ? doAction(s, 'wander') : doAction(s, 'cultivate');
  }
  return doAction(s, 'cultivate');
}



/** 三流派（P5 验收）：剑修 / 体修 / 丹修 */
function shopTry(s, kinds) {
  if (s.energy <= 0) return s;
  const tile = tileAt(s.world ?? [], s.pos ?? -1);
  if (!tile || tile.type !== 'town') return s;
  const entries = shopEntries().filter((e) => kinds.includes(e.kind));
  for (const e of entries) {
    if (canBuy(s, e).ok) return buyFromShop(s, e.id);
  }
  return s;
}

function stepSword(s) {
  if (s.energy <= 0) return endMonth(s);
  if (canBreakthrough(s)) return attemptBreakthrough(s);
  if (s.character.heartDemon >= 45) return doAction(s, 'rest');
  if (s.character.spiritStones >= 60) {
    const b = shopTry(s, ['technique']);
    if (b !== s) return b;
  }
  const need = getRealm(s.character.realmId).cultivationNeeded;
  if (s.character.cultivation >= need * 0.5 && rnd() < 0.6) return doAction(s, 'wander');
  return doAction(s, 'cultivate');
}

function stepBody(s) {
  if (s.energy <= 0) return endMonth(s);
  if (canBreakthrough(s)) return attemptBreakthrough(s);
  if (s.character.hp < s.character.maxHp * 0.5) return doAction(s, 'rest');
  if (s.character.heartDemon >= 45) return doAction(s, 'rest');
  if (s.character.spiritStones >= 60) {
    const b = shopTry(s, ['treasure', 'beast']);
    if (b !== s) return b;
  }
  const need = getRealm(s.character.realmId).cultivationNeeded;
  if (s.character.cultivation >= need * 0.4 && rnd() < 0.4) return doAction(s, 'wander');
  return doAction(s, 'cultivate');
}

function stepAlchemy(s) {
  if (s.energy <= 0) return endMonth(s);
  if (canBreakthrough(s)) return attemptBreakthrough(s);
  // 服丹：破境丹、聚灵丹、清心丹、龙血丹
  for (const pid of ['pill_breakthrough', 'pill_gather', 'pill_calm', 'pill_dragon_blood']) {
    if ((s.character.pills?.[pid] ?? 0) > 0) {
      const n = takePill(s, pid);
      if (n !== s) return n;
    }
  }
  if (s.character.heartDemon >= 45) return doAction(s, 'rest');
  if (s.character.spiritStones >= 24) {
    const b = shopTry(s, ['pill']);
    if (b !== s) return b;
  }
  const need = getRealm(s.character.realmId).cultivationNeeded;
  if (s.character.cultivation >= need * 0.45 && rnd() < 0.5) return doAction(s, 'wander');
  return doAction(s, 'cultivate');
}

const STYLES = { sword: stepSword, body: stepBody, alchemy: stepAlchemy };

/** 宗门策略（P6）：寻山门→入宗→任务/捐献→晋升→大比，其余时间修炼 */
function pathStep(s, targetId) {
  // 广度优先找一步可走方向（6x4 小地图，直接 BFS）
  const world = s.world ?? [];
  const prev = new Map();
  const q = [s.pos];
  prev.set(s.pos, -1);
  while (q.length) {
    const cur = q.shift();
    if (cur === targetId) break;
    for (const n of neighborsOf(world, cur)) {
      if (!prev.has(n)) { prev.set(n, cur); q.push(n); }
    }
  }
  if (!prev.has(targetId)) return null;
  let cur = targetId;
  while (prev.get(cur) !== s.pos && prev.get(cur) !== -1 && prev.get(cur) !== undefined) cur = prev.get(cur);
  return cur === s.pos ? null : cur;
}

function stepSect(s) {
  if (s.energy <= 0) return endMonth(s);
  if (canBreakthrough(s)) return attemptBreakthrough(s);
  if (s.character.heartDemon >= 45) return doAction(s, 'rest');
  const c = s.character;
  const world = s.world ?? [];

  // 1. 大比报名
  if (c.sectId && canEnterGrandExam(s).ok) return enterGrandExam(s);

  // 2. 进行中的任务：先做
  if (c.sectId) {
    const active = activeSectTask(s);
    if (active) {
      if (active.def.kind === 'donate' && c.spiritStones < (active.def.stonesCost ?? 0)) {
        // 灵石不够，先接别的任务不行——直接放弃本次通过跑腿/修炼攒钱
      } else if (active.def.kind === 'combat' && c.hp < c.maxHp * 0.45) {
        return doAction(s, 'rest');
      } else {
        const n = doSectTask(s);
        if (n !== s) return n;
      }
    }
    // 3. 晋升
    const sect = sectOf(c.sectId);
    const need = sect ? nextRankRequirement(sect, c.sectRank) : null;
    if (sect && need !== null && c.sectContribution >= need && s.sectState.lastPromoteTurn !== s.turn) {
      const n = promoteSect(s);
      if (n !== s) return n;
    }
    // 4. 接任务（优先非捐献类）
    const tasks = listSectTasks(s);
    if (tasks.length > 0) {
      const pick = tasks.find((t) => t.kind !== 'donate') ?? tasks[0];
      const n = acceptSectTask(s, pick.id);
      if (n !== s) return n;
    }
    // 5. 贡献接近门槛且灵石充裕时捐献
    if (sect && need !== null && c.spiritStones > 80 && c.sectContribution < need) {
      const n = contributeStones(s, Math.min(50, c.spiritStones - 60));
      if (n !== s) return n;
    }
    // 6. 其余时间修炼
    const rn = getRealm(c.realmId).cultivationNeeded;
    if (c.cultivation >= rn * 0.5 && rnd() < 0.4) return doAction(s, 'wander');
    return doAction(s, 'cultivate');
  }

  // 未入宗：找可去的宗门山门/城镇（散修联盟城镇即可）
  const candidates = [];
  for (const sectId of ['sanxiu', 'qingyun', 'xuantian', 'xuehe', 'wanbao']) {
    const def = sectOf(sectId);
    if (!def) continue;
    if (!canJoinSect(s, sectId).ok) continue;
    const tiles = world.filter((t) => def.hallTiles.includes(t.type));
    for (const t of tiles) candidates.push({ sectId, tileId: t.id });
  }
  if (candidates.length > 0) {
    // 已在可入宗地格
    const here = candidates.find((x) => x.tileId === s.pos);
    if (here) {
      const n = joinSect(s, here.sectId);
      if (n !== s) return n;
    }
    // 找最近的目标
    let best = null;
    for (const cand of candidates) {
      const prev = new Map();
      const q = [s.pos];
      prev.set(s.pos, -1);
      while (q.length) {
        const cur = q.shift();
        for (const nb of neighborsOf(world, cur)) {
          if (!prev.has(nb)) { prev.set(nb, cur); q.push(nb); }
        }
      }
      if (prev.has(cand.tileId)) {
        let d = 0; let cur = cand.tileId;
        while (cur !== s.pos) { cur = prev.get(cur); d++; }
        if (!best || d < best.d) best = { ...cand, d };
      }
    }
    if (best) {
      const step = pathStep(s, best.tileId);
      if (step !== null) {
        const n = moveTo(s, step);
        if (n !== s) return n;
      }
    }
  }
  // 兜底：普通行动
  const need = getRealm(c.realmId).cultivationNeeded;
  if (c.cultivation >= need * 0.5 && rnd() < 0.4) return doAction(s, 'wander');
  return doAction(s, 'cultivate');
}

const STRATEGIES = { balanced: stepBalanced, hermit: stepHermit, wanderer: stepWanderer, sect: stepSect };

/** 轮回自动分配（P7）：补最弱属性到 60、剩余换灵石、保留 20% 余额 */
function autoAllocation(meta) {
  const available = meta.legacyPoints ?? 0;
  const reserve = Math.ceil(available * 0.2);
  const budget = Math.max(0, available - reserve);
  let left = budget;
  const a = {};
  // 四项属性大致在 50 上下，各补到 60 需 10 点
  for (const key of ['comprehension', 'physique', 'luck', 'mood']) {
    const take = Math.min(10, left);
    if (take > 0) { a[key] = take; left -= take; }
  }
  const stones = Math.min(20, left);
  if (stones > 0) { a.stones = stones; left -= stones; }
  // 余下未分配部分保留在 meta.legacyPoints
  return a;
}

/** 十世链（P7）：同一玩家连续转世 N 世，返回每世记录 */
function playReincarnationChain(seed, lives, strategy = 'balanced') {
  srand(seed);
  const r0 = makeDraft(seed, 0, 1);
  let s = startGame(seed, r0.counter, r0.draft);
  const step = STYLES[strategy] ?? STRATEGIES[strategy] ?? stepBalanced;
  const records = [];
  for (let life = 1; life <= lives; life++) {
    let guard = 0;
    while (!s.dead && guard < 300000) {
      guard++;
      if (s.phase === 'event' && s.pendingEvent) { s = pickOption(s); continue; }
      if (s.phase === 'combat' && s.pendingCombat) { s = autoCombat(s); continue; }
      s = step(s);
    }
    records.push({ life, realmId: s.character.realmId, age: s.character.age, legacy: s.legacyPoints, metaLives: s.meta?.lives ?? 0, ending: s.endingId });
    if (life < lives) {
      const meta = normalizeMeta(s.meta);
      const alloc = autoAllocation(meta);
      const check = validateAllocation(meta.legacyPoints, alloc);
      s = reincarnate(s, check.ok ? alloc : undefined);
    }
  }
  return records;
}

function playOne(seed, strategy, eventIds) {
  srand(seed);
  const r = makeDraft(seed, 0);
  let s = startGame(seed, r.counter, r.draft);
  const step = STYLES[strategy] ?? STRATEGIES[strategy];
  let guard = 0;
  while (!s.dead && guard < 300000) {
    guard++;
    if (s.phase === 'event' && s.pendingEvent) {
      eventIds?.push(s.pendingEvent.templateId);
      s = pickOption(s);
      continue;
    }
    if (s.phase === 'combat' && s.pendingCombat) {
      s = autoCombat(s);
      continue;
    }
    s = step(s);
  }
  return s;
}

const order = ['凡人', '炼气', '筑基', '结丹', '元婴', '化神', '炼虚', '合体', '大乘', '渡劫'];
const N = Number(process.argv[2] ?? 200);
const strategy = process.argv[3] ?? 'balanced';
const seedStart = Number(process.argv[4] ?? 0);
if (strategy === 'reincarnation') {
  // 连续 N 条十世链：验收第十世相对第一世境界差 ≤ +2
  const chains = [];
  let crashed = 0;
  for (let i = 0; i < N; i++) {
    try {
      const recs = playReincarnationChain(2000 + seedStart + i, 10, 'balanced');
      const first = recs[0].realmId;
      const tenth = recs[9].realmId;
      chains.push({ first, tenth, gap: tenth - first, realms: recs.map((r) => r.realmId), endings: recs.map((r) => r.ending) });
    } catch (e) {
      crashed++;
      chains.push({ error: String(e && e.message ? e.message : e) });
    }
  }
  const ok = chains.filter((c) => !c.error);
  const gaps = ok.map((c) => c.gap);
  const avgFirst = ok.reduce((a, c) => a + c.first, 0) / Math.max(1, ok.length);
  const avgTenth = ok.reduce((a, c) => a + c.tenth, 0) / Math.max(1, ok.length);
  const avgGap = gaps.reduce((a, g) => a + g, 0) / Math.max(1, gaps.length);
  const maxGap = gaps.length ? Math.max(...gaps) : null;
  const distinctEndings = new Set();
  for (const c of ok) for (const e of c.endings) if (e) distinctEndings.add(e);
  console.log(JSON.stringify({
    strategy: 'reincarnation',
    chains: N,
    crashed,
    firstLifeAvgRealm: Math.round(avgFirst * 100) / 100,
    tenthLifeAvgRealm: Math.round(avgTenth * 100) / 100,
    avgGap: Math.round(avgGap * 100) / 100,
    maxGap,
    within2: gaps.filter((g) => g <= 2).length,
    within2Rate: Math.round((gaps.filter((g) => g <= 2).length / Math.max(1, gaps.length)) * 100) + '%',
    galleryEndings: distinctEndings.size,
    sample: chains.slice(0, 5),
  }, null, 2));
  process.exit(0);
}

if (strategy === 'styles') {
  const out = {};
  for (const key of Object.keys(STYLES)) {
    let sumRealm = 0;
    let reach3 = 0;
    let dead = 0;
    const reasons = {};
    for (let i = 0; i < N; i++) {
      const s = playOne(1000 + seedStart + i, key, null);
      sumRealm += s.character.realmId;
      if (s.character.realmId >= 3) reach3++;
      if (s.dead) dead++;
      reasons[s.deathReason] = (reasons[s.deathReason] || 0) + 1;
    }
    out[key] = { avgRealm: Math.round((sumRealm / N) * 100) / 100, reachJindan: Math.round((reach3 / N) * 100) + '%', dead, reasons };
  }
  const vals = Object.values(out).map((v) => v.avgRealm);
  out.spread = Math.round((Math.max(...vals) - Math.min(...vals)) * 100) / 100;
  console.log(JSON.stringify(out, null, 2));
  process.exit(0);
}

const stats = { strategy, n: N, dead: 0, maxRealm: {}, reach: {}, reasons: {}, avgAge: 0, avgEvents: 0, avgMonths: 0, avgRetreat: 0, karmaCreated: 0, karmaResolved: 0 };
let karmaResolvedTotal = 0, karmaCreatedTotal = 0;
let sectJoinedTotal = 0, sectTasksTotal = 0, sectPromotedTotal = 0, sectExamsTotal = 0, examsWonTotal = 0, sectStillIn = 0, sectEventTotal = 0;
const endingsDist = {};
let windowEvents = 0, windowRepeats = 0;
let rippleTotal = 0, relayTotal = 0;
let foreshadowTotal = 0, foreshadowResolved = 0, foreshadowExpired = 0;
let aiUsedTotal = 0, propAccTotal = 0, propRejTotal = 0, propAdoptedTotal = 0;
const endingIdsSeen = new Set();
for (let i = 0; i < N; i++) {
  const eventIds = [];
  const s = playOne(1000 + seedStart + i, strategy, eventIds);
  // 20 回合窗口重复率：滑动窗口内出现 ≥2 次的模板占比（按事件序列计算）
  for (let w = 0; w + 20 <= eventIds.length; w += 20) {
    const win = eventIds.slice(w, w + 20);
    const counts = {};
    for (const id of win) counts[id] = (counts[id] || 0) + 1;
    const repeats = win.filter((id) => counts[id] > 1).length;
    windowEvents += win.length;
    windowRepeats += repeats;
  }
  const endingTitle = s.endingId ? (getEnding(s.endingId)?.title ?? s.endingId) : '未结算';
  endingsDist[endingTitle] = (endingsDist[endingTitle] || 0) + 1;
  if (s.dead) stats.dead++;
  const realm = getRealm(s.character.realmId).name;
  stats.maxRealm[realm] = (stats.maxRealm[realm] || 0) + 1;
  stats.reasons[s.deathReason] = (stats.reasons[s.deathReason] || 0) + 1;
  stats.avgAge += s.character.age;
  stats.avgEvents += s.stats.eventsResolved;
  stats.avgMonths += s.year;
  stats.avgRetreat += s.retreatYears;
  karmaCreatedTotal += s.karma?.length ?? 0;
  karmaResolvedTotal += s.karma?.filter((k) => k.resolved && !k.failed).length ?? 0;
  sectJoinedTotal += s.stats.sectJoined ?? 0;
  sectTasksTotal += s.stats.sectTasks ?? 0;
  sectPromotedTotal += s.stats.sectPromoted ?? 0;
  sectExamsTotal += s.stats.sectExams ?? 0;
  examsWonTotal += s.stats.examsWon ?? 0;
  if (s.character.sectId) sectStillIn++;
  sectEventTotal += eventIds.filter((id) => id.startsWith("sect_") || id.startsWith("faction_")).length;
  rippleTotal += s.stats.ripplesRecorded ?? 0;
  relayTotal += s.stats.rippleHeard ?? 0;
  // P17 伏笔兑现统计
  if (Array.isArray(s.foreshadows)) {
    for (const t of s.foreshadows) {
      foreshadowTotal++;
      if (t.outcome === 'resolved' || typeof t.resolvedTurn === 'number') foreshadowResolved++;
      else if (t.outcome === 'expired') foreshadowExpired++;
    }
  }
  // P19 提案采纳统计（本轮仅离线示例池不抽取；统计提案池与账本中 AI 事件）
  if (s.endingId) endingIdsSeen.add(s.endingId);
  const aiEvents = eventIds.filter((id) => id.startsWith('ai_')).length;
  propAdoptedTotal += aiEvents;
  aiUsedTotal += 0;
}
stats.karmaCreated = karmaCreatedTotal;
stats.karmaResolved = karmaResolvedTotal;
stats.karmaRate = karmaCreatedTotal === 0 ? '0%' : Math.round((karmaResolvedTotal / karmaCreatedTotal) * 100) + '%';
for (let i = 0; i < order.length; i++) {
  let c = 0;
  for (let j = i; j < order.length; j++) c += stats.maxRealm[order[j]] || 0;
  if (c > 0) stats.reach[order[i]] = Math.round((c / N) * 100) + '%';
}
stats.avgAge = Math.round(stats.avgAge / N);
stats.avgEvents = Math.round((stats.avgEvents / N) * 10) / 10;
stats.avgMonths = Math.round(stats.avgMonths / N);
stats.avgRetreat = Math.round((stats.avgRetreat / N) * 10) / 10;
stats.repeat20Rate = windowEvents === 0 ? '0%' : (Math.round((windowRepeats / windowEvents) * 1000) / 10) + '%';
stats.endings = endingsDist;
stats.sect = { joined: sectJoinedTotal, joinedRate: Math.round((sectStillIn / N) * 100) + "%", tasks: sectTasksTotal, promoted: sectPromotedTotal, exams: sectExamsTotal, examsWon: examsWonTotal, sectEvents: sectEventTotal };
// P9：1000 局均衡策略目标区间差值报告
const TARGETS = { '筑基': [65, 75], '结丹': [30, 40], '元婴': [12, 18], '化神': [4, 6] };
stats.balance = {};
let allOk = true;
for (const [name, [lo, hi]] of Object.entries(TARGETS)) {
  const pct = parseFloat(stats.reach[name] || '0');
  const ok = pct >= lo && pct <= hi;
  if (!ok) allOk = false;
  stats.balance[name] = { value: pct, target: [lo, hi], ok, delta: ok ? 'ok' : (pct < lo ? `${lo - pct}% 偏低` : `${pct - hi}% 偏高`) };
}
stats.balanceOk = allOk;
stats.ripples = { perGame: Math.round((rippleTotal / N) * 10) / 10, heardPerGame: Math.round((relayTotal / N) * 10) / 10 };
stats.foreshadows = {
  perGame: Math.round((foreshadowTotal / N) * 10) / 10,
  resolvedRate: foreshadowTotal === 0 ? '0%' : Math.round((foreshadowResolved / foreshadowTotal) * 100) + '%',
  expiredRate: foreshadowTotal === 0 ? '0%' : Math.round((foreshadowExpired / foreshadowTotal) * 100) + '%',
};
stats.legacy = {
  endingsGallery: endingIdsSeen.size,
  totalEndings: ENDINGS.length,
  aiEvents: propAdoptedTotal,
};
stats.ai = { usedGames: aiUsedTotal, adoptedEvents: propAdoptedTotal };
console.log(JSON.stringify(stats, null, 2));
