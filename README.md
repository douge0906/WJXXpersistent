# 万劫问仙

> 一念起，万劫生。像素风文字修仙模拟游戏（v0.14.0 / P14）

极长的可游玩时长而非极速回合制：按「1 月 1 回合 + 每月 3 精力」过日子，在活着的世界里修炼、游历、结缘、入宗、轮回。

## 玩法

- **角色创建**：灵根（天灵根/变异/双/三/四/五/伪）、出身、姓名、四维属性（悟性 / 根骨 / 气运 / 心境）。轮回后可用传承点补属性、重掷天赋。
- **时间与精力**：每月 3 精力（可结转，上限 5）。打坐修炼 / 静养调息 / 外出游历 / 突破各耗 1 点；精力耗尽自动过月。支持结束本月与 1/3/10 年闭关快进（85% 效率）。
- **世界地图**：6×4 = 24 格程序化像素地格（城镇 / 宗门 / 灵脉 / 药谷 / 秘境 / 荒山 / 河 / 村），含灵气、危险度与地格人物；相邻移动耗 1 精力。
- **事件链**：3 条三章连续剧情（古墓疑云 / 商队疑云 / 心魔三问），进度存 `character.flags`（`chain:<id>` / `chain:<id>:done`），导演对进行中的链加权 ×2.5。
- **事件导演**：60+ 模板 + 2 个 AI 示例提案事件，按紧张度、冷却、保底、地点、心魔、因果与宗门状态加权；每个选项公示检定与骰面，致死选项必有活路。
- **因果账本**：恩 / 仇 / 债 / 约 / 缘五类账目，到期加权兑现；模拟中因果兑现率约 98%。
- **构筑与战斗**：法诀（8）/ 灵宝（8）/ 灵兽（6）/ 丹药（6）、坊市商店、回合制战斗（攻击 / 防御 / 法诀 / 丹药 / 逃跑，灵兽护主）。
- **宗门与势力**：青云宗 / 玄天剑宗 / 血河魔教 / 万宝商盟 / 散修联盟；入宗、捐献、任务、晋升（6 级）、十年大比、贡献兑换、势力关系演化。
- **轮回与长线**：死亡结算为传承点，可分配属性/灵石或重掷天赋；第 2 世起获得 2 个天赋与前世回响事件；13 个结局收入轮回图鉴（独立于存档持久化），未解锁结局给出达成线索；11 项跨世成就（奖励传承点）。
- **回放与账本**：每局记录开局参数与全部玩家命令（带执行前状态指纹），设置面板「验证回放」可逐条校验一致性；存档 v9 持久化账本。
- **表现与设置**：程序化像素字体、Web Audio 实时合成音效、淡入/飘字/粒子动效、新手引导提示；设置面板可调音效、正文字号、AI 提案开关、种子显示；移动端支持双指触控与竖屏横屏提示。

## 运行

```bash
npm install          # 安装依赖（Node 20+）
npm run dev          # 本地开发（vite，端口默认 5173）
npm run build        # 类型检查 + 生产构建到 dist/
npm run preview      # 预览构建产物
```

Windows 下建议通过 `node scripts/vite-run.mjs` 运行 vite（脚本已把临时目录指向工程内 `.tmp`，避开系统临时目录权限问题）。

## 验证

```bash
npm run typecheck                          # tsc --noEmit
npm run test                               # vitest（12 文件 179 项）
npm run build                              # 构建校验
node scripts/run-simulate.mjs 1000 balanced 0     # 平衡验收（含 balance 目标差值）
node scripts/run-simulate.mjs 100 styles 0        # 三流派（极差 < 2）
node scripts/run-simulate.mjs 100 sect 0          # 宗门策略回归
node scripts/run-simulate.mjs 10 reincarnation 0  # 十世轮回链
node scripts/e2e_smoke.mjs                 # 冒烟 E2E（Playwright）
node scripts/e2e_social.mjs                # 社交 / 因果 E2E
node scripts/e2e_combat.mjs                # 坊市 / 行囊 / 战斗 E2E
node scripts/e2e_sect.mjs                  # 宗门 E2E
node scripts/e2e_reincarnation.mjs         # 轮回 / 图鉴 E2E
node scripts/e2e_polish.mjs                # 设置 / 引导 / 移动端 E2E
npm run e2e:all                            # 依次执行上面六个 E2E
```

> E2E 各自启动预览服（端口 5195–5199），运行前先 `npm run build`。若某个浏览器进程挂起，可单独运行对应脚本。

### 平衡验收基线（P9，1000 局 balanced，seed 1000–1999）

| 指标 | 实测 | 目标区间 |
|---|---|---|
| 筑基 | 73% | 65–75% |
| 结丹 | 34% | 30–40% |
| 元婴 | 14% | 12–18% |
| 化神 | 4% | 4–6% |
| 20 回合窗口重复率 | 6.3% | ≤ 10% |
| 因果兑现率 | 98% | ≥ 90% |
| 三流派 avgRealm 极差 | 1.27 | < 2 |
| 宗门策略（100 局） | 入宗 100% / 大比 100 胜 70 | 无退化 |

## 离线分发

`dist/` 是纯静态站点（vite `base: './'`，无外部网络依赖、字体本地打包）：

1. 执行 `npm run build`。
2. 将 `dist/` 整个目录拷走，放到任意静态服务器（Nginx / `python -m http.server` / `npx serve`）。
3. 也可用 `npm run preview` 本地预览；建议以 16:9 横屏窗口游玩（不足 900px 宽的竖屏会显示横屏提示）。

## 架构

```
src/
  core/        规则内核（纯函数、可回放）
    types.ts       数据结构与 GameState
    constants.ts   境界/灵根/导演/精力等全部数值常数
    rng.ts         种子 + 计数器 RNG
    character.ts   角色创建与四维
    engine.ts      行动、突破、事件结算、推进月份、轮回
    storyteller.ts 事件导演（权重/冷却/保底/紧张度）
    world.ts       地图生成、邻接、灵气与地格事件权重
    social.ts      NPC 账本、社交、因果账本
    items.ts       法诀/灵宝/灵兽/丹药与坊市
    combat.ts      回合制战斗
    sect.ts        宗门与势力演化
    talents.ts / meta.ts  天赋与轮回元进度
    save.ts        存档 v8 迁移、设置清洗
  content/     静态内容（事件模板、物品、宗门、结局）
  ai/          AI 提案校验管线（只入池、不改状态）
  ui/          Phaser 场景（标题/角色/游戏）、面板、主题、音效、动效、引导
scripts/       E2E（Playwright）、模拟、vite 包装
tests/         vitest 单测与内容校验
docs/          宪章 / 设计 / 总计划 / 路线图 / 进度台账 / 阶段计划 / 截图
```

**铁律**：规则层确定性内核；AI 只提案不直接改状态（`validateProposal` + 效果白名单 + 入池后才可能被抽取）；事件结构化带因果与效果白名单；账本可回放（`seed + rngCounter`）；批量数值验证（模拟脚本作为回归门禁）。

## AI 提案管线

- `src/ai/proposal.ts`：`parseProposal` / `validateProposal` / `registerProposal` / `clearProposals` / `proposalCandidates` / `findProposal`。
- 顶层字段白名单；效果字段白名单与数值上下限；选项 2–4 个且至少一个非致死；id 必须带 `ai_` 前缀；非法提案不入池、不改 `GameState`。
- 设置里 `AI 提案` 开启时，导演在已入池提案中抽取；关闭时提案不生效，行为与无提案一致。
- `src/ai/index.ts` 提供 2 个内置示例提案，`src/main.ts` 启动时装入提案池。

## 文档

- `docs/MASTERPLAN.md`：总纲与阶段表
- `docs/ROADMAP.md`：路线图与验收清单
- `docs/PROGRESS.md`：进度台账
- `docs/plans/`：各阶段计划（P6–P9）
- `docs/screenshots/`：E2E 截图留证
