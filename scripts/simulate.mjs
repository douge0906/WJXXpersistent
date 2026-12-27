// 模拟脚本：跑 N 局随机/策略玩家，统计存活、境界、事件、死亡原因，用于平衡调参
import { makeDraft, startGame, doAction, resolveEventOption, canBreakthrough, reincarnate } from '../src/core/engine';
import { getTemplate } from '../src/content/events';
import { getRealm } from '../src/core/constants';

function playOne(seed) {
  const r = makeDraft(seed, 0);
  let s = startGame(seed, r.counter, r.draft);
  let guard = 0;
  while (!s.dead && guard < 3000) {
    guard++;
    if (s.phase === 'event' && s.pendingEvent) {
      const tpl = getTemplate(s.pendingEvent.templateId);
      const opts = tpl ? tpl.options : [];
      const avail = opts.filter((o) => {
        const req = o.requires;
        if (!req) return true;
        if (req.minStones !== undefined && s.character.spiritStones < req.minStones) return false;
        if (req.minRealm !== undefined && s.character.realmId < req.minRealm) return false;
        return true;
      });
      const pick = avail[Math.floor(Math.random() * avail.length)] || opts[0];
      if (pick) s = resolveEventOption(s, pick.id);
      else { s.pendingEvent = null; s.phase = 'playing'; }
      continue;
    }
    if (canBreakthrough(s)) {
      s = doAction(s, 'breakthrough');
      continue;
    }
    // 策略：修为未满则闭关，心魔高则静养，其余游历
    if (s.character.heartDemon >= 40) s = doAction(s, 'rest');
    else if (s.character.cultivation >= getRealm(s.character.realmId).cultivationNeeded * 0.5) s = doAction(s, 'wander');
    else s = doAction(s, 'cultivate');
  }
  return s;
}

const N = Number(process.argv[2] ?? 200);
const stats = { dead: 0, maxRealm: {}, reasons: {}, avgAge: 0, avgEvents: 0, avgTurns: 0, endings: {} };
for (let i = 0; i < N; i++) {
  const s = playOne(1000 + i);
  if (s.dead) stats.dead++;
  const realm = getRealm(s.character.realmId).name;
  stats.maxRealm[realm] = (stats.maxRealm[realm] || 0) + 1;
  stats.reasons[s.deathReason] = (stats.reasons[s.deathReason] || 0) + 1;
  stats.avgAge += s.character.age;
  stats.avgEvents += s.stats.eventsResolved;
  stats.avgTurns += s.turn;
}
stats.avgAge = Math.round(stats.avgAge / N);
stats.avgEvents = Math.round((stats.avgEvents / N) * 10) / 10;
stats.avgTurns = Math.round(stats.avgTurns / N);
console.log(JSON.stringify(stats, null, 2));
