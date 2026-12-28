// P16 验收：120 月模拟（均衡策略），统计伏笔兑现 / 事件链占比与编年史条数。
import {
  makeDraft, startGame, doAction, endMonth, resolveEventOption, autoCombat,
  attemptBreakthrough, canBreakthrough,
} from '../src/core/engine.ts';
import { getTemplate } from '../src/content/events.ts';
import { CHAIN_TEMPLATE_IDS } from '../src/core/chains.ts';
import { PAYOFF_TARGETS } from '../src/content/foreshadow-hints.ts';
import { getRealm } from '../src/core/constants.ts';

const pickOption = (s) => {
  const tpl = getTemplate(s.pendingEvent.templateId);
  const opts = tpl ? tpl.options : [];
  const avail = opts.map((o) => o).filter(Boolean);
  const pick = avail[Math.floor(Math.random() * avail.length)] || opts[0];
  if (pick) return resolveEventOption(s, pick.id);
  s.pendingEvent = null;
  s.phase = 'playing';
  return s;
};

function step(s) {
  if (s.energy <= 0) return endMonth(s);
  if (canBreakthrough(s)) return attemptBreakthrough(s);
  if (s.character.heartDemon >= 45) return doAction(s, 'rest');
  const need = getRealm(s.character.realmId).cultivationNeeded;
  if (s.character.cultivation >= need * 0.35 && Math.random() < 0.6) return doAction(s, 'wander');
  return doAction(s, 'cultivate');
}

const N = Number(process.argv[2] ?? 120);
const MONTHS = 120;
const chainIds = new Set(CHAIN_TEMPLATE_IDS);
const payoffIds = new Set(CHAIN_TEMPLATE_IDS); // 链章节也是伏笔兑现目标
let totalResolved = 0;
let totalChain = 0;
let totalPayoff = 0;
let totalChronicle = 0;
let totalForeshadowSettled = 0;
let games = 0;
let under = 0;

for (let i = 0; i < N; i++) {
  const seed = 5000 + i;
  const r = makeDraft(seed, 0);
  let s = startGame(seed, r.counter, r.draft);
  let months = 0;
  let guard = 0;
  while (!s.dead && months < MONTHS && guard < 200000) {
    guard++;
    if (s.phase === 'event' && s.pendingEvent) {
      const id = s.pendingEvent.templateId;
      const before = s.character.flags;
      s = pickOption(s);
      totalResolved++;
      if (chainIds.has(id)) totalChain++;
      if (payoffIds.has(id)) totalPayoff++;
      if (s.phase !== 'event') months++;
      continue;
    }
    if (s.phase === 'combat' && s.pendingCombat) { s = autoCombat(s); continue; }
    const prevTurn = s.turn;
    s = step(s);
    if (s.turn > prevTurn) months++;
  }
  // 编年史：每局推演结束后统计此前积累
  const chron = (s.chronicle ?? []).length;
  totalChronicle += chron;
  totalForeshadowSettled += ((s.foreshadows ?? []).filter((f) => f.outcome === 'resolved').length);
  games++;
  if (chron < 30) under++;
}

const ratio = totalResolved === 0 ? 0 : Math.max(totalChain, totalPayoff) / totalResolved;
const out = {
  games,
  months: MONTHS,
  totalResolved,
  avgResolvedPerGame: Math.round((totalResolved / Math.max(1, games)) * 10) / 10,
  chainEvents: totalChain,
  payoffEvents: totalPayoff,
  chainOrPayoffRatio: Math.round(ratio * 1000) / 10 + '%',
  avgChronicle: Math.round((totalChronicle / Math.max(1, games)) * 10) / 10,
  gamesWithChronicleUnder30: under,
  foreshadowSettledTotal: totalForeshadowSettled,
  passRatio15: ratio >= 0.15,
  passChronicle30: totalChronicle / Math.max(1, games) >= 30,
};
console.log(JSON.stringify(out, null, 2));
process.exit(out.passRatio15 && out.passChronicle30 ? 0 : 1);
