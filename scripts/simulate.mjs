// 模拟脚本：按月历 + 精力模型跑 N 局，支持多种策略，统计境界分布、终龄、事件数、死因
import { makeDraft, startGame, doAction, endMonth, retreat, resolveEventOption, canBreakthrough, attemptBreakthrough, socialize, buyFromShop, takePill, autoCombat } from '../src/core/engine.ts';
import { shopEntries } from '../src/content/items.ts';
import { getTemplate } from '../src/content/events.ts';
import { getEnding } from '../src/content/endings.ts';
import { getRealm } from '../src/core/constants.ts';
import { canBuy } from '../src/core/items.ts';
import { tileAt } from '../src/core/world.ts';

const pickOption = (s) => {
  const tpl = getTemplate(s.pendingEvent.templateId);
  const opts = tpl ? tpl.options : [];
  const avail = opts.filter((o) => {
    const req = o.requires;
    if (!req) return true;
    if (req.minStones !== undefined && s.character.spiritStones < req.minStones) return false;
    if (req.minRealm !== undefined && s.character.realmId < req.minRealm) return false;
    if (req.minAttr) {
      for (const [k, v] of Object.entries(req.minAttr)) {
        if (s.character.attributes[k] < v) return false;
      }
    }
    return true;
  });
  const safe = avail.filter((o) => !o.combat || s.character.hp >= s.character.maxHp * 0.55);
  const pool = safe.length > 0 ? safe : avail;
  const pick = pool[Math.floor(Math.random() * pool.length)] || opts[0];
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
  if (Math.random() < 0.25 && s.npcs && s.npcs.length > 0) {
    const here = s.npcs.filter((n) => n.alive && n.locationId === s.pos);
    if (here.length > 0) {
      const npc = here[Math.floor(Math.random() * here.length)];
      const next = s.character.spiritStones >= 20 && Math.random() < 0.5
        ? socialize(s, npc.id, 'gift')
        : socialize(s, npc.id, 'talk');
      if (next !== s) return next;
    }
  }
  const need = getRealm(s.character.realmId).cultivationNeeded;
  // 修为超过 35% 后更愿意出门游历
  if (s.character.cultivation >= need * 0.35 && Math.random() < 0.5) return doAction(s, 'wander');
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
    return Math.random() < 0.7 ? doAction(s, 'wander') : doAction(s, 'cultivate');
  }
  return doAction(s, 'cultivate');
}

const STRATEGIES = { balanced: stepBalanced, hermit: stepHermit, wanderer: stepWanderer };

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
  if (s.character.cultivation >= need * 0.5 && Math.random() < 0.6) return doAction(s, 'wander');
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
  if (s.character.cultivation >= need * 0.4 && Math.random() < 0.4) return doAction(s, 'wander');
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
  if (s.character.cultivation >= need * 0.45 && Math.random() < 0.5) return doAction(s, 'wander');
  return doAction(s, 'cultivate');
}

const STYLES = { sword: stepSword, body: stepBody, alchemy: stepAlchemy };

function playOne(seed, strategy, eventIds) {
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
const endingsDist = {};
let windowEvents = 0, windowRepeats = 0;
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
console.log(JSON.stringify(stats, null, 2));
