# 万劫问仙

> 一念起，万劫生。半立体 2.5D 开放世界 AI 实时生成修仙沙盒 RPG（v0.32.0 / P28）

在 Three.js 低多边形半立体世界里自由探索，捏脸创建角色；遭遇事件、对话、NPC、因果与剧情全部由大模型运行时实时生成；即时动作战斗、剑修与五行术法、百艺工坊、境界突破与天劫、轮回传承、图鉴、三卷存档均已接入。

## 玩法

- **角色创建**：可捏脸（脸型 / 发型 / 五行灵根）、调整身高与体型；创角后进入开放世界自由探索。
- **半立体 2.5D 世界**：Three.js 低多边形地形、植被、建筑、灵兽与敌人；等距俯视视角可旋转缩放；11 类地标（村落 / 城镇 / 坊市 / 宗门 / 遗迹 / 秘境 / 灵脉 / 妖巢 / 灵田 / 古碑 / 传送阵）、昼夜与天气变化；小地图与迷雾。
- **AI 实时生成**：统一 AI 接口层（`src/ai/`）支持配置模型、端点与密钥，无兜底错误提示；事件、选项、因果结算、NPC、对话、战斗开场均由模型运行时生成，规则层只接受白名单效果。
- **即时动作战斗**：WASD 走位，左键普攻，1–4 技能（五行术法 / 剑气斩 / 镇邪符 / 回气丹），空格闪避（无敌帧），冷却与连击；敌人 AI、伤害浮字、战斗胜负结算。
- **剑修与五行术法**：剑意条与「剑意·破军」、境界解锁「飞剑·流光」、五行相克与组合技、剑光拖尾与实体飞剑表现、战斗动作镜头。
- **百艺工坊**：采集（灵田 / 矿脉 / 妖穴）→ 炼丹（聚气 / 回春 / 凝神 / 破境丹，火候定品质）→ 炼器（玄铁剑 / 寒霜剑 / 灵晶法印）→ 符箓（离火符 / 护身符 / 遁地符）→ 阵法（聚灵阵 / 护身阵 / 聚财阵）→ 御兽（妖丹驯服、亲密度）。
- **境界与天劫**：10 大境界，修为圆满即可破境；结丹及以上须渡天劫（守御 / 硬抗，波数随境界提高），失败散修三成修为。
- **轮回传承**：寿元耗尽或死亡后结算传承点与前世记录；6 项传承天赋（前世余财 / 不灭真身 / 宿慧通明 / 雷劫不侵 / 灵植圣手 / 剑骨天成）在新一世开局生效。
- **图鉴**：9 类 52 项（灵材 / 丹药 / 法宝 / 符箓 / 阵法 / 灵兽 / 敌修妖兽 / 地标 / 境界），跨轮回累计。
- **多档存档**：三卷独立存档，支持继续 / 新开 / 删除；旧版单档自动迁移到第 1 卷；探索迷雾与因果记忆随存档保存。
- **设置与音效**：模型 / 端点 / 密钥 / 温度 / 最大输出 / 超时 / 并发配置，音效开关，正文字号（小 / 标准 / 大），Web Audio 合成音效。
- **美术工坊**：25 项素材（天空 / 地表 / 水面法线 / 立绘 / 灵兽 / 图标 / 符纹 / UI）支持图像 API 生成，未配置时由本地程序化出图替代。

## 运行

```bash
npm install          # 安装依赖（Node 20+）
npm run dev          # 本地开发（vite，默认端口 5173）
npm run build        # 类型检查 + 生产构建到 dist/
npm run preview      # 预览构建产物
```

Windows 下建议通过 `node scripts/vite-run.mjs` 运行 vite（脚本已把临时目录指向工程内 `.tmp`，避开系统临时目录权限问题）。

## 验证

```bash
npm run typecheck                                # tsc --noEmit
npm run test                                     # vitest（16 文件 131 项）
npm run build                                    # 类型检查 + 构建校验
npm run e2e                                      # Playwright E2E（20 步）
npm run simulate                                  # 批量离线模拟（默认 50 局，真实规则层 + 脚本化 AI）
node scripts/simulate.mjs --games=100 --seed=20261231 --years-per-step=3 --max-steps=2500
node scripts/simulate.mjs --games=5 --replay-out=.tmp/ai-replay.json   # 录制 AI 回放
node scripts/simulate.mjs --games=5 --replay-in=.tmp/ai-replay.json    # 校验回放并比对哈希
npm run ai:smoke                                 # 真实 AI 接口冒烟（需配置端点与密钥）
node scripts/gen_assets.mjs --kind all --force   # 重新生成程序化美术素材
```

### 离线模拟基准（`--games=100`，默认种子 20261231）

| 指标 | 实测 |
|---|---|
| 结局 | 寿元耗尽，坐化归道 100/100 |
| 终局境界 | 化神 2% / 炼虚 46% / 合体 36% / 大乘 16% |
| 平均境界 | 6.66（最低 5 / 最高 8） |
| 平均寿元 / 步数 | 2296 岁 / 760 步 |
| 累计遭遇 / 战斗 | 38000 / 7869（胜 7869） |
| 破境 / 天劫 | 628 / 366（成 366） |
| 发现地标 / 采集 / 百艺 | 2900 / 26217 / 6422 |
| 图鉴收录 | 47 / 52 |
| 可复现哈希 | 3588463839 |

> 模拟全程不调用网络：AI 请求由 `ScriptedAiProvider` 确定性应答，`--replay-out` / `--replay-in` 可回放并校验请求指纹与结果哈希。当前战斗平衡偏宽松（模拟中战斗全胜），后续可按需调整难度。

## 架构

```
src/
  core/        规则内核（纯函数、确定性）
    types.ts         数据结构与 GameState / MetaState / PastLife
    constants.ts     境界、属性、存档与时间等常数
    rng.ts           种子 + 计数器 RNG
    character.ts     角色创建、属性与四维
    game.ts          新局、日志、因果结算、修为与寿元
    breakthrough.ts  境界突破状态、天劫波数与伤害、渡劫结算
    reincarnation.ts 传承天赋、前世记录、传承点结算与开局应用
    codex.ts         跨轮回图鉴（9 类 52 项）
    arts.ts          采集与百艺：炼丹 / 炼器 / 符箓 / 阵法 / 御兽
    combat.ts        即时战斗内核（敌人、技能、伤害、状态、连击）
    sword.ts         剑意与剑修技能
    appearance.ts    捏脸、身高、体型、发型与配色
    save.ts           三卷存档、旧档迁移、MetaState
    settings.ts      音效与字号设置
  world/       世界生成：生境、高度、地标 POI、探索迷雾
  ai/          统一 AI 接口层
    config.ts / runtime.ts / director.ts / prompts.ts / schemas.ts / types.ts
    providers/      openai-compat.ts / mock.ts / scripted.ts（ScriptedAiProvider / ReplayAiProvider）
  render/      Three.js 半立体渲染
    world-render.ts  地形 / 水体 / 天空 / 相机 / 角色 / 交互 / 特效入口
    models.ts / buildings.ts / fx.ts / preview.ts
  sim/         批量离线模拟与平衡验证（simulate.ts）
  ui/          标题 / 创角 / HUD / 战斗与遭遇对话 / 百艺 / 图鉴 / 破境天劫 / 轮回 / 设置 / 音效 / 美术工坊
  app.ts       主循环、输入、模态与 AI 流程编排
  main.ts      入口
scripts/       vite 包装、E2E（e2e_p28.mjs）、离线模拟（simulate.mjs）、AI 冒烟、美术素材生成
tests/         vitest 单测与阶段回归（16 文件 131 项）
docs/          宪章 / 设计 / 总计划 / 路线图 / 进度台账 / 阶段计划 / 截图
assets/        美术素材提示词目录与生成清单
public/        静态资源（assets/gen 程序化素材与 manifest.json）
```

**铁律**：规则层确定性内核；AI 只提案不直接改状态（效果字段与数值范围白名单）；事件结构化并带因果与效果；账本与模拟可回放；批量数值验证（模拟脚本作为回归门禁）。

## 文档

- `docs/ROADMAP.md`：路线图与验收清单
- `docs/PROGRESS.md`：进度台账（按会话记录已完成事项与验证）
- `docs/plans/P28-open-world-2.5d-ai.md`：P28 2.5D 开放世界 AI 化重构计划
- `docs/screenshots/`：E2E 与美术验收截图
