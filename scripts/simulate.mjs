// 万劫问仙 · 离线批量模拟 CLI（P28 阶段 8）
// 用法：
//   node scripts/simulate.mjs --games=100 --seed=20261231 --years-per-step=3 --max-steps=2500
//   node scripts/simulate.mjs --games=50 --difficulty=hard --replay-out=.tmp/ai-replay.json
//   node scripts/simulate.mjs --games=50 --replay-in=.tmp/ai-replay.json
// 同一 seed/games/difficulty 必得同一 hash；回放模式用记录下的 AI 应答重跑并核对 hash。
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const tmp = resolve(root, '.tmp');
mkdirSync(tmp, { recursive: true });
process.env.TMP = tmp;
process.env.TEMP = tmp;

const argv = process.argv.slice(2);

function flag(name, fallback = undefined) {
  const eqPrefix = `--${name}=`;
  const eq = argv.find((a) => a.startsWith(eqPrefix));
  if (eq !== undefined) return eq.slice(eqPrefix.length);
  if (argv.includes(`--${name}`)) return true;
  return fallback;
}

const games = Number(flag('games', '30'));
const seed = Number(flag('seed', '20261231'));
const yearsPerStep = Number(flag('years-per-step', '3'));
const maxSteps = Number(flag('max-steps', '2500'));
const difficulty = String(flag('difficulty', 'normal'));
const replayIn = flag('replay-in', '');
const replayOut = flag('replay-out', '');
const jsonMode = flag('json', false) === true;

if (!Number.isFinite(games) || games <= 0) {
  console.error('参数错误：--games 必须是正整数');
  process.exit(1);
}

const server = await createServer({
  root,
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
});

function fmtPct(n) {
  return `${(n * 100).toFixed(1)}%`;
}

try {
  const sim = await server.ssrLoadModule('/src/sim/simulate.ts');
  const scripted = await server.ssrLoadModule('/src/ai/providers/scripted.ts');

  let provider;
  let recorded = null;
  if (replayIn) {
    const path = resolve(root, String(replayIn));
    recorded = JSON.parse(readFileSync(path, 'utf8'));
    provider = new scripted.ReplayAiProvider(recorded.records);
  }

  const run = await sim.simulate({
    games,
    seed,
    maxSteps,
    yearsPerStep,
    difficulty,
    ...(provider ? { provider } : {}),
  });
  const s = run.summary;

  if (replayIn) {
    if (provider.remaining() !== 0) {
      console.error(`回放未消耗完：还剩 ${provider.remaining()} 条记录`);
      process.exit(1);
    }
    if (recorded.hash && recorded.hash !== s.hash) {
      console.error(`回放哈希不一致：记录 ${recorded.hash} ≠ 本次 ${s.hash}`);
      process.exit(1);
    }
  }

  if (replayOut) {
    const path = resolve(root, String(replayOut));
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(
      path,
      JSON.stringify(
        {
          version: s.version,
          games: s.games,
          seed: s.seed,
          yearsPerStep: s.yearsPerStep,
          maxSteps: s.maxSteps,
          difficulty: s.difficulty,
          hash: s.hash,
          summary: {
            aiCalls: s.aiCalls,
            ended: s.ended,
            causes: s.causes,
            realms: s.realms,
            avgRealm: s.avgRealm,
            minRealm: s.minRealm,
            maxRealm: s.maxRealm,
            avgAge: s.avgAge,
            totals: s.totals,
            codexFound: s.codexFound,
            codexTotal: s.codexTotal,
          },
          records: run.records,
        },
        null,
        0,
      ),
    );
    console.log(`已记录 AI 应答：${replayOut}（${run.records.length} 条）`);
  }

  if (jsonMode) {
    console.log(JSON.stringify(s, null, 2));
  } else {
    console.log('万劫问仙 · 离线模拟（P28 阶段 8）');
    console.log(
      `局数 ${s.games} · 种子 ${s.seed} · 每步 ${s.yearsPerStep} 年 · 上限 ${s.maxSteps} 步 · 难度 ${s.difficultyName} · 耗时 ${s.elapsedMs}ms`,
    );
    console.log(
      `AI 调用 ${s.aiCalls} 次 · 提示 ${s.promptChars} 字 · 输出 ${s.completionChars} 字 · 约 ${s.approxTokens} token`,
    );
    console.log(`平均每世耗时 ${s.msPerLife}ms · 单次 AI 调用平均 ${s.msPerAiCall}ms`);
    console.log('结局分布：');
    for (const [cause, count] of Object.entries(s.causes)) {
      console.log(`  - ${cause} × ${count}`);
    }
    console.log('终局境界分布：');
    for (const b of s.realms) {
      if (b.count === 0) continue;
      console.log(`  - ${b.realm}：${b.count} 人（${fmtPct(b.ratio)}）`);
    }
    console.log(
      `平均境界 ${s.avgRealm}（最低 ${s.minRealm} / 最高 ${s.maxRealm}）· 平均寿元 ${s.avgAge} 岁 · 平均步数 ${s.avgSteps}`,
    );
    console.log(
      `累计：遭遇 ${s.totals.encounters} · 战斗 ${s.totals.combats}（胜 ${s.totals.wins} · 败 ${s.totals.losses}）· 破境 ${s.totals.breakthroughs} · 天劫 ${s.totals.tribulations}（成 ${s.totals.tribulationsPassed}）· 发现地标 ${s.totals.discoveries} · 采集 ${s.totals.gathers} · 百艺 ${s.totals.crafted} · 坊市 ${s.totals.trades} · 传送 ${s.totals.teleports} · 宗门任务 ${s.totals.sectQuests} · 宗门大比 ${s.totals.tournaments}（夺魁 ${s.totals.tournamentWins}） · 功法修习 ${s.totals.techniquesLearned} · 兽技 ${s.totals.beastSkills} · 反应 ${s.totals.reactions} · 金手指 ${s.totals.goldenUses} · 闭关 ${s.totals.seclusions}（走火入魔 ${s.totals.devilBacklash}） · 自创术法 ${s.totals.customCreated} · 魔君讨伐 ${s.totals.bossKills}（狂暴 ${s.totals.bossEnrages}） · 洞府晋升 ${s.totals.caveUpgrades} · 灵田收获 ${s.totals.caveHarvests} · Boss掉落 ${s.totals.bossDrops} · 领地胜 ${s.totals.territoryWins} · 领地收益 ${s.totals.territoryStones} · 领地遇袭 ${s.totals.territoryRaids}（守住 ${s.totals.territoryRepels} · 失守 ${s.totals.territoryLost}） · 转投他门 ${s.totals.sectSwitches} · 使者挑战 ${s.totals.sectChallenges}（胜 ${s.totals.sectChallengeWins}）· 结盟大礼 ${s.totals.sectGifts} · 轮回商铺 ${s.totals.shopBuys} · 渡劫护法 ${s.totals.tribulationGuards} · 区域事件链 ${s.totals.regionChains} · 传承点 ${s.totals.legacyPoints}`,
    );
    console.log(`图鉴收录 ${s.codexFound} / ${s.codexTotal}`);
    console.log(`结束局数 ${s.ended} / ${s.games}`);
    console.log(`哈希 ${s.hash}`);
  }

  if (s.ended !== s.games) {
    console.error(`存在未自然结束的局：${s.games - s.ended} 局`);
    process.exit(2);
  }
} finally {
  await server.close();
}
