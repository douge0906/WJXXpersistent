# 整体方案 · 2.5D 开放世界 + AI 实时生成（v3.0 全面重构）

> 版本 v1.1 ｜ 2026-12-30 ｜ 决策者：lead
> 依据：用户 m33402 指令（全面转向 2.5D、开放探索、AI 实时生成、无兜底、多玩法独立循环、可完全重构）；m33467 指令（终极目标、即时动作战斗、旧事件卡与事件链代码删除）；m33581/m33582 指令（2.5D 半立体 3D、角色建模可捏脸改身高、敌人/灵兽/建筑多姿多彩、不做像素贴图游戏、计划持久化防中断）。
> 旧版（v2.x，事件卡 + 事件链）停止推进，以 git tag `p26` 留档。
> 实施进度（2026-12-30）：阶段 0–4 初版已落地并验证（Three.js 半立体世界与捏脸创角、AI 统一接口层与无兜底、AI 世界导演、即时动作战斗初版；11 个测试文件 76 项、E2E 10 步通过），详见 `docs/PROGRESS.md` 会话 29 与 `docs/ROADMAP.md` 的 P28 验收清单。

---

## 一、最终目标（一句话）

**《万劫问仙》是一款 2.5D 开放世界 AI 修仙沙盒 RPG：玩家在广袤的修真大陆上自由探索、自行选择去向与因果；事件、对话、NPC、因果与剧情全部由大模型在运行时实时生成；战斗为即时动作战斗（WASD 走位、鼠标/数字键施放技能、闪避与冷却即时结算）；剑修、术法、特效、炼丹、炼器、符箓、阵法、御兽、探索、地图等玩法各有独立的循环与特色。**

> 这是终极目标：最终游戏必须同时满足「2.5D 半立体 3D 开放世界」「AI 实时生成且无兜底」「即时动作战斗」「角色建模可捏脸改身高 + 敌人/灵兽/建筑多姿多彩」「多玩法独立循环」五条，缺一不可。

### 最终成品（玩家视角）

- **进入游戏**：开局不再是一张文字卡，而是一片 2.5D 半立体的修真大陆——Three.js 渲染的 3D 低多边形场景（等距俯视相机、有海拔起伏、光照与阴影、天空与云雾、昼夜与天气、灵气流动），角色、妖兽、灵兽、建筑都是立体模型而非像素贴图。玩家在场景中自由走动，走到地标前与它交互。
- **角色建模**：创建角色时可以捏脸（脸型、眉眼、鼻、唇、肤色）、选发型与发色、选衣袍颜色与款式、调身高与体型，生成一个立体的、可随境界换装的 3D 角色；敌人、灵兽、建筑物也随地域与势力多姿多彩。
- **没有主线**：没有"第几章""下一章"，没有预先写好的事件链。玩家想去哪就去哪：进山、入城、访宗门、闯秘境、逛坊市、猎妖兽、采灵草、寻灵脉。
- **一切都是即时的**：踏进一个陌生山谷，大模型根据当前位置、天气、灵气浓度、境界、之前结下的因果，现场生成这里有什么、遇到谁、发生什么；你与 NPC 的每一句对话由大模型现场生成，并且记住你说过的话；你做的选择写入因果账本，若干时间后世界会来"回应"你（仇人来寻仇、受过恩的人来报恩、宗门记你一功、某个势力开始通缉你）。
- **自由输入**：玩家除了点击选项，还可以直接打字表达意图（"我想向这位老者请教剑法""我要在这里打坐三天""我想把这块玉卖给掌柜"），由 AI 裁决能发生什么，规则层负责结算数值。
- **即时战斗**：战斗是即时动作制——WASD 自由走位，鼠标左键/数字键 1–6 释放技能，空格/Shift 闪避（带无敌帧与冷却），技能冷却、灵力、剑意、状态全部即时结算；敌人有起手预警、弹道、追击与包围。不是回合制，也不是战棋。
- **各玩法都能玩**：战斗、剑修、术法、特效、炼丹、炼器、符箓、阵法、御兽、探索与地图，每个系统都有自己的操作、小游戏、成长线与跨系统联动，而不是一排数值按钮。
- **美术**：走「半立体 3D 低多边形 + 风格化渲染」路线，不是像素贴图游戏；贴图、天空、材质、立绘与图标等素材可以由图像生成 API 生成并接入，模型以程序化低多边形建模为主并支持用生成素材换肤。
- **AI 无兜底**：叙事层只有大模型这一条路。模型没配置或调用失败时，界面明确显示错误原因、重试按钮和设置入口，绝不用预写的固定剧情顶替。

---

## 二、需求 → 设计决策对照

| 用户要求 | 设计决策 |
|---|---|
| 改为 2.5D 半立体 | **Three.js (WebGL)** 半立体低多边形：等距俯视相机（透视相机 + 约 50° 俯角 + 可旋转/缩放），真实 3D 地形高度网格、3D 低多边形角色/妖兽/灵兽/建筑模型，光照与阴影、天空与云雾、粒子、昼夜与天气；非像素贴图 |
| 美术素材可调用 API 生成 | 资产生成管线 `scripts/gen_assets.mjs` + `public/assets/gen/manifest.json`；可配置图像 API（OpenAI 兼容 `/images/generations`、WorkBuddy、本地服务）生成贴图/天空/材质/图标/立绘；模型本身为程序化低多边形 3D；游戏内提供「美术工坊」入口 |
| 玩家自由度高 | 无主线、无锁定区域；行动完全由地点/NPC/自身状态决定；支持选项式与自由文本式行动；AI 生成选项，规则层校验效果 |
| 开放探索、非事件链线性 | 移除 `chain` 事件链与事件卡主循环；改为大地图自由探索 + 遭遇/交互覆盖层；玩家自己决定去往何处 |
| 事件/对话/NPC/因果/剧情实时生成 | `AiDirector` 在进入地块、接近/交谈 NPC、战斗开始/回合/结束、突破、采集、炼丹、世界时间推进、玩家自由输入时按需调用大模型；结果写入存档与账本 |
| 无兜底，只调用大模型 | 删除 `RuleProvider` 与全部静态事件/剧情文本的兜底路径；AI 未配置/失败/输出非法 → 抛 `AiError` → 错误弹窗（重试/设置），不产出预写剧情；测试通过注入 `MockAiProvider` 完成 |
| 每完成一点提交 GitHub | 每个子任务完成并通过类型检查/单测/构建后立即 `git commit` + `git push` |
| 多个玩法各有特色 | 见「六、玩法系统」九大系统，每个都有独立循环、操作与成长线；战斗为即时动作战斗（WASD 走位、鼠标/数字键技能、闪避与冷却，非回合制/非战棋） |
| AI 统一接口层、可配置模型与密钥 | `src/ai/` 重写：`AiProvider` 接口 + `OpenAICompatProvider`（含 `x-opencode-session`）+ `AiRuntime` + `AiConfig`（provider/baseUrl/model/apiKey/sessionId/temperature/maxTokens/timeout）；设置面板可改；请求日志可查；密钥只存本地，不入库 |
| 测试与模拟同步改造 | `MockAiProvider`/`ScriptedAiProvider`/`RecordedAiProvider`；契约测试、无兜底测试、规则单测、E2E 注入、真实 API 冒烟脚本、模拟器接入 |

---

## 三、技术架构总览

```
┌──────────────────────────────────────────────────────────────┐
│ UI 层 src/ui/  HUD / 对话窗 / 面板 / 工坊小游戏 / 设置 / 图鉴 │
├──────────────────────────────────────────────────────────────┤
│ 2.5D 渲染 src/render/  等距投影、层级、相机、光效、粒子、天气  │
├──────────────────────────────────────────────────────────────┤
│ 世界层 src/world/  分块地图、地形、POI、寻路、迷雾、时间、势力  │
├──────────────────────────────────────────────────────────────┤
│ AI 导演 src/ai/  统一接口 / 上下文 / JSON 校验 / 队列 / 日志    │
├──────────────────────────────────────────────────────────────┤
│ 规则内核 src/core/  角色、境界、背包、战斗、炼丹、炼器、符箓、  │
│ 阵法、御兽、因果账本、存档（确定性、纯函数、可回放）             │
└──────────────────────────────────────────────────────────────┘
```

- **渲染**：Three.js（`three` WebGL 渲染器）半立体 3D 低多边形场景 + 等距俯视 2.5D 相机；地形网格、水体、植被、建筑、角色模型、光照阴影与粒子；移除 Phaser 2D 渲染。
- **状态**：单一 `GameState` 对象 + 纯函数规则；`localStorage` 存档（带 `schemaVersion`）。
- **界面**：DOM/HTML/CSS 覆盖层（中文排版与表单更清晰，捏脸滑块、设置面板、对话窗、HUD 用 DOM 实现）。
- **AI**：浏览器直接 `fetch` 调 OpenAI 兼容接口（CORS 允许）；配置保存在 `localStorage`。
- **工程**：Vite 7 + TypeScript 5.9 + Vitest 5 + Playwright。

### 3.1 关键模块目录（规划）

```
src/
  ai/          types.ts config.ts providers.ts runtime.ts director.ts prompts.ts validate.ts log.ts errors.ts
  world/       world.ts tiles.ts pois.ts pathfind.ts weather.ts time.ts factions.ts
  render/      iso.ts camera.ts mapRenderer.ts actors.ts effects.ts lighting.ts
  core/        types.ts constants.ts character.ts inventory.ts combat.ts alchemy.ts forging.ts
               talismans.ts formations.ts beasts.ts cultivation.ts causality.ts save.ts settings.ts
  ui/          TitleScene.ts CharacterScene.ts WorldScene.ts CombatScene.ts DialogueOverlay.ts
               WorkshopModal.ts WorldMapModal.ts CodexModal.ts SettingsModal.ts AiErrorModal.ts ...
  content/     items.ts beasts.ts talisman-runes.ts (仅规则数据：物品/灵兽/符文等，不含剧情)
scripts/       gen_assets.mjs ai_smoke.mjs simulate.mjs e2e_*.mjs
```

---

## 四、AI 统一接口层（核心，阶段 1 先做）

### 4.1 接口定义（`src/ai/types.ts`）

```ts
export type AiMessage = { role: 'system' | 'user' | 'assistant'; content: string };
export type AiTaskKind =
  | 'world_intro'
  | 'event_create'
  | 'event_resolve'
  | 'npc_create'
  | 'npc_dialogue'
  | 'free_action'
  | 'combat_intro'
  | 'combat_turn'
  | 'combat_outro'
  | 'alchemy_recipe'
  | 'artifact_forge'
  | 'talisman_rune'
  | 'formation_plan'
  | 'beast_encounter'
  | 'beast_tame'
  | 'causality_trigger'
  | 'world_tick'
  | 'journal';

export interface AiRequest {
  kind: AiTaskKind;
  system: string;
  messages: AiMessage[];
  json?: boolean;
  maxTokens?: number;
  temperature?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
}
export interface AiResponse {
  text: string;
  model: string;
  usage?: { promptTokens?: number; completionTokens?: number };
  latencyMs: number;
  raw?: unknown;
}
export interface AiProvider {
  readonly id: string;
  readonly kind: 'opencode' | 'openai' | 'ollama' | 'mock';
  readonly model: string;
  generate(req: AiRequest): Promise<AiResponse>;
}
export type AiErrorCode =
  | 'not_configured' | 'network' | 'http' | 'timeout'
  | 'invalid_json' | 'schema' | 'aborted';
export class AiError extends Error {
  constructor(public code: AiErrorCode, message: string, public detail?: unknown) { super(message); }
}
```

### 4.2 配置（`src/ai/config.ts`）

```ts
export interface AiConfig {
  provider: 'opencode' | 'openai' | 'ollama' | 'custom';
  baseUrl: string;      // 默认 https://opencode.ai/zen/go/v1
  model: string;       // 默认 deepseek-v4.1-flash
  apiKey: string;      // 只存 localStorage，不入库、不打印
  sessionId: string;   // opencode 类型时发送 x-opencode-session
  temperature: number; // 默认 0.8
  maxTokens: number;   // 默认 900
  timeoutMs: number;   // 默认 45000
}
```

- 存储键：`wjxx.ai.config.v3`（`localStorage`）。
- 默认值即为用户提供的 OpenCode Go 接入（端点 `https://opencode.ai/zen/go/v1/chat/completions`，模型 `deepseek-v4.1-flash`，请求头 `Authorization: Bearer <apiKey>` 与 `x-opencode-session: <sessionId>`）。
- 开发期允许从 `VITE_OPENCODE_API_KEY` 环境变量读取密钥；`.env.local` 加入 `.gitignore`，任何密钥都不提交到仓库。
- 设置面板：provider 下拉、baseUrl、model、apiKey（密码框）、sessionId、temperature、maxTokens、timeoutMs；提供「测试连接」按钮（发一条最小请求并显示状态/耗时/返回摘要）。

### 4.3 Provider（`src/ai/providers.ts`）

- `OpenAICompatProvider`：`POST ${baseUrl}/chat/completions`，`Content-Type: application/json`，`Authorization: Bearer ${apiKey}`，opencode 类型附带 `x-opencode-session: ${sessionId}`；body `{model, messages, temperature, max_tokens, response_format?: {type:'json_object'}}`；解析 `choices[0].message.content` 与 `usage`；非 2xx → `AiError('http', status + body 摘要)`；网络错误 → `AiError('network')`；超时 → `AiError('timeout')`。
- `OllamaProvider`（可选）：`POST ${baseUrl}/api/chat`。
- `MockAiProvider`：仅测试注入（`setAiProviderForTest`），按 `AiRequest.kind` 返回构造好的 JSON，**不是运行时兜底**。

### 4.4 运行时（`src/ai/runtime.ts`、`src/ai/log.ts`）

- `getAiRuntime()` 单例；`runText(req)` / `runJson<T>(req, validate)`。
- 队列：最大并发 2，按 FIFO 排队；支持 `signal` 取消。
- `runJson`：提取 JSON（容忍 ```json 代码块）→ `JSON.parse` → `validate(value)`；解析或校验失败时，把错误信息附在对话里重试 1 次；仍失败 → `AiError('schema' | 'invalid_json')`。
- 请求日志：环形缓冲最近 100 条（kind、model、耗时、token、成功/失败、错误码、提示词摘要）；设置面板可查看/清空/导出。
- 缓存：同一 `kind + 上下文哈希` 在短时间（如 5 分钟）内复用结果，避免 UI 重复触发同一次调用。
- **无兜底**：`runText/runJson` 绝不返回预写文本；所有调用方必须 `try/catch` 并在 UI 通过 `AiErrorModal` 呈现错误（原因 + 重试 + 去设置）。

### 4.5 AI 导演（`src/ai/director.ts`）

职责：把游戏状态压缩成提示词上下文并调用对应任务。

- `buildContext(state)`：角色（境界、属性、状态、装备、灵兽）、位置（坐标、地形、灵气浓度、天气、时辰）、附近 POI、附近 NPC（名字、关系、最近记忆）、因果账本最近 N 条、最近 8 条见闻、当前目标/自由输入。
- 任务：`worldIntro`、`createEvent`、`resolveEvent`、`createNpc`、`npcDialogue`、`freeAction`、`combatIntro/Turn/Outro`、`alchemyRecipe`、`artifactForge`、`talismanRune`、`formationPlan`、`beastEncounter/Tame`、`causalityTrigger`、`worldTick`、`journal`。
- 输出 Schema 用运行时校验（`src/ai/validate.ts`），效果类型走白名单：

```ts
type EffectType =
  | 'cultivation' | 'hp' | 'mood' | 'spiritStones'
  | 'item' | 'equip' | 'beast' | 'npc' | 'karma'
  | 'combat' | 'discover' | 'flag' | 'teleport' | 'end';
```

- 示例（`event_create`）：

```json
{
  "title": "雾中古碑",
  "text": "山谷尽头的石碑被青苔覆盖……",
  "mood": "ominous",
  "choices": [
    {
      "id": "a", "label": "以灵力拂去苔藓", "hint": "悟性检定 · 难度 55",
      "check": { "attr": "comprehend", "dc": 55 },
      "effects": [
        { "type": "cultivation", "amount": 15 },
        { "type": "karma", "target": "self", "delta": 1, "note": "窥见古碑残文" }
      ]
    }
  ]
}
```

- 越界数值在规则层做 clamp，未知效果类型视为校验失败并重试。

---

## 五、世界与 2.5D 探索

- **世界**：程序化生成的大陆网格（初版 80×80，可扩展），seeded；地形：平原、森林、山岳、水域、荒漠、雪原、沼泽、灵脉；POI：村落、城镇、坊市、宗门、遗迹、秘境、妖巢、灵田、古碑、传送阵。
- **半立体 3D 建模**：
  - 角色：程序化低多边形人形——头/躯干/四肢/衣袍/发髻/佩剑，可捏脸（脸型、眉、眼、鼻、唇、肤色）、发型发色、衣色，可改身高与体型；行走动画（四肢摆动、衣摆）。
  - 敌人：山贼、妖修、妖兽（狼、虎、蛇、鹰等）等，按区域与境界变化体型、配色、角/羽/鳞/尾等特征。
  - 灵兽：可收服的灵狐、灵鹤、玄龟、火麟等，带灵气光环与专属配色。
  - 建筑：民居、客栈、坊市、宗门山门与殿宇、楼阁、古碑、祭坛、传送阵、洞府等，按势力/地域使用不同屋顶、配色与院落。
  - 自然物：松树、竹林、桃树、奇石、药草、莲花、山峦、云海、瀑布。
- **2.5D 表现**：Three.js 透视相机固定俯角（可滚轮缩放、Q/E 旋转），高度地形网格与水面、建筑/树木/角色立体模型，方向光阴影；昼夜色调、天气粒子（雨、雪、雾、落叶）、灵气点粒子；迷雾（未探索/已探索/当前可见）。
- **操作**：WASD/方向键移动（相机相对方向），鼠标点击/数字键施放技能，空格/Shift 闪避；附近可交互对象出现交互提示（E 交互）；快捷键打开地图、人物、行囊、日志、设置。
- **时间与世界**：游戏内月/日/时辰推进（移动/修炼/行动消耗时间）；灵气潮汐与天气影响修炼与遭遇；世界 tick 时 AI 生成势力动态与传闻。
- **探索反馈**：探索度、图鉴、发现记录；每个新地标第一次进入必触发一次 AI 生成的内容。

---

## 六、玩法系统（各有独立循环与特色）

| 系统 | 核心循环 | 特色机制 | 成长/产出 |
|---|---|---|---|
| **探索** | 移动 → 发现地标/线索 → 采集/遭遇 → 决策 → 回城/闭关 | 迷雾、昼夜、天气、灵气潮汐、AI 随机遭遇、自由文本行动 | 探索度、图鉴、资源、线索 |
| **地图** | 查看世界图 → 规划路线 → 前往 → 解锁传送阵 | 分块地貌、区域灵气/危险度、势力动态、传闻定位 | 解锁区域与传送点 |
| **战斗（即时动作）** | 遭遇妖兽 → 实时走位/普攻/技能/闪避 → 击杀或脱战 → 结算 | **WASD 移动、鼠标左键普攻、数字键 1–6 技能、空格/Shift 闪避（无敌帧+冷却）**；五行相生相克、弹道与范围预警、状态与破绽、连击、击退、冷却与灵力管理、战后 AI 叙事 | 境界、功法、掉落 |
| **剑修** | 普攻/格挡攒剑意 → 剑招消耗剑意 → 飞剑追击 | 剑心五境（引气/淬锋/凝意/御剑/剑域）、连斩 combo、完美格挡、御剑飞行加速探索 | 剑诀、本命剑品阶 |
| **术法** | 选择术法 → 蓄力/施放 → 触发五行反应 | 五行反应（水生木、木生火、火生土、土生金、金生水；相克反伤）、法术组合、自创术法（AI 文案+模板数值） | 术法熟练度、悟性 |
| **特效** | 每次施法/命中/突破/天气都有视觉反馈 | 粒子、拖尾、震屏、命中停顿、闪白、伤害数字、灵气流、天气；每系法术有视觉签名 | 视觉表现与性能预算 |
| **炼丹** | 采药 → 得方/试验 → 火候小游戏 → 成丹 → 服用 | 文武火、投药时机、品阶（下/中/上/极品）、丹毒与耐药、炸炉 | 丹方、丹品、突破辅助 |
| **炼器** | 采矿/得材 → 图纸 → 锻造小游戏 → 铭刻 → 装备/法宝 | 淬火温度、锤打节奏、词条、镶嵌、祭炼；法宝带主动效果 | 器胚、法宝、灵石收入 |
| **符箓** | 备纸墨朱砂 → 画符（轨迹输入） → 成符 → 战斗/探索使用 | 笔画判定、符文组合、自创符、符效：攻击/防御/遁逃/辅助 | 符文图鉴、战力爆发 |
| **阵法** | 得阵图 → 布阵（阵旗/阵眼/五行位）→ 生效 → 维护/破阵 | 战斗光环、世界结界、聚灵阵、传送阵、护山阵；灵石供能 | 阵图、领地 |
| **御兽** | 遇兽 → 削弱/投喂 → 驯服 → 养成 → 出战/坐骑/守护 | 灵兽属性与技能、进化、亲密度、兽栏、AI 命名与传说 | 灵兽战队、探索助力 |
| **修炼** | 吸收灵气 → 修为 → 突破 → 天劫 | 寿元、心魔、闭关快进、灵根/体质 | 境界与寿元 |
| **NPC/对话/因果/剧情** | 接近 NPC → 实时对话/自由输入 → 行动 → 写入因果账本 → 世界回应 | AI 人格/目标/记忆/情感；因果到期触发；传闻 | 关系、因果、传闻、开图 |
| **坊市/宗门** | 交易、接任务、贡献、大比 | AI 生成商人、任务、契约 | 灵石、功法、人脉 |

每个系统的实现都会包含：规则模块（纯函数）、UI 小游戏/操作、AI 生成接入点、单元测试与 E2E 截图。

---

## 七、美术素材 API 生成

- **目标**：半立体 3D 风格所需的贴图（地表、岩石、水面、天空）、角色/NPC/妖兽立绘与图标、符纹、阵图、UI 皮肤可由图像 API 生成并落盘；角色/敌人/灵兽/建筑主体为 3D 低多边形模型，不用像素贴图。
- **管线**：`scripts/gen_assets.mjs --kind <textures|portraits|beasts|items|runes|ui|all>`，读取 `assets/prompts.json`（统一「半立体 3D 低多边形仙侠」提示词前缀 + 每项差异），调用可配置图像服务，保存到 `public/assets/gen/<key>.png`，写 `manifest.json`（key、prompt、model、尺寸、文件）。
- **可配置来源**：OpenAI 兼容 `/images/generations`、WorkBuddy、本地图像服务；密钥与端点通过环境变量或设置面板配置，不入库。
- **游戏内接入**：`src/render/assets.ts` 读取 manifest，缺失时用纯色几何占位（仅开发占位，不是叙事兜底）。

---

## 八、测试与模拟改造

- **契约测试**：`OpenAICompatProvider` 请求体/请求头（Bearer、`x-opencode-session`）、非 2xx/网络/超时错误码；`runJson` 解析与重试。
- **无兜底测试**：未配置 AI 或 AI 报错时，事件/对话生成抛 `AiError`，不返回任何预写剧情文本。
- **规则单元测试**：境界/属性、战斗伤害、炼丹品质、炼器词条、符箓判定、阵法加成、御兽驯服、因果账本、存档读写。
- **E2E**：Playwright 注入 `MockAiProvider`（通过 `localStorage` 配置 + 页面内 mock 或本地 mock HTTP 服务），覆盖 启动 → 2.5D 移动 → 进入 POI → AI 事件 → 选项结算 → 对话 → 战斗 → 工坊 → 存档；刷新 `docs/screenshots/`。
- **真实 API 冒烟**：`scripts/ai_smoke.mjs` 使用 `.env.local` 中的 OpenCode Go 密钥调用 `deepseek-v4.1-flash`，验证返回 JSON。
- **模拟**：`scripts/simulate.mjs` 改为 `ScriptedAiProvider` 驱动（固定脚本池 + 固定种子），验证境界分布；另提供 token/延迟测量。

---

## 九、阶段计划（每阶段独立验收、提交、推送）

| 阶段 | 内容 | 验收 |
|---|---|---|
| **阶段 0** | 整体方案文档、CHARTER v3.0、ROADMAP/PROGRESS 记录、清理旧 P27 草稿、更新目标 | 文档提交并推送 |
| **阶段 1** | AI 统一接口层重写：types/config/providers/runtime/log/validate/errors + 设置面板（模型/密钥/端点/会话头/测试连接）+ 无兜底错误弹窗 + 单元测试 + 真实 API 冒烟 | `npx tsc --noEmit`、`npx vitest run`、`node scripts/ai_smoke.mjs` 调用 `deepseek-v4.1-flash` 成功；提交推送 |
| **阶段 2** | **2.5D 半立体 3D 世界与探索**：Three.js 渲染器、等距俯视相机、高度地形与水体、低多边形建筑/植被/敌人/灵兽、角色建模（捏脸、身高、体型、发型、衣色）与创建界面、移动、迷雾、POI、昼夜天气、世界地图 UI；新启动流程（标题 → 捏脸创建角色 → 半立体 3D 世界） | E2E 截图（半立体 3D 场景可见、捏脸参数生效、角色可移动）；提交推送 |
| **阶段 3** | AI 世界导演：进入 POI 触发 AI 事件、AI 选项与结算、NPC 实时生成与对话（含自由输入）、因果账本与世界回应、存档保存生成结果 | 单测 + E2E（mock AI）全通；提交推送 |
| **阶段 4** | **即时动作战斗**（WASD 走位、鼠标/数字键技能、闪避无敌帧、冷却、敌人起手预警与弹道、五行、状态与连击）+ 剑修（剑意/飞剑/连斩）+ 术法（五行反应）+ 特效（粒子/震屏/命中反馈） | 单测 + E2E 战斗截图；提交推送 |
| **阶段 5** | 五大工坊玩法（每个单独提交）：炼丹、炼器、符箓、阵法、御兽 | 各自单测 + E2E；提交推送 |
| **阶段 6** | 美术资产 API 生成管线 + 接入半立体素材（贴图/立绘/图标）+ 美术工坊 | `node scripts/gen_assets.mjs` 产出 manifest 与图片；提交推送 |
| **阶段 7** | 系统整合：背包/装备/物品/坊市/宗门/修炼/突破/天劫/轮回/图鉴/引导/设置 | 完整一局可玩；E2E 全套；提交推送（已完成，tag p28h） |
| **阶段 8** | 测试、模拟、E2E 全面改造与平衡验证；文档收尾；发布 | 全测试绿、文档与标签更新；提交推送（已完成，tag p28i） |
| **阶段 9** | 坊市系统：坊市地标交易（灵材/丹药/符箓/法宝）、出售回收、法宝装备、模拟器接入与 E2E | 规则单测 + 模拟 + E2E 全绿；提交推送（已完成） |
| **阶段 17** | 修炼系统：闭关四档快进、心魔与走火入魔、灵根升阶、体质蜕变 | 规则单测 + 模拟 + E2E 全绿；提交推送（已完成） |
| **阶段 18** | 五行反应：元素光环残留、异种命中相克爆裂/相生连锁、术法与兽技交替引爆 | 规则单测 + 模拟 + E2E 全绿；提交推送（已完成） |
| **阶段 19** | 自创术法：五行×形态悟创专属技能（槽 7/8）、百艺自创分页、与原生术法同源连携/状态/反应 | 规则单测 + 模拟 + E2E 全绿；提交推送（已完成） |
| **阶段 20** | 魔君讨伐：秘境/遗迹 Boss（专属血条、范围技、半血召唤魔仆）与讨伐奖励 | 规则单测 + 模拟 + E2E 全绿；提交推送（已完成） |
| **阶段 21** | 魔君狂暴：≤30% 狂暴 / ≤10% 嗜血二阶段（移速伤害飙升、血条变色、范围技强化）与狂暴讨伐加成 | 规则单测 + 模拟 + E2E 全绿；提交推送（已完成） |
| **阶段 22** | 洞府经营：四阶洞府晋升（灵石+灵材）、灵田播种收获、聚灵阵修为与丹房炼丹提品加成 | 规则单测 + 模拟 + E2E 全绿；提交推送（已完成） |
| **阶段 23** | 魔君专属掉落：三魔君各掉专属宝材（残魂/镇魂玉/芯核），入图鉴与坊市，锻台新噬魂剑/傀儡臂 | 规则单测 + 模拟 + E2E 全绿；提交推送（已完成） |
| **阶段 24** | 宗门领地争夺：出征六块无主之地（战力对防务）、纳入治下每日产出灵石、隔日收取（封顶七日）、45 息出征冷却 | 规则 + UI + 模拟 + E2E 第 27 步 |
| **阶段 25** | 领地防御战：治下之地遭敌袭（每日判定）、守成缴获三日产出／失守脱离、每块治下 +15 宗门战力、面板战报 | 规则 + UI + 模拟 + E2E 第 28 步 |
| **阶段 26** | 三宗声望：任务/大比积声望、坊市购价折扣（最高 -20%）、献礼转投他门（原宗 -20/新宗 +30）、敌袭点名敌宗 | 规则 + UI + 模拟 + E2E 第 29 步 |
| **阶段 27** | 声望里程碑：敌意至极迎战敌宗使者（冷却 1 日）、交情至深收结盟大礼（冷却 3 日） | 规则 + UI + 模拟 + E2E 第 30 步 |
| **阶段 28** | 轮回商铺：传承点逐级购买六件货品，跨轮回开局生效 | 规则 + UI + 模拟 + E2E 第 31 步 |
| **阶段 29** | 渡劫护法：天劫前自选四护法减伤，引雷时生效一次渡劫 | 规则 + UI + 模拟 + E2E 第 32 步 |
| **阶段 30** | 区域事件链：四条地标连锁增益（折扣/采集/修为/声望），到访窗口触发 | 规则 + UI + 模拟 + E2E 第 33 步 |
| **阶段 34** | 天象与昼夜氛围：日弧与月光接力、340 颗恒星与日月晕精灵、sRGB 夜蓝昼暖调色、雾/水面/尘埃/云层/远山联动、天气仅按比例修正环境光 | 规则单测 + E2E 40 步回归全绿 |
| **阶段 31** | 美术全面升级：ACES 色调映射与补光、昼夜太阳弧线与水面/尘埃联动、灯笼光晕与浮尘粒子、松柏/阔叶双树形、界面晕影与动效；本地预览 AI 同源代理 | 规则单测 + E2E 40 步回归全绿 |
| **阶段 32** | 地标建筑造型深化：台基/飞檐/宝顶、三层楼阁、条纹棚布、重檐山门、自转符环与悬浮灵晶、柔光晕、精英与魔君体型放大 | 造型单测 + E2E 40 步回归全绿 |
| **阶段 33** | 敌人造型差异化：山匪头巾兽皮、散修斗笠、魔修双角血环、鬼修半透明漂浮、傀儡金属关节符核、魔将双角披风 | 造型单测 + E2E 40 步回归全绿 |
| **阶段 10** | 宗门系统：三大宗门择师门、宗门任务、贡献位阶、宗门大比；宗门地标入口与快捷键；模拟器与 E2E 接入 | 规则单测 + 模拟 + E2E 全绿；提交推送（已完成） |
| **阶段 11** | 藏经阁与功法系统：以宗门贡献修习 15 本三阶功法（通用 + 三宗秘传），最多同时运转 3 门，提供攻击 / 气血上限 / 灵力上限 / 修为获取 / 采集加成；宗门弹窗「藏经阁」页签；模拟器与 E2E 接入 | 规则单测 + 模拟 + E2E 全绿；提交推送（已完成） |
| **阶段 12** | 战斗难度与敌人多样性：四档难度（轻松 / 标准 / 艰难 / 炼狱）影响敌人气血、伤害、精英概率与奖励倍率；新增鬼修、傀儡、魔将 3 种敌人与高境界地标组合；精英敌人；战斗战利品结算与展示；创角难度选择、HUD 难度显示；模拟器 `--difficulty` 与战败统计；E2E 接入 | 规则单测 + 模拟 + E2E 全绿；提交推送（已完成） |
| **阶段 13** | 传送阵互联：到访激活、按距离耗灵石传送、传送阵弹窗、传送阵地标入口、世界地图激活标记与图例；模拟器接入与 E2E 步骤 | 规则单测 + 模拟 + E2E 全绿；提交推送（已完成） |
| **阶段 14** | 御兽系统：灵兽兽技（眩晕/破甲/灼烧/冻结）、亲密度喂食、进化（霜月狼王/赤瞳虎王/玄水蛟）、兽栏切换、AI 赐名与传说；模拟器与 E2E 接入 | 规则单测 + 模拟 + E2E 全绿；提交推送（已完成） |
| **阶段 16** | 大世界重构（160 格世界、远山流云远景、建筑群地标、自由视角）与开局随机金手指六路线（老爷爷/签到/小绿瓶/随身空间/系统面板/扮猪吃虎） | 规则单测 + 模拟 + E2E 全绿；提交推送（已完成） |

---

## 十、迁移清单（旧版 → 新版）

- **替换/删除（随阶段推进逐个移除）**：
  - `src/core/chains.ts`、`src/content/events.ts`、`src/content/foreshadow-hints.ts`、`src/core/storyteller.ts`、`src/core/director.ts`（旧事件导演）。
  - `src/ai/proposal.ts`、`src/ai/validator.ts`、`src/ai/narrator.ts`、`src/ai/prompts.ts`（旧「AI 提案」路径）。
  - `src/ui/eventVisuals.ts` 旧事件卡映射、`src/ui/GameScene.ts` 旧事件卡主循环、`src/ui/CodexModal.ts` 旧页签。
- **保留并演进**：`src/core/constants.ts`（境界/属性数值）、`src/core/types.ts`（精简扩展）、`src/core/items.ts`、`src/core/character.ts`、`src/core/save.ts`、`src/core/settings.ts`、`src/ui/theme.ts`、`src/ui/sfx.ts`、`src/ui/widgets.ts`、`src/ui/motion.ts`、E2E 脚本框架与测试基础设施。
- **存档**：`schemaVersion` 升到 3；旧存档启动时不加载，提示重新开局。
- **回退点**：旧版本保留在 `p26` tag。

---

## 十一、风险与对策

| 风险 | 对策 |
|---|---|
| 大模型延迟/成本 | 仅在交互时调用；限制 `maxTokens`；短时缓存；队列并发 2；UI 显示加载状态；失败可重试 |
| 大模型输出不稳定 | 严格 JSON 提示 + 运行时校验 + 一次修复重试；效果白名单与数值 clamp |
| 无兜底导致 API 故障时流程中断 | 这是明确需求：只显示错误原因、重试、去设置；不产出预写剧情 |
| 半立体 3D 性能 | 低多边形面数预算、地形分块与视距裁剪、合并几何体、阴影贴图分辨率控制、粒子上限、按需渲染 |
| 重构范围大 | 分阶段可运行；每阶段测试通过即刻提交推送；保留 `p26` 回退 |
| 测试无法调真实模型 | 注入 `MockAiProvider`；真实 API 冒烟单独脚本、限次调用 |

---

## 十二、计划持久化与防中断

- 持久目标：会话 `create_goal` 记录终极目标（2.5D 半立体开放世界 AI 修仙沙盒 + 即时战斗 + 多玩法 + 捏脸建模 + 计划持久化）。
- 仓库内计划：本文件 `docs/plans/P28-open-world-2.5d-ai.md`、`docs/CHARTER.md`（v3.0）、`docs/ROADMAP.md`（阶段清单）与 `docs/PROGRESS.md`（每次会话记录）。
- 每次完成一个可验收的小点即：跑类型检查/单测/构建（必要时 E2E）→ 更新 `docs/PROGRESS.md` → `git commit` → `git push` → 打 tag。
- 任务中断后恢复方式：阅读 `docs/PROGRESS.md` 最后一条、`docs/ROADMAP.md` 未勾选项与 `git status`/`git log -5`，从最后一个未完成阶段继续。
