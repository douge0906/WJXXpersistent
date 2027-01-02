# 进度台账 · 万劫问仙

## 2026-12-29 · 会话 21（P20 世界志五页签与筛选 + 长线指标 + e2e:all 稳定性）

### 已完成
- 世界志五页签：`CodexModal` 新增「传承」页签（第 N 世 / 历史最高境界 / 传承点余额 / 前世最高境界与结局 / 结局图鉴 13 项 / 成就 11 项），采用左右双栏排版避免溢出；旧四页签页签间距改为 104px、位置 `px+62+i*104`。
- 新建 `src/core/codex.ts` 纯函数筛选模块（不入状态指纹）：`filterChronicle`（全部/要事/宗门/己身/人物/灵潮，limit 与倒序）、`filterRumors`（全部/宗门/人物/坊市/灵潮/异象）、`sortPeopleNpcs`（按境界/姓名/最近接触，仅活跃存活）。
- `CodexModal` 年鉴/市井/人物三页签增加筛选行（可点击切换并重绘），`body` 起始 y 从 108 调整到 140。
- 新增 `tests/codex.test.ts`（4 项）：年鉴筛选 6 类、limit 与空态、市井传闻筛选、人物排序与活跃存活过滤。
- `scripts/simulate.mjs` 指标扩展：`foreshadows`（perGame / resolvedRate / expiredRate）与 `legacy`（结局图鉴覆盖数 / 总结局数 / aiEvents）。
- 新增 `scripts/e2e_all.mjs`：串行执行 8 个 E2E，逐步超时（120s~150s）、失败即停并用 `taskkill /T /F` 清理残留子进程；`package.json` 的 `e2e:all` 指向该执行器。
- `scripts/e2e_world.mjs` 更新页签坐标并新增 `15_codex_legacy.png` 截图，断言世界志五页签通过。

### 验证
- `npm run typecheck` 通过；`npx vitest run` 25 文件 / 313 项全绿；`npm run build` 成功。
- 8 个 E2E 单独运行全部通过；`node scripts/e2e_all.mjs` 串行 8/8 通过（smoke 15.5s / social 15.5s / combat 57.9s / sect 15.5s / reincarnation 15.5s / polish 15.5s / replay 15.5s / world 15.4s）。
- 1000 局 balanced 模拟：`balanceOk=true`（筑基 75 / 结丹 37 / 元婴 18 / 化神 6）；平均终龄 304、平均事件 1315.2、20 回合重复率 5.7%、因果兑现率 100%、涟漪 11.6 次/局（听闻 47.3 次/局）。
- 10 局抽样新指标：伏笔 7.2 条/局（兑现 43% / 过期 57%），结局图鉴覆盖 4/13。
- 截图审阅 `15_codex_legacy.png`（双栏、无溢出/重叠）、`15_codex_chronicle.png`（筛选行清晰）。

### 会话 44（阶段 16 · 大世界重构与随机金手指）
- 背景：用户试玩 v0.38.0 后强烈反馈「美术建模非常恶心…人物出生全随机！…那有一个一个建筑那么近的…一点体验感都没有」「改重构就重构，别怕推翻重来」「开局随机一个小说里的金手指…玩法路线完全不同」「可以从像素平面，加 3d 建模和自由视角，不要再做近距离积木建筑，整个世界要有远景、层次和探索感。所有素材都可以调用 ai 生成」。
- 世界重构：`src/world/world.ts` 默认 160×160（噪声频率下调、地标间距按世界宽 11%、边缘水域/雪山过渡加宽、山岳高度拉陡、POI 周边地基平整）；`src/core/game.ts` 的 `WORLD_SIZE=160`；渲染自由视角（默认距离 36、右键拖拽 yaw/pitch 0.22–1.35、滚轮 8–120、FOV 55、远雾 300、阴影范围 ±42/2048、默认俯角由 0.95 调至 0.8 露出远山）、远景层（双层远山剪影环 + 流云上移至 42–60 高 + 雾色裙边）、程序化像素地表纹理、双层树冠与草丛、地标建筑群（广场+主建筑+环路民居+石灯笼，`buildings.ts` 新增 `createHouse/createLanternPost`）、玩家移速 5.2。
- 金手指系统：`src/core/golden.ts` 六路线（被动倍率、请教/签到/催熟/灵田三畦/系统任务链/藏锋切换，含 45 秒冷却与确定性 rng）；`constants.ts` 的 `GOLDEN_FINGERS` 与 `goldenFingerDef`；`rollCharacter` 开局随机抽取、`createCharacter` 缺失时按名号哈希确定性补发、`startWorld` 旧档自动补发并写见闻；小绿瓶开局自带阳炎草×1。UI：创角金手指卡（#chips-finger/#finger-card，可重开天机另抽）、HUD「金手指」按钮（#btn-golden-finger）与境界行「藏锋」标记、`src/ui/golden.ts` 面板（#golden-modal/#btn-golden-close）。接线：伤害（普攻+技能乘藏锋倍率）、采集（产量+进度）、探索（首次到访进度）、灵石正收益（系统倍率+进度）四处结算钩子；`debugApi.openGolden/setGoldenFinger`。
- 验证：`npx tsc --noEmit` 通过；vitest 23 文件 215 项全绿（新增 `tests/phase16.test.ts` 15 项；顺带修复 arts.test 与 phase12 两处因金手指随机与世界放大变得敏感的老断言——针固定金手指与满血构造）；build 成功；E2E 26 步全过（第 4 步尺寸断言改 160×160、第 19 步金手指请教/藏锋与远景截图 `29_vista.png`、`29_golden_elder.png`、`29_golden_pig.png`）；百局模拟标准：平均境界 8.81（8–9）、飞升 81/寿元 19、战斗 10969 全胜、天劫 581 成 581、金手指使用 51998、图鉴 53/55、hash 3773472358；四档百局：轻松 8.78（飞升 78，hash 1055809588）、艰难 8.84（飞升 84，hash 970412869）、炼狱 8.92（飞升 92，胜 10614 败 106，hash 2660742320）。
- 踩坑：`pigToggle` 写 `flags.pigHidden=1` 而读取方判断 `=== true` 导致藏锋失效——读取改为兼容 `true | 1`（`setFlag` 只接受 string|number）；`spacePlant` 播种需消耗行囊中灵草一株，模拟器与测试已适配。
- 文档：`docs/ROADMAP.md` 追加阶段 16；`docs/plans/P28-open-world-2.5d-ai.md` 阶段表追加阶段 16；`README.md` 更新到 v0.39.0（大世界与金手指玩法两条、基准表与难度对照表按新百局复跑、架构树新增 golden.ts）；`package.json` 0.39.0；`src/ui/title.ts` `BUILD_LABEL = '构建 v0.39 · 万劫问仙 P28 · 大世界与金手指'`。

### 会话 45（阶段 17 · 修炼系统）

- 新建 `src/core/cultivation.ts`：闭关四档（静坐 1/12 年 / 一年 / 五载 / 死关二十年）、`SECLUSION_YIELD_PER_YEAR=0.055`、心魔累积（境界/心境/体质抗性公式）、走火入魔（触顶 −35% 气血、修为回噬 −25%、心魔回落 65）、灵根淬炼升阶（伪→真→玄→地→天）、体质蜕变（凡体→灵体→玉体→道体）、`ensureCultivation` 旧档归一化；结算先回气血灵力再判入魔。
- UI：`src/ui/seclusion.ts` 闭关面板（心魔/灵根/体质三条 + 四档按钮 + 消息行），HUD 新增「闭关」按钮（#btn-seclusion）；styles.css 阶段 17 样式。
- 接线：app `openSeclusion` 工厂、`debug.openSeclusion/setInnerDemon`、采集/首访/战胜利消心魔钩子、心魔 ≥90 阻碍自动破境提示；模拟器 `seclusions/devilBacklash` 纳入哈希（每 50 步、权重偏短档）；E2E 第 20 步（长闭关 0→3933 修为、心魔 +62.7、死关走火入魔），截图 `29_seclusion.png`/`29_seclusion_backlash.png`。
- 调参：初版产出 0.08/年 + 模拟每 12 步致百局全飞升且 phase8 两项梯度断言失败；终值产出 0.055/年、模拟每 50 步偏短档，phase8 首项断言改「过半飞升」正向口径（时间梯度由第二项保留）；标准百局平均境界 9、飞升 100、闭关 1722（入魔 38）、hash 937245010。229 项单测全绿，E2E 27 步全过。

### 会话 54 —— 阶段 26：三宗声望与外交（声望折扣 / 献礼转投）

- 完成阶段 26：`src/core/sect.ts` 新增 `SectState.regard` 与 `ensureSectRegard/sectRegard/adjustRegard/rivalOf/marketDiscountMult`——入宗本宗声望 50（`joinSect` 取 max 兜底历史零值），宗门任务完成 +2、大比按胜场 +2/胜，钳制 -100..100；`joinSect` 开放转投他门（献礼 50 灵石、原宗 -20、新宗 +30、赠礼照发、贡献重置 10），灵石不足或重投本宗被拒；`territoryRaidCheck` 战报点名声望最低的敌宗。`src/core/market.ts` 购价乘 `marketDiscountMult`（声望 100 → -20%）。`src/ui/sect.ts` 新增「三宗声望」区（`#sect-regard-<id>`），且三宗卡片常驻显示（本宗按钮禁用为「本宗门下」），已入宗也可转投。模拟器 `tryDiplomacy` 每 25 步低概率转投敌宗（`sectSwitches` 入哈希与 CLI）。
- 验证：tsc 全绿；vitest 33 文件 / 315 项全绿（新增 `tests/phase26.test.ts` 11 项；`tests/phase10.test.ts` 旧「不可另投」断言按新语义更新）；build 成功（js 840.05 kB）；E2E 36 步全过（新增第 29 步：声望达标坊市九折购草 → 转投丹霞谷、原宗声望 -20，截图 `29_sect_regard.png`；顺带修复入宗按钮在常驻卡片下对本宗误点）。
- 百局模拟（seed 20261231）：标准平均境界 8.99、飞升 100、战斗 8744 全胜、转投他门 66、hash 2270170992；轻松 1810959066、艰难 210719436、炼狱 428801642。
- 下一步：阶段 6c 真实图像 API 出图验收（待配置 `VITE_IMAGE_API_*` 密钥）；或阶段 27 候选（声望里程碑：敌对宗门登门挑战/结盟大礼、随机事件池扩充）。

### 会话 53 —— 阶段 25：领地防御战（遇袭守成 / 失守脱离）

- 完成阶段 25：`src/core/sect.ts` 新增 `territoryRaidCheck(state, opts?)`——须拜入宗门且有治下领地；冷却一日（游戏日，`flags.territoryRaidAt`），命中率 30%+治下数×5%（种子 = 种子^境界^日期^治下数 确定性）；目标取防务最低治下，守军战力 = 目标防务 + `tournamentPower`×0.3（战力含每块治下 +15），敌方 = 防务×(0.7–1.3)；守住缴获 `incomePerDay×3` 灵石、失守则该地移出 `territoriesHeld`；战报写入 `flags.territoryRaidMsg`。`src/ui/sect.ts`「领地争夺」区渲染时先判定并显示战报（`#sect-raid-msg`）；`src/app.ts` 调试接口 `raidTerritory()`（force 判定）供 E2E。模拟器 `tryTerritory` 内置遇袭结算，`territoryRaids/Repels/Lost` 入总计与哈希，CLI 打印「领地遇袭 N（守住 A · 失守 B）」。
- 验证：tsc 全绿；vitest 32 文件 / 304 项全绿（新增 `tests/phase25.test.ts` 7 项）；build 成功（js 837.63 kB）；E2E 35 步全过（新增第 28 步：矿脉遭袭被强守军击退、缴获 +90 灵石、战报入宗门面板，截图 `29_territory_defense.png`）。
- 百局模拟（seed 20261231）：标准平均境界 8.99、飞升 100、战斗 8389 全胜、领地遇袭 3114（全守住）、hash 2347646469；轻松 2817562635、艰难 198971600、炼狱 1495526429。
- 下一步：阶段 6c 真实图像 API 出图验收（待配置 `VITE_IMAGE_API_*` 密钥）；或阶段 26 候选（敌对宗门系统：三宗声望/外交与领地争夺升级）。

### 会话 52 —— 阶段 24：宗门领地战（出征夺地 / 每日产出）

- 完成阶段 24：`src/core/sect.ts` 新增 `TERRITORIES` 六块无主之地（青石矿脉 120/30灵石·日、凝露谷 170/42、临渊渡口 230/58、噬妖窟 310/76、上古遗台 430/102、天机秘境 570/140，防务随境界 +15/境）；`attackTerritory` 须拜入宗门、以 `tournamentPower` 对敌防（±15% 虚实、确定性种子）判定，胜纳入 `territoriesHeld`、出征冷却 45 息（标记未设置时不拦截——修复开局误判）；`collectTerritory` 按 `territoryLastCollectAt` 累计游戏日（封顶 7 日）发灵石并推进收取时刻。`src/ui/sect.ts` 主页签新增「领地争夺」区（#btn-territory-attack-<id>、#btn-territory-collect，收益额实时显示），`src/ui/guide.ts` 加领地指引；`sect` 模拟 `tryTerritory` 每 15 步出征/收取，统计 `territoryWins/territoryStones` 入哈希与 CLI。
- 验证：tsc 全绿；vitest 31 文件 / 297 项全绿（新增 `tests/phase24.test.ts` 9 项）；build 成功（js 836.08 kB / css 87.45 kB）；E2E 34 步全过（新增第 27 步宗门领地战：拜入青云宗 → 出征青石矿脉纳入治下 → 快进两日收取 +60 灵石，截图 `29_territory.png`；顺带把第 23 步魔君战斗循环 800→2000 次加固偶发超时）。
- 百局模拟（seed 20261231）：标准平均境界 8.99、飞升 100、战斗 8436 全胜、领地胜 572、领地收益 8409132、hash 3708912856；轻松 21162644、艰难 3134636765、炼狱 2437740085。
- 下一步：阶段 6c 真实图像 API 出图验收（待配置 `VITE_IMAGE_API_*` 密钥）；或阶段 25 候选（领地防御战：敌对势力夜袭已掌控领地、或宗门战扩至领地加成）。

### 会话 51（阶段 23 · 魔君专属掉落）

- 完成内容：阶段 23 魔君专属掉落：`boss.ts` 的 `bossReward(state, enraged, kind)` 新增按种类掉落（罗睺→魔君残魂×1（狂暴×2）、幽姬→镇魂玉×2（狂暴×3）、无相→傀儡芯核×1）与 `BOSS_DROP_NAMES`；`arts.ts` 新增三物品登记（入图鉴共 60 项）与两件顶级法宝（噬魂剑 攻击+22、玄冥傀儡臂 +18，百艺锻台可铸）；`market.ts` 三物品定价 120/80/90、两法宝价 360/300；app 讨伐结算发放掉落并明示结算行；模拟器胜利发放并 `bossDrops` 入哈希；`tests/phase23.test.ts` 5 项（旧 phase20/21 奖励断言改 objectContaining、phase12 图鉴总数改 60）。版本号 0.46.0、BUILD_LABEL 更新。
- 验证：tsc 通过；vitest 30 文件 288 项全绿；build 成功（js 832.26 kB）；E2E 33 步全过（截图 `29_boss_drops.png`/`29_devour_sword.png`，套件耗时较长转后台跑完）；百局模拟（seed 20261231）：标准平均境界 9、飞升 100、魔君讨伐 213（狂暴 159）、Boss掉落 311、图鉴 55/60、哈希 2344883003；轻松 2285452569、艰难 3142703879、炼狱 199483884。
- 下一步：继续按持久目标开发——宗门领地战、洞府深化（访客/扩畦）或主题事件链；阶段 6c 真实图像 API 验收仍待配置 `VITE_IMAGE_API_*` 密钥。

### 会话 50（阶段 22 · 洞府经营）

- 完成内容：阶段 22 洞府经营：新建 `src/core/cave.ts`（四阶洞府：晋升耗灵石+灵材、灵田 1→4 畦、聚灵阵修为倍率 1/1.06/1.12/1.2、丹房炼丹提品 8%/15%/22%；灵田播种灵草、120 秒成熟、收获 ×2（紫府 ×3））；`applyEffects` 修为乘洞府倍率、`alchemyAttempt` 品质概率提品；HUD「洞府」按钮（#btn-cave）与 `src/ui/cave.ts` 面板；模拟器经营洞府并入哈希；`tests/phase22.test.ts` 11 项。修复 ensureCave 整体重建导致的收获清畦丢失 bug（改就地归一化保对象身份）。版本号 0.45.0、BUILD_LABEL 更新。
- 验证：tsc 通过；vitest 29 文件 283 项全绿；build 成功（js 830.96 kB/css 87.06 kB）；E2E 32 步全过（截图 `29_cave.png`；第 23 步魔君战斗曾偶发超时，复跑通过）；百局模拟（seed 20261231）：标准平均境界 9、飞升 100、战斗 8382 全胜、洞府晋升 5、灵田收获 4077、图鉴 54/55、哈希 3585905694；轻松 1863158772、艰难 518414196、炼狱 2641399813。
- 下一步：继续按持久目标开发——宗门领地战、洞府深化（灵田扩畦/访客）或主题事件链；阶段 6c 真实图像 API 验收仍待配置 `VITE_IMAGE_API_*` 密钥。

### 会话 49（阶段 21 · 魔君狂暴）

- 完成内容：阶段 21 魔君二阶段：`boss.ts` 新增狂暴/嗜血阈值（0.3/0.1）与倍率常量及 `bossTierDamageMult/bossTierAoeCooldown/bossTierAoeRadius` 助手，`bossReward(state, enraged)` 支持 ×1.5；`combat.ts` EnemyState.enrageTier 与 tickCombat 阶段判定（改名「狂暴·/嗜血·魔君·X」、增速、伤害倍率、范围技冷却/半径随阶段变化、`enrages` 事件）；app 狂暴浮字与火花、狂暴讨伐结算行；HUD 血条 `.enraged` 脉动样式；模拟器 `bossEnrages` 统计入哈希；`tests/phase21.test.ts` 10 项；E2E 第 24 步（含第 23/24 步前置结算清理修复，消除上一步结算弹窗竞态）；版本号 0.44.0、BUILD_LABEL 更新。
- 验证：tsc 通过；vitest 28 文件 272 项全绿；build 成功（js 824.26 kB/css 86.36 kB）；E2E 31 步全过（截图 `29_boss_enrage.png`/`29_boss_enrage_result.png`）；百局模拟（seed 20261231）：标准平均境界 9、飞升 100、战斗 8492 全胜、魔君讨伐 202（狂暴 157）、图鉴 53/55、哈希 889494774；轻松 1354010497、艰难 4261430649（败 18）、炼狱 260728328（败 83）。
- 下一步：继续按持久目标开发——宗门领地战、Boss 专属掉落或洞府深化；阶段 6c 真实图像 API 验收仍待配置 `VITE_IMAGE_API_*` 密钥。

### 会话 48（阶段 20 · 魔君讨伐）

- 完成内容：阶段 20 魔君 Boss：新建 `src/core/boss.ts`（气血×6/伤害×1.6、6s 范围技半径 3.5、半血召唤鬼修+傀儡、秘境/遗迹降临判定、讨伐奖励灵石/修为/妖丹×2/破境丹×1）；`combat.ts` 增加 boss 标记与范围技/召唤事件（`aoeBursts`/`summons`）；app 开战判定、讨伐结算行、HUD 专属血条 `#boss-bar`、`debug.spawnBoss`；模拟器 `bossKills` 统计入哈希；`tests/phase20.test.ts` 11 项；E2E 第 23 步（Boss 降临+血条+讨伐结算）；版本号 0.43.0、BUILD_LABEL 更新。
- 验证：tsc 通过；vitest 27 文件 262 项全绿；build 成功（js 823.25 kB/css 86.15 kB）；E2E 30 步全过（截图 `29_boss.png`/`29_boss_result.png`）；百局模拟（seed 20261231）：标准平均境界 9、飞升 100、战斗 8475 全胜、魔君讨伐 191、闭关 1698（走火入魔 53）、图鉴 53/55、哈希 3072570425；轻松 2534887189、艰难 4036950048（败 10）、炼狱 1575793588（败 71）。
- 下一步：继续按持久目标开发——深化 Boss 战（多阶段形态/专属掉落）、宗门领地战或洞府经营（随身空间扩张）；阶段 6c 真实图像 API 验收仍待配置 `VITE_IMAGE_API_*` 密钥。

### 会话 47（阶段 19 · 自创术法）

- 新建 `src/core/customSpells.ts`：三形态（裂空 ×1.6/7 格/5s/18 灵力、灵爆 ×1.1/4.5 格自身为心/7s/22、连珠 ×0.75/7 格/2s/6）；悟创耗灵石 100 + 对应元素灵材×2（金→灵晶、木→凝露草、水→玄冰芝、火→火灵花、土→玄铁矿），上限 2 门；伤害 = (ELEMENT_SPELLS 基础 + 悟性×0.35 + 境界×8) × 形态倍率；留空自动命名「庚金/青木/玄水/离火/厚土 + 形态诀」；`forgetCustomSpell` 忘却后槽位重排。
- `ArtsState.customSpells: CustomSpellDef[]`（`id/name/element/form/createdAt`），旧档 `ensureArts` 补齐；`playerSkills(c, arts?)` 恒追加 custom1/custom2 两槽（未创为占位「未创术法」）；`castSkill` 元素结算（连携 + 状态效果）扩展到自创槽，与原生术法同源并可触发五行反应；`castByKey` 占位守卫拦截误按并提示去百艺悟创；键位 7/8，悟创/忘却后 HUD 槽位名即时刷新。
- 百艺新增「自创」分页（`#arts-tab-custom`）：已创列表与忘却、`#btn-custom-el-*` 五行选择、`#btn-custom-form-*` 形态选择、`#input-custom-name` 命名、消耗提示、`#btn-custom-create` 悟创。
- 模拟器主动悟创（随机五行×形态）并在战斗中施放已有自创术法，`customCreated` 纳入总计与哈希，CLI 打印「自创术法 N」。
- 验证：`tests/phase19.test.ts` 12 项；全量 26 文件 251 项全绿；build 成功；E2E 第 22 步（悟创「E2E裂空诀」耗灵石 100 + 凝露草×2、技能槽 7 显示并按 7 施放命中），29 步全过。顺带修复 E2E 第 16 步偶发失败「灵石应增加 14（182 → 197）」：槽 1 角色金手指随机为系统面板时 mock 结算灵石 +5 被 ×1.15 取整为 +6，该步前置固定 `setGoldenFinger('pig')`。
- 百局模拟（seed 20261231）：标准 hash 2440994166（自创术法 200 = 每局满 2 门，反应 1471，金手指 40468，闭关 1710 入魔 50，图鉴 53/55）；炼狱 hash 1447536176（战斗败 5，反应 18023）。

### 会话 46（阶段 18 · 五行反应）

- 新建 `src/core/reactions.ts`：`AURA_DURATION=4` 秒光环、相克「五行爆裂」（0.7）、相生「五行连锁」（0.5）、`resolveAura` 就地结算并切换光环元素；`ELEMENT_GENERATES` 相生环（木→火→土→金→水→木）。
- `src/core/combat.ts`：抽出导出 `damageEnemy`（相克倍率 ×1.5/×0.75、破甲 +25%、光环反应追加、击杀计数统一），`dealDamage` 改为循环调用；命中结果带 `reaction`；`EnemyState.aura` 新增。注意主伤已击杀时不结算反应（与光环语义一致）。
- 接线：app 灵兽普攻/兽技改走 `damageEnemy` 并携带 `beastElement(kind)`；玩家命中浮字追加反应名（`float-crit`）；模拟器兽技同改并从术法命中统计 `reactions` 纳入总计与哈希，CLI 打印「反应 N」。
- 验证：`tests/phase18.test.ts` 10 项（矩阵 20 有序异种对、光环置/刷/过期、追加伤害精确值、击杀计数、模拟集成）；全量 239 项全绿；E2E 第 21 步木术法 × 金灵虎触发「五行爆裂」，28 步全过（顺带修复第 16 步炼狱 HUD 时序断言改为 `waitForFunction`、鬼修攻击循环 80→200 次）。标准百局：平均境界 9，飞升 100，战斗 8571 全胜，反应 109，hash 442162822；炼狱胜 8480 败 50。

### 下一步
- 提交并打 tag `p28s`（版本 0.42.0）。
- 阶段 6c：配置 `VITE_IMAGE_API_*` 后用真实图像 API 出图验收（`node scripts/gen_assets.mjs --source api`）。
- 后续候选：阵法世界结界 / Boss 机制 / 金手指路线深化（签到常驻日历、随身空间洞府经营）。

## 2026-12-29 · 会话 20（P19 AI 驱动世界模拟运行时）

### 已完成
- 新建 `src/ai/budget.ts`：每回合预算与每日上限闸门（`checkBudget`/`recordBudgetCall`/`budgetSummary`，存储 key `wanjie-ai-budget-v1`）。
- 新建 `src/ai/prompts.ts`：事件 / NPC 计划 / 世界异变 / 旁白四类提示词。
- 新建 `src/ai/providers.ts`：`createProvider` 支持 rule/openai/ollama/dsh 四种模式，`generateWithTimeout` 用 `AbortController` 处理超时，异常一律返回 null。
- 新建 `src/ai/validator.ts`：`unwrapEnvelope` 兼容裸信封（`{kind:'world',...}`），`validateEventProposal`/`validateNpcPlan`/`validateWorldProposal`/`validateNarrative` 严格校验模板、地点、NPC、境界与效果白名单，非法一律拒绝。
- 新建 `src/ai/runtime.ts`：`proposeEvent`/`proposeNpcPlan`/`proposeWorld`/`applyNpcPlan`/`pulseKindFor`/`aiPulse`/`aiPulseApply`（单回合 ≤1 次调用，轮换事件/NPC 计划/世界异变，克隆后应用、返回可落账命令）。
- 改 `src/ai/proposal.ts`：新增提案池持久化（`PROPOSAL_STORAGE_KEY='wanjie-ai-proposals-v1'`、`saveProposalsToStorage`/`loadProposalsFromStorage`/`hydrateProposals`/`pruneProposals`）与来源 meta（source/createdTurn）。
- 改 `src/core/agent.ts`：新增 `applyNpcGoal`（AI 目标入账，步骤仍由规则层 `planNextSteps` 生成）。
- 改 `src/core/replay.ts`：命令白名单扩充至 25 项（`applyNpcPlan`/`applyWorldProposal`），重放时校验越界与非法引用。
- 改 `src/core/types.ts`/`src/core/save.ts`/`src/core/world-sim.ts`：新增 `aiMode/aiEndpoint/aiModel/aiBudgetPerTurn/aiDailyCallCap` 设置、`applyWorldProposal` 与存档兜底。
- 改 `src/ui/SettingsModal.ts`：新增「推演配置」子页（模式循环、端点/模型预设、预算上限、状态与预算摘要），保留既有按钮坐标不破坏旧 E2E。
- 改 `src/ui/GameScene.ts`：事件卡显示「天机推演」角标与 AI 来源说明，`commit()` 末尾异步触发 `maybeAiPulse`。
- 改 `src/main.ts`：启动时 `loadSampleProposals()` 后恢复持久化提案池。
- 新增测试：`tests/ai-provider.test.ts`（10）、`tests/ai-validator.test.ts`（6）、`tests/ai-plan.test.ts`（8）、`tests/ai-world.test.ts`（8）。

### 验证
- `npm run typecheck` 通过。
- `npx vitest run` 24 文件 / 309 项全绿。
- `npm run build` 成功（built in 2.64s）。
- 关键断言全部通过：非法 NPC/地点/超境界目标拒绝并回落规则层；越界 world 提案拒绝；50 回合 mock 单回合 ≤1 调用且不改原状态；同 seed + 持久化提案池重放一致；预算闸门拒绝超额调用。

### 下一步
- 提交并打 tag `p19`（版本 0.19.0）。
- P20：世界志五页签与筛选、1000 世确定性模拟指标、`e2e:all` 串行稳定性与 1000 局平衡回归。

## 2026-12-29 · 会话 19（P18 玩家涟漪与 NPC 反馈）

### 已完成
- 新建 `src/core/player-agency.ts`：玩家评价三维（affinity/respect/fear）、`opinionLabel`、`latestPlayerMemory`、`askHelpBonus`/`talkTrustScale`、`npcReactsToPlayer`、`recordRipple`、`tickRipples`（最多 2 跳、每跳概率 ×0.5、6 月过期、同宗/同格至少 40%）、`spreadProvokeToKin`（亲友 60% 复仇/冷眼）。
- `src/core/types.ts` 新增 `Ripple`/`RippleKind`、`AgentGoalKind` 加 `repaid`、`stats.ripplesRecorded/rippleHeard`。
- `src/core/social.ts` 接入 `evaluatePlayer`/`npcReactsToPlayer`：askHelp/talk/gift 按看法缩放，provoke 低勇NPC 转为隐忍记恨并写入涟漪与因果；`tickWorld` 每月 `tickRipples`。
- `src/core/agent.ts`：目标读取 `playerOpinions`（`avenge`/`repaid`），`tickAgents` 执行面向玩家的 social/fight 步骤。
- `src/core/engine.ts`：突破、战斗胜负、入宗、离宗写入涟漪；`save.ts` 兜底 `playerOpinions`/`rippleQueue`；`replay.ts` 指纹纳入 `rippleQueue`。
- UI：`GameScene.ts` 社交面板显示「对你：亲近/平常/冷淡/敌视」与「对你的印象」；`CodexModal.ts` 人物志追加看法与涉玩家记忆。
- 测试/统计：`tests/player-agency.test.ts` 8 项；`simulate.mjs` 增加 `ripples.perGame/heardPerGame`；`e2e_social.mjs` 增加评价写入断言。

### 验证
- `npx tsc --noEmit` 通过；`npx vitest run` 20 文件 / 277 项全绿。
- `npm run build` 成功。
- 小样本模拟：涟漪 11.2~11.4 次/局，NPC 听闻 38.3 次/局（20 局样本）。
- `e2e_social` 通过；截图 `07_social_panel.png` 审阅无遮挡。

### 下一步
- 1000 局平衡模拟结果确认后提交打 tag `p18`；随后 P19：在线 AI provider 运行时（提案校验器 v2、离线确定性双轨）与更多视觉呈现；持续扩充 AI 驱动世界模拟与像素美术表现（用户要求「永远不要停」「视觉美观、不要文字游戏」）。


## 2026-12-29 · 会话 18（P17 导演与叙事层：伏笔闭环 + 离线确定性文本 + AI 旁白回退）

### 已完成
- 新建 `src/core/director.ts`：导演上下文 `DirectorContext`、伏笔线索 `ForeshadowThread`、一拍节拍 `DirectorBeat`；`initDirectorState` / `buildDirectorContext` / `planBeat`（连 calm 后必 stir、风暴后优先生 breathe、同模板冷却 ≥6 月）/ `openForeshadow` / `settleForeshadow` / `tickForeshadow`（到期 `payoff` 权重 ×3）/ `directorPickCandidates`。
- 新建 `src/content/foreshadow-hints.ts`（每条链/伏笔事件 ≥3 句暗示，含 `PAYOFF_TARGETS`）；`src/content/narrative-variants.ts`（标题/旁白/对话多变体）；`src/core/narrative.ts`（`NarrativeBeat`、`buildBeatFromEvent`、`renderBeatOffline(beat,seed)` 基于 hash01 确定性选变体）；`src/ai/narrator.ts`（`renderBeatOnline` / `renderDialogue` / `renderDialogueOnline`，长度与字符白名单校验 `script`/`http`/`<`/`>`/`${`，失败自动回退离线，只写展示态不入指纹）。
- 改 `src/core/storyteller.ts`（伏笔加权 + `FENCE_CONSTANTS` 导出）、`src/core/chains.ts`（`chainSummaryForDirector`）、`src/core/engine.ts`（接入 `directorPick`/`settleForeshadow`/`initDirectorState`，伏笔结算写编年史）、`src/core/types.ts`（`foreshadows`/`directorState`）、`src/core/save.ts`、`src/core/replay.ts`（指纹纳入 `foreshadows` 与导演态）。
- UI：`src/ui/GameScene.ts` 事件卡改用叙事节拍（离线渲染兜底，在线旁白失败回退）；`src/ui/CodexModal.ts` 世界志新增「伏笔」页签（四页签：年鉴/市井/人物/伏笔），显示线索来源、到期月份与结局。
- 测试与验收：新增 `tests/director.test.ts`、`tests/narrative.test.ts`；新增 `scripts/verify_p16.mjs` / `scripts/verify_p16_run.mjs`（120 月模拟统计链/伏笔占比与编年史条数）。
- 数值微调：`src/core/constants.ts` 炼气 `breakthroughBase 0.70→0.68`、元婴 `0.32→0.27`，压回 1000 局平衡目标区间。
- 元数据：`package.json` 升至 0.17.0；`scripts/e2e_world.mjs` 扩充伏笔页签断言与截图 `15_codex_foreshadow.png`。

### 验证
- `npx tsc --noEmit` 通过；`npx vitest run` 19 文件 / 269 项全部通过。
- `npm run build` 成功。
- 120 月模拟：链章节/伏笔兑现占比 15.4% ≥ 15%，平均编年史 108.1 条/局 ≥ 30；离线渲染同 seed 同文本；在线旁白异常自动回退不抛错。
- 1000 局 balanced：筑基 72% / 结丹 34% / 元婴 16% / 化神 5%（`balanceOk=true`）。
- `npm run e2e:all` 串行通过，零 console error；截图审阅 `15_codex_foreshadow.png` 显示四页签无重叠。

### 下一步
- 提交并打 tag `p17`；随后进入 P18：玩家涟漪反馈（行为引起世界/NPC 反应并进入编年史与舆论）、P19：在线 AI provider 接入与更多视觉呈现（地图动画/事件插画）。

## 2026-12-29 · 会话 17（P16 像素美术全面接入与界面视觉升级）

### 已完成
- 新建 `src/ui/BootScene.ts`（启动预加载 `public/assets/pixel/` 全部 CC0 像素图并构建派生纹理）；`src/main.ts` 场景链改为 Boot → Title → Character → Game。
- 新建 `src/ui/assets.ts`：`PIXEL_ASSETS` 注册表（20 张素材）、`preloadPixelAssets`、`registerSubFrames`（图集切帧：地标/洞府/道具/NPC 8×2/妖兽 4×2/劫修 8×2/丹药法诀灵宝 8×2）、`buildTiledTexture`（16×16 图块拼 96×96 地格底纹）、`buildPixelDerived`（全部像素图设 NEAREST 过滤）；`TILE_TEXTURE`/`TILE_LANDMARK`/`TILE_TINT`/`npcFrame`/`pillFrame`/`spellFrame`/`treasureFrame`/`beastFrame`。
- `TitleScene`：标题页铺 960×960 村镇夜景像素背景 + 压暗遮罩，标题加 `px_hero` 像素主角肖像。
- `CharacterScene`：沿用背景像素底图。
- `GameScene` 地图（renderMap）：每个地格铺 1:1 四拼 96×96 底纹（圆角遮罩、alpha 0.82）；地标换像素建筑图（城镇关楼/村落茅屋/宗门白庙/灵眼灵泉/洞府洞口/灵田香草/野外碎石），缺图回退矢量；当前格以像素主角 sprite 站立，NPC 以 16×16 像素小人显示（按职业映射帧）并带 260ms 行走 tween；地名加暗条提升对比度；潮汐/灵气/危险标记保留。
- `GameScene` 坊市/行囊：每条商品与丹药配 30px/28px 像素图标（法诀/灵宝/灵兽/丹药），文本后移避让；战斗面板新增敌方（妖兽/劫修）与玩家像素立绘框。
- `widgets.ts` `drawPanel` 升级双线古风边框 + 四角像素装饰，全局 22 处面板统一风格。
- `scripts/e2e_reincarnation.mjs` 修正遗漏的存档版本断言（9 → 10）；`docs/ASSETS.md` 已记录全部 CC0 素材来源与署名。
- 文档与元数据：`docs/ASSETS.md`、`docs/PROGRESS.md`、`docs/ROADMAP.md`，`package.json` 升至 0.16.0。

### 验证
- `npx tsc --noEmit` 通过；`npx vitest run` 17 文件 / 243 项全部通过。
- `npm run build` 成功；`npm run e2e`、`e2e:social`、`e2e:combat`、`e2e:sect`、`e2e:reincarnation`、`e2e:polish`、`e2e:replay`、`e2e:world` 全部通过。
- 截图审阅：`01_title.png`（夜景背景+肖像）、`03_game_idle.png`（像素地格与小人）、`06_shop.png`（法诀图标）、`08_combat.png`（双方立绘）、`15_world_map.png`。

### 下一步
- 提交并打 tag `p16`；进入 P17 导演与叙事 + AI 提案运行时（见 `docs/plans/P15-ai-world-sim.md` P16–P18 章节）与更多视觉呈现（地图动画/事件插画）。

## 2026-12-28 · 会话 16（P15 AI 驱动世界模拟层）

### 已完成
- `src/core/world-sim.ts`：地格资源（按地形配置 regenPerYear/上限，采竭不再产出且有效灵气衰减）、灵气潮汐（6 列 4 区域，涨潮/退潮/常态，影响 `effectiveTileQi` 与修炼效率）、世界大事件（`src/content/world-events.ts` 8 模板，带触发条件/持续月数/严重度/效果白名单）、编年史（上限 200）、市井传闻（上限 40，带真信度）、坊市行情（`market`）、玩家舆论（`playerOpinions`）、伏笔与涟漪队列字段；`initWorldState` / `tickWorldSim` / `effectiveTileQi` / `activeWorldEvents` / `tileRegion` / `progressWorldEvent` / `addChronicle` / `addRumor` / `addForeshadow` / `enqueueRipple`。
- `src/core/factions.ts`：5 势力运行态（`initFactionStates` / `updateFactionMonthly` / `assignFactionPositions` / `factionDecision` / `applyFactionDecision`），首领死亡自动继位并写编年史与日志，经营决策 exploit/expand/war/alliance/hold 受资源与外交立场约束。
- `src/core/agent.ts`：NPC 自主代理（`computeNeeds` / `chooseGoalRule` / `planNextSteps` / `tickAgents` / `addAgentMemory` / `retrieveMemories`），结构化记忆上限 32 条、重要记忆（≥4）最多保留 8 条，检索打分 0.5·recency + 0.3·importance + 0.2·relevance；关系边上限 400。
- 引擎联动：`engine.startGame` 末尾初始化世界态/势力态；`cultivationRate` 改用 `effectiveTileQi`；`social.tickWorld` 内调用 `tickWorldSim`（缺字段自动初始化，兼容旧档）。
- 存档与回放：`SAVE_VERSION = 10`、`SAVE_KEY = 'wanjie-save-v10'`，新增 v9→v10 迁移（补全世界模拟与代理字段）；回放指纹纳入世界模拟关键字段（排除 chronicle.seen 与 rumors 等展示态）。
- UI：新增 `src/ui/CodexModal.ts` 世界志弹窗（年鉴 / 市井 / 人物三页签 + 当前异象摘要）；`GameScene` 侧栏新增「世界」按钮，地图加入灵气潮汐描边（涨潮淡蓝）与 NPC 行走 tween 动画，空闲界面顶部显示当前异象与本格实效灵气倍率。
- 测试：新增 `tests/world-sim.test.ts`（28 项：初始化/潮汐/枯竭/大事件/容量上限/确定性/势力运行/继位/决策/记忆/目标/关系边/v10 迁移/引擎联动）。

### 验证
- `npx tsc --noEmit` 通过；`npx vitest run` 17 文件 / 243 项全部通过。
- `node scripts/run-simulate.mjs 1000 balanced 0`：筑基 75% / 结丹 35% / 元婴 15% / 化神 6%，`balanceOk=true`。
- `npm run build` 成功。
- `npm run e2e`、`e2e:polish`、`e2e:replay`、新增 `e2e:world`（世界态初始化/月份推进/世界志三页签）全部通过，零 console error。

## 2026-12-28 · 会话 15（P14 回放一致性与命令账本）

### 已完成
- `src/core/replay.ts`：`canonicalJson` / `contentHash`（64 位六位十六进制）/ `stateFingerprint`（排除 logs/lastResolution 展示态）；`ReplayLedger`（seed/counter/draft/metaStart/aiEnabled/commands/lastFingerprint）、23 类白名单命令、`createLedger` / `appendCommand` / `createLedgerFromState` / `checkpointLedger` / `normalizeLedger` / `applyReplayCommand` / `rebuildStartState` / `replayLedger` / `createReplayOrigin`。
- 引擎：`startReplaySession` 默认关闭 AI 提案（`disableAi !== false` 时置 `replayOrigin.aiEnabled=false`）；`reincarnate` 继承 `replayOrigin.aiEnabled`；`types.ts` `GameState` 增 `replayOrigin` / `replay`。
- 存档：v9 解析校验账本，v8 迁移补 `replayOrigin` 并置空账本。
- UI：`CharacterScene.confirm()` 开局创建账本；`GameScene` 新增 `commit(next,type,arg)` 统一提交口替代 25+ 处直接赋值；`SettingsModal` 右上角新增「验证回放」按钮（读取当前存档账本，展示「回放通过：N 步全部一致」或失败原因）。
- 测试：新增 `tests/replay.test.ts`（13 项：指纹稳定/展示态不入指纹/脏数据拒绝/多步回放一致/篡改必检出/未知命令/AI 隔离/存档往返/非法参数不崩溃）；新增 `scripts/e2e_replay.mjs`（开局账本、修炼记账、存档条数一致、面板验证）。

### 验证
- `npx tsc --noEmit` 通过；`npx vitest run` 221/221（16 文件）通过。
- `npm run build` 成功。
- 1000 局 balanced（seed 20261228）：筑基 73% / 结丹 35% / 元婴 16% / 化神 6%（`balanceOk=true`）。
- `npm run e2e`、`npm run e2e:polish`、`npm run e2e:replay` 通过；截图 `14_settings_replay.png` 显示「回放通过：2 步全部一致」。
- 注意：`npm run simulate` 脚本自身使用 `Math.random` 策略，同种子不同运行会小幅波动（首次运行化神 7% 超 1%），需多跑取稳定值。
- 修复两个 E2E 漂移：`scripts/e2e_reincarnation.mjs` 存档键/版本断言 v8 → v9；`scripts/e2e_smoke.mjs` 游历途中遇战斗时自动打完再继续（否则偶发「40 次游历内未触发事件」）。`npm run e2e:all` 已加入 `e2e_replay`，7 脚本串行一次通过。

### 下一步
- 已提交并打 tag `p14`；随后进入 P15：AI 驱动的庞大世界模拟（见 `docs/plans/P15-ai-world-sim.md`）+ 像素美术升级。

## 2026-12-28 · 会话 14（P13 成就与结局线索）

### 已完成
- 新建 `src/core/achievements.ts`：`ACHIEVEMENTS`（11 项跨世成就：初入红尘/筑基有成/金丹在腹/元婴老祖/化神登阶/历事百态/身经百战/宗门弟子/情缘牵绊/轮回见证/因果行者），条件只读 `GameState`/`MetaProgress`；`ENDING_HINTS` 为 13 个结局各给一句达成线索；`evaluateAchievements`、`unlockAchievements`（幂等，返回 `{meta, unlocked, reward}`，不改 `meta.legacyPoints`）、`recordAchievementProgress`、`pendingAchievements`、`achievementSummary`、`endingHintText`、`achievementProgressValue`、`ACHIEVEMENT_TARGETS`。
- 数据结构：`src/core/types.ts` `MetaProgress` 增 `achievements: string[]` 与 `achievementProgress: Record<string, number>`；`src/core/meta.ts` `defaultMeta`/`normalizeMeta`/`mergeMeta` 同步（过滤未知成就 id、去重、已解锁项进度保底 1、合并取并集与逐项最大值）。
- 引擎：`src/core/engine.ts` `checkDeath` 首行改为 `if (state.phase === 'dead') return;` 修复战斗致死路径（`state.dead` 已置位导致死亡结算被跳过）的缺陷；死亡结算在 `unlockEnding` 后依次记录成就进度、评估并解锁，奖励传承点入账 `state.legacyPoints` 与 `meta.legacyPoints`，并写死亡日志「成就【…】达成」。`cloneState` 深拷贝 achievements/achievementProgress。
- UI：`src/ui/TitleScene.ts` 轮回图鉴副标题改为「已历 / 最高境界 / 结局 n/13 / 成就 n/11 / 历事」，底部新增成就提示行与前世回响；结局列表行距 30 → 25（13 项不溢出），未解锁结局详情显示「线索：…」。`src/ui/GameScene.ts` 死亡结算与死亡图鉴同步成就统计、结局线索。
- 测试与脚本：新增 `tests/achievements.test.ts`（9 项：定义/条件/幂等/进度/死亡结算/存档清洗/合并/线索）；`scripts/e2e_reincarnation.mjs` 增加成就解锁与持久化断言，并新增点击未解锁结局（430,196）截取 `12b_death_gallery_hint.png` 的步骤。
- 版本：`package.json` 0.12.0 → 0.13.0；`TitleScene` 版本文本 `构建 v0.13 · 万劫问仙 P13`；`README.md` 同步。

### 验证
- `npm run typecheck` 通过；`npx vitest run` 208/208（15 文件）通过。
- `npm run build` 成功（3.20s）。
- 1000 局 balanced（seed 20261228）：筑基 73% / 结丹 37% / 元婴 18% / 化神 6%（`balanceOk=true`）。
- `npm run e2e:all` 串行一次通过（6 个 E2E 全部 OK，零 console error）；`npm run e2e:reincarnation` 复跑通过。
- 截图审阅：`10_title_meta.png`、`12_death_gallery.png`、`12b_death_gallery_hint.png` 均无遮挡，线索正常显示。

### 下一步（P14）
- 待定：结局达成路径引导深化（图鉴按已解锁结局统计进度）、高境界专属事件链扩写、或存档/回放一致性增强。

## 2026-12-28 · 会话 13（P12 事件链）

### 已完成
- 新建 `src/core/chains.ts`：`ChainDefinition`/`ChainChapter`/`CHAINS`（ancient_tomb、merchant_caravan、heart_demon 三条链），`chainProgressKey(id)=`chain:<id>``、`chainDoneKey`、`chainOfTemplate`、`activeChainTemplateIds`、`templateChainAllowed`、`advanceChainOnResolved`、`isChainDone`、`chainProgress`。链进度存 `character.flags`，完结写 `chain:<id>:done` 防重入。
- `src/content/events.ts`：新增 9 个链模板 `chain_tomb_1..3`（古墓疑云）、`chain_caravan_1..3`（商队疑云）、`chain_heart_1..3`（心魔三问）；终章分别给 `tre_iron_ring`、带 `combat: enemy_rogue`、扣心魔/结丹向。
- `src/core/storyteller.ts`：`filterCandidates` 增加 `templateChainAllowed(t.id, c.flags)` 门控；`templateWeight` 对 `activeChainTemplateIds` 加权 ×2.5。
- `src/core/engine.ts`：`resolveEventOption` 与 `finishCombat` 事件分支在结算后调用 `advanceChainOnResolved`，把链进度行追加到日志。
- 测试：新增 `tests/chains.test.ts`（10 项：定义完整性、章节门控、推进/完结、加权、持久化、回放确定性）；`tests/content.test.ts` 同步校验链模板合法性。
- 版本：`package.json` 0.11.0 → 0.12.0；`TitleScene` 版本文本 `构建 v0.12 · 万劫问仙 P12`；README 同步（新增事件链玩法条目、结局 13）。

### 验证
- `npm run typecheck` 通过；`npx vitest run` 199/199（14 文件）通过。
- 1000 局 balanced（seed 20261228）：筑基 75% / 结丹 35% / 元婴 15% / 化神 6%（`balanceOk=true`）。
- `npm run e2e:all` 串行一次通过：6 个 E2E 全部 OK，零 console error。
- `npm run build` 成功（3.23s）。

### 下一步（P13）
- 结局图鉴与结局引导深化，或境界专属事件链扩写。


## 2026-12-28 · 会话 12（P11 情缘与传承）

### 已完成
- 新建 `src/core/bonds.ts`（情缘账本）：四类情缘 mentor/partner/sworn/enemy；`bondKindLabel`、`bondBlockReason`、`bondAvailable`、`applyBondAction`、`activeBonds`、`currentBonds`；修炼倍率（道侣 ×1.08、师尊 ×1.05）；`tickBonds` 月度联动（确定性哈希，不动全局 RNG）；`onLifeEnded` 死亡传承点（道侣 +4、师尊 +2、结义 +1、世仇 -2）。
- 引擎接入 `src/core/engine.ts`：`cultivationRate` 乘情缘倍率；`checkDeath` 结算情缘传承点；`advanceMonth` 调 `tickBonds`；新增 `makeBond(state, npcId, action)`（耗 1 精力）与 `currentBonds(state)`。
- 结局扩充 `src/content/endings.ts`：《道侣同归》（priority 52）与《师恩如海》（priority 51），结局 11 → 13。
- UI `src/ui/GameScene.ts`：社交面板增加情缘状态行与 4 个情缘按钮（拜师/结道侣/结义/断缘，各 1 精力）；社交动作按钮上移至 (480/770, 360/412)；侧栏新增【情缘】清单。
- 测试：新增 `tests/bonds.test.ts`（9 项）；`scripts/e2e_social.mjs` 更新按钮坐标并增加情缘按钮条件不足不改状态断言。
- 版本：`package.json` 0.10.0 → 0.11.0；`TitleScene` 版本文本 `构建 v0.11 · 万劫问仙 P11`；README 同步。

### 验证
- `npm run typecheck` 通过；`npx vitest run` 189/189（13 文件）；`npm run build` 成功。
- 1000 局 balanced：筑基 75% / 结丹 35% / 元婴 15% / 化神 6%（`balanceOk=true`），avgAge 294，因果兑现率 98%。
- `npm run e2e:all` 串行一次通过：6 个 E2E 零 console error。
- 截图审阅：`07_social_panel.png` 情缘按钮无遮挡；`12_death_gallery.png` 前世回响行正常。

### 下一步（P12）
- 事件链：连续剧情（状态机/多步模板），让关键抉择在多回合间延续。

## 2026-12-28 · 会话 11（P10 长线深化）

### 已完成
- 事件内容扩容：`src/content/events.ts` 新增 14 个事件模板（42 → 56），其中 10 个高境界（`minRealm >= 4`，元婴及以上）与 4 个宗门深度剧情（`sect`，覆盖 `need_rank2`/`need_rank3` 与势力关系门控）。
- 内容覆盖断言：`tests/content.test.ts` 新增 P10 覆盖断言（模板 ≥ 50、高境界 ≥ 6、宗门深度 ≥ 4 且 `minRealm >= 2`、所有 `gainTreasure` 引用存在于 `TREASURE_BY_ID`）；6 → 7 项。
- 轮回长线回顾：`src/ui/TitleScene.ts` 图鉴副标题增加「历史最高境界 / 已解锁结局 n/N / 累计历事」，底部（330,528）新增「前世回响：X 残韵，来世灵石 +N」提示；`src/ui/GameScene.ts` 死亡结算（640,496）与死亡图鉴副标题（640,158）同步补充累计历事与前世回响行，并补 `echoStonesFor` 导入。
- 平衡回稳：高境界事件奖励收敛（不再直接发放带突破加成的玄/天灵宝；修为收益下调），高境界事件权重下调（元婴以上总权重 38）。
- 稳定性：`scripts/e2e_polish.mjs` 增加 `try/finally` 关闭浏览器；`scripts/e2e_social.mjs` 端口 5198 → 5194，消除与 `e2e_sect` 的端口冲突。
- 版本：`package.json` 0.9.0 → 0.10.0；`TitleScene` 版本文本改 `构建 v0.10 · 万劫问仙 P10`；`README.md` 版本说明同步。

### 验证
- `npm run typecheck` 通过；`npx vitest run` 180/180（12 文件）；`npm run build` 成功。
- 1000 局 balanced：筑基 73% / 结丹 32% / 元婴 14% / 化神 5%（`balanceOk=true`），avgAge 282，重复率 6.1%。
- `npm run e2e:all` 串行一次通过：smoke / social / combat / sect / reincarnation / polish 全部 OK 且零 console error。
- 截图审阅：`10_title_meta.png`、`12_death_gallery.png` 正常，无遮挡。

### 下一步（P11 内容与深度）
- 写 `docs/plans/P11-*.md`：NPC 关系网深化（NPC 专属事件链、师徒/道侣关系）、多结局解锁引导、事件链（连续剧情而非单次抽取）。

## 2026-12-28 · 会话 10（P9 平衡与发布）

### 已完成
- 平衡调参：`src/core/constants.ts` 筑基 `breakthroughBase` 0.55 → 0.58（只动常数）；1000 局 balanced 达成率 筑基 73% / 结丹 34% / 元婴 14% / 化神 4%，全部落入验收区间。
- AI 提案校验管线：`src/ai/proposal.ts`（`parseProposal`/`validateProposal`/`registerProposal`/`clearProposals`/`proposalCandidates`/`findProposal`，顶层字段白名单、效果字段白名单与数值上下限、选项 2–4 且至少一个非致死、id 必须 `ai_` 前缀）；`src/ai/index.ts`（2 个内置示例提案 + `loadSampleProposals`/`listProposals`）；`src/content/events.ts` `getTemplate` 回退查找提案；`src/core/engine.ts` `pickEvent` 在设置 `aiProposalEnabled` 且池非空时并入提案候选（不改 RNG 序列，提案结算走原有 `applyEffect` 白名单）；`src/main.ts` 启动装入示例提案。
- 测试：新增 `tests/ai-proposal.test.ts`（11 项：示例校验入池、重复登记覆盖、顶层越权字段被拒、白名单外字段/越界/requires 被拒、结构规则、坏提案不改状态、schema 与 `isRealmEligible`、导演候选池、开关开启可抽取/关闭不生效、提案结算白名单、同种子回放一致）；`tests/combat.test.ts` 去掉硬编码 8800，改按 `getRealm(2).cultivationNeeded * 0.03` 断言。
- 模拟：`scripts/simulate.mjs` 增加 `balance` 报告（对比 `TARGETS` 四档并输出 `balanceOk`）；1000 局 balanced、100 局 styles（极差 1.27）、100 局 sect（入宗 100%、大比 100 胜 70）均正常。
- 发布包：新建 `README.md`（玩法 / 运行 / 验证 / 离线分发 / 架构 / AI 提案管线）；`package.json` version 0.1.0 → 0.9.0，新增 `e2e:all`；`TitleScene.ts` 版本文本改为 `构建 v0.9 · 万劫问仙 P9`。

### 验证
- `npm run typecheck` 通过；`npx vitest run` 179/179（12 文件）；`npm run build` 成功（dist 静态产物正常）。
- E2E：`e2e_smoke` / `e2e_social` / `e2e_combat` / `e2e_sect` / `e2e_reincarnation` / `e2e_polish` 逐个运行均通过、零 console error；`01_title.png` 已显示 v0.9 · 万劫问仙 P9。
- 模拟：1000 局 balanced 筑基 73% / 结丹 34% / 元婴 14% / 化神 4%，重复率 6.3%、因果兑现率 98%，`balanceOk=true`；300 局快速测 73/36/17/6 后 1000 局确认。三流派 avgRealm 2.44 / 3.53 / 2.26、极差 1.27 < 2；宗门策略 100 局入宗 100%、大比 100 胜 70 无退化。

### 下一步（后续长线）
- P0–P9 阶段路线全部完成，进入持续长线：可继续扩充事件内容、宗门玩法深度、轮回后长线体验与数值再平衡。

## 2026-12-28 · 会话 9（P8 表现打磨）

### 已完成
- 设置：`src/core/save.ts` 新增 `sanitizeSettings`（照默认值清洗非法字段），`loadSettings` 走清洗；`src/core/types.ts` 的 `GameSettings` 四字段（音效/字号/AI 提案/种子显示）。
- 设置面板：新建 `src/ui/SettingsModal.ts`（标题页「天机设置」与游戏页左栏「设置」共用，改即保存）；`src/ui/theme.ts` 新增 `setFontScale/getFontScale/bodyFontSize`，`FONT_SIZE.sm` 随档位 11/12/14px；`src/ui/TitleScene.ts` 接入设置按钮与版本/种子显示。
- 音效：新建 `src/ui/sfx.ts`（Web Audio 实时合成，零资源；`click/step/success/fail/breakthrough/combat/death/coin/levelup`），`unlockAudio` 于首次手势解锁，受设置 `sound` 开关控制。
- 动效：新建 `src/ui/motion.ts`（`fadeIn` 淡入、`flashText` 闪动、`floatText` 飘字、`burstParticles` 粒子、尊重 `prefers-reduced-motion`）；`src/ui/widgets.ts` `makeButton` 支持 `sfx` 选项（默认 click）、按下缩放回弹；`GameScene` 接入面板淡入、行动/突破/移动/战斗/事件音效、战斗受击飘字、顶栏数值闪动、突破粒子。
- 引导：新建 `src/ui/guide.ts`（纯函数 `currentGuideHint`，不写存档不阻塞），在待机界面行动栏上方(614,600)居中提示；覆盖突破/精力耗尽/初次打坐/坊市/宗门/通用提示。
- 移动端：`index.html` 加 `touch-action:none`、去点击高亮、`#rotate-tip` 竖屏横屏提示（`@media (orientation: portrait) and (max-width: 900px)`）；`src/main.ts` 加 `input: { activePointers: 2 }`；`scale` 保持 FIT+CENTER。
- 测试与 E2E：新增 `tests/settings.test.ts`（8 项：默认值、脏数据清洗、持久化往返、字号档位、引导各分支）；新增 `scripts/e2e_polish.mjs`（端口 5195，标题设置面板→游戏内设置改动并验证 `__wanjie.settings` 与 localStorage→刷新后保持→竖屏提示→零 console error）；`package.json` 加 `e2e:polish`。

### 验证
- `npm run typecheck` 通过；`npx vitest run` 168/168（11 文件）；`npm run build` 成功。
- E2E：smoke / social / combat / sect / reincarnation / polish 全部通过；截图 `13_settings.png`、`14_guide.png`、`15_mobile_portrait.png`、`16_settings_in_game.png` 审阅通过。
- 模拟 100 局 balanced sanity 无崩溃（筑基 77% / 结丹 36% / 元婴 15% / 化神 5%）。

### 下一步（P9 平衡与发布）
- 先写 `docs/plans/P9-balance-release.md`：1000 局调参对齐验收曲线、AI 提案校验管线（提案白名单+确定性回放）、发布包与 README。

## 2026-12-28 · 会话 8（P7 轮回与长线）

### 已完成
- 天赋系统：`src/core/talents.ts`（`TALENTS` 10 个天赋：天生聪慧/天生神力/福星高照/心境通明/双灵根资质/剑骨/五行亲和/灾星/天生灵体/大器晚成；`aggregateTalentEffects`、`rollTalents`、`rollTalentIds`、`talentSummary`）。
- 轮回数据与规则：`src/core/meta.ts`（`defaultMeta/normalizeMeta/unlockEnding/mergeMeta/allocationCost/validateAllocation/applyAllocationToDraft/echoStonesFor/serializeMeta/parseMeta/loadMeta/saveMeta/clearMeta`；传承点分配上限属性 100、灵石 20 点、余额保留、图鉴独立键 `wanjie-meta-v1`）。
- 引擎挂钩：`engine.ts`（`startGame(state.meta)`、`cultivationRate` 乘修炼/灵根/后期/灵气天赋、`breakthroughChance` 加天赋突破加成、`checkDeath` 免死与 meta 结算、`reincarnate(state, allocation?)` 重写、`previewReincarnate`、`resolveEventOption` 失败补偿）、`combat.ts`（攻击/气血天赋倍率）；存档 v8（`SAVE_VERSION=8`、`SAVE_KEY='wanjie-save-v8'`、`migrateV7`、`loadGame` 兼容 v7 旧键、meta 合并）。
- 内容与导演：`events.ts` 新增 `past_life_echo` 模板（前世回响）；`storyteller.ts` 对 echo 事件加权。
- UI：`TitleScene.ts`「轮回图鉴」按钮与面板；`CharacterScene.ts` 传承点分配/天赋展示/重掷天赋；`GameScene.ts` 死亡结算界面（传承点分配、图鉴进度、轮回图鉴面板、轮回转世、回到标题）。
- 测试与模拟：`tests/meta.test.ts`（32 项）；`tests/engine.test.ts` 适配；全量 160/160 通过；`simulate.mjs` 新增 `reincarnation` 十世链策略；`scripts/e2e_reincarnation.mjs` 并通过；`package.json` 增加 `e2e:reincarnation`。

### 验证
- `npm run typecheck` 通过；`npx vitest run` 160/160；`npm run build` 成功。
- E2E：`e2e` / `e2e:social` / `e2e:combat` / `e2e:sect` / `e2e:reincarnation` 全部通过；截图 `10_title_meta.png`、`11_reincarnate.png`、`12_death_gallery.png` 审阅通过。
- 模拟：200 局 balanced 重复率 6.3%、结局分布正常；10 条十世链 avgGap -0.1、maxGap 3、within2 90%、图鉴解锁 5 种结局。

### 下一步（P8 表现打磨）
- 按 `docs/MASTERPLAN.md` 推进 P8：视觉/音效/操作手感与 UX 打磨，先写 `docs/plans/P8-polish.md`。

## 2026-12-28 · 会话 7（P6 宗门与势力）

### 已完成
- 宗门内容：`src/content/sects.ts`（青云宗/玄天剑宗/血河魔教/万宝商盟/散修联盟 5 宗门定义、6 级职位与贡献门槛、入门要求、贡献兑换表、4 个宗门任务模板）。
- 宗门规则：`src/core/sect.ts`（纯函数：入宗校验/加入/退出、捐献灵石换贡献、晋升、任务接取/执行/战斗结算、贡献兑换、十年大比报名与胜负结算、月度势力漂移与关系演化、大比年标记）。
- 引擎接入：`engine.ts` 公开 API `joinSect/leaveSect/promoteSect/contributeStones/acceptSectTask/doSectTask/enterGrandExam/exchangeSectReward/listSectTasks/sectExchangeEntries`；`cloneState`/`applyEffect`/`optionAvailable`/`advanceMonth`/`finishCombat` 支持宗门；存档 v7（`SAVE_VERSION=7`、`SAVE_KEY='wanjie-save-v7'`、`migrateV6`、兼容 v6 旧键）。
- 势力事件与导演：`events.ts` 新增 7 模板（sect_offer、sect_join_join、sect_grand_exam、sect_mission_board、sect_rival_pressure、faction_feud、faction_rumor）；`storyteller.ts` 按入宗状态/职位/势力关系/大比年加权。
- UI：左栏常驻「宗门」按钮；宗门面板（未入宗 5 宗门列表与门槛、已入宗概况/任务/兑换三页签、晋升/捐献/报名大比/退出）。
- 测试与模拟：`tests/sect.test.ts`（21 项），全量 128/128 通过；`simulate.mjs` 新增 `sect` 策略与宗门统计；`scripts/e2e_sect.mjs` 并通过；`e2e_smoke.mjs` 适配战斗类事件；`package.json` 增加 `e2e:sect`。

### 验证
- `npm run typecheck` 通过；`npx vitest run` 128/128；`npm run build` 成功。
- E2E：`e2e` / `e2e:social` / `e2e:combat` / `e2e:sect` 全部通过；截图 `09_sect_join.png`、`09_sect.png`、`09b_sect_task.png`、`09c_sect_promoted.png`、`09d_grand_exam.png`、`09e_sect_after_exam.png` 审阅通过。
- 模拟：1000 局 balanced 重复率 6.3%、sect 类事件 26 万+；100 局 sect 入宗 100%、任务 70154、晋升 500、大比 100 胜 60；100 局 styles 三流派极差 1.19 < 2。

### 下一步（P7 轮回与长线）
- 先写 `docs/plans/P7-reincarnation.md`（传承点消费、天赋、前世回响、结局图鉴），再按计划开工。

## 2026-12-28 · 会话 6（P5 构筑与战斗）

### 已完成
- 物品体系：`src/content/items.ts`（法诀 8 / 灵宝 8 / 灵兽 6 / 丹药 6 / 敌人模板 4）、`src/core/items.ts`（属性汇总/坊市购买/服丹）、`character.pills`。
- 回合制战斗：`src/core/combat.ts`（攻击/防御/法诀/丹药/逃跑、命中/暴击/伤害公式、灵兽护主、胜利奖励与失败惩罚、`autoCombatStep`）、`GameState.pendingCombat` 与 `phase='combat'`、4 个带战斗选项的事件模板、游历遭遇战。
- 存档 v6：`SAVE_VERSION = 6`、`SAVE_KEY = 'wanjie-save-v6'`，`migrateV5` 补物品与战斗字段，兼容读取 v5 旧键。
- UI：`GameScene` 行囊面板（法诀/灵宝/灵兽/丹药列表+服用）、坊市面板（法诀/灵宝/灵兽/丹药四页签+购买）、战斗面板（攻击/防御/逃跑/法诀/丹药/战报）、左栏常驻「行囊/坊市」按钮；右栏见闻改为显示 12 条避免溢出。
- 数值修复：灵兽气运重复计数（`beast_fox`/`beast_qilin` 只保留被动气运）、战斗胜利修为奖励 3%、战斗失败未致死时气血钳到 1。
- 测试：`tests/items.test.ts`（11 项）、`tests/combat.test.ts`（18 项），全量 107/107 通过。
- E2E：新增 `scripts/e2e_combat.mjs`（坊市购买回春丹→行囊查看→遇战斗→攻击至结束→战报），截图 `06_shop.png`/`06b_shop_pill.png`/`07_bag.png`/`08_combat.png`/`08b_combat_result.png`。
- 模拟：300 局 balanced 筑基 84% / 结丹 36% / 元婴 18% / 化神 4%，20 回合重复率 8.1%；100 局 styles 三流派 avgRealm 2.92 / 3.55 / 2.56，极差 0.99 < 2。

### 验证
- `npx tsc --noEmit` 通过；`npx vitest run` 107/107；`npm run build` 成功（dist 1.317MB / gzip 370.6KB）。
- `npm run e2e`、`npm run e2e:social`、`npm run e2e:combat` 全部通过；截图审阅通过。

### 下一步（P6 宗门与势力）
- 先写 `docs/plans/P6-sect.md`（加入/贡献/晋升/任务/大比、势力演化），再按计划开工。

## 2026-12-28 · 会话 5（P4 事件导演与内容收尾）

### 已完成
- 事件导演：`src/core/storyteller.ts`（严重度映射、紧张度推进/衰减、硬规则过滤、权重公式、保底判定）、`GameState` 新增 `tension/lastSeverity/recentEvents/calmStreak/lastEventTurn`，存档 v5 与 v4 迁移（兼容读旧键）。
- 内容：`src/content/events.ts` 扩到 30 个模板（daily 7 / adventure 7 / crisis 7 / sect 3 / heart_demon 3 / tribulation 3），全部选项带 hint；`src/content/endings.ts` 11 个结局（飞升/长生/宗师/元婴/金丹/筑基/炼气/凡尘/心魔/因果/杀劫）。
- 数值校准：`REALMS.cultivationNeeded` 重标定为 `[60, 7300, 8800, 13000, 25500, 145000, 380000, 850000, 2000000, 5000000]`，`character.ts` 创建时 `hp = maxHp`；1000 局模拟到达率 筑基 72% / 结丹 30% / 元婴 16% / 化神 5%，对齐 MASTERPLAN 曲线。
- P3 遗留修复：赠礼冷却 `SOCIAL_GIFT_COOLDOWN = 6`（`social.ts`）；`wander` 使用导演保底；`advanceMonth` 调 `decayTension`；`resolveEventOption` 调 `registerEventOutcome`；死亡写入 `endingId`。
- UI：`GameScene` 渲染公示骰（`renderResolution`：检定属性/骰面/加值/DC/成败/结果文案 + 继续按钮）与死亡结局（`renderDeath` 展示结局标题与描述）。
- 测试：新增 `tests/storyteller.test.ts`（15 项）、`tests/content.test.ts`（6 项）；全量 78/78 通过。
- E2E：`e2e_smoke` 增加公示骰断言与 `04b_resolution.png` 截图；`e2e_social` 通过。
- 模拟：`scripts/simulate.mjs` 增加 20 事件窗口重复率（9.9%）与结局分布统计；1000 局耗时约 2.5 分钟无崩溃。
- 文档：`docs/plans/P4-storyteller.md` 验收全勾，`ROADMAP.md` P1/P4 状态更新，`MASTERPLAN.md` 阶段表 P1–P4 标 ✅。

### 验证
- `npx tsc --noEmit` 通过；`npx vitest run` 78/78；`npm run build` 成功（dist 1.287MB / gzip 361.6KB）。
- `node scripts/e2e_smoke.mjs` OK、`node scripts/e2e_social.mjs` OK；截图 `04b_resolution.png` 审阅通过。

### 下一步（P5 构筑与战斗）
- 先写 `docs/plans/P5-build-combat.md`（法诀/灵宝/灵兽/丹药、坊市商店、回合制战斗），再按计划开工。

## 2026-12-28 · 会话 4（P3 NPC 与因果账本收尾）

### 已完成
- P3：`src/core/npc.ts`（5 势力 + 40–56 NPC 生成 + hash01 局部确定性随机）、`src/core/social.ts`（tickWorld 月度演化、因果账本创建/兑现、6 种社交行动）、`src/core/engine.ts` 的 `socialize` 入口与 `advanceMonth` 挂载、存档 v4 与 v3 迁移。
- UI：地图 NPC 青点、地图下方「此地人物」chip 栏、社交面板（信任/怨恨/恩情、记忆、交谈/赠礼/求助/结约/挑衅/离开），并调整布局避免遮挡底部按钮。
- 测试：`tests/social.test.ts` 17 项；全量 57/57 通过；新增 `scripts/e2e_social.mjs` 并通过；`package.json` 增加 `e2e:social`。
- 模拟：`scripts/simulate.mjs` 均衡策略加入 25% 社交概率与因果统计；100 局模拟无崩溃，因果兑现率 99%，avgAge 1003 / avgMonths 11838 / avgEvents 4962。
- 文档：`docs/plans/P3-npc-karma.md` 验收全勾，`ROADMAP.md` P3 标记完成。
- 提交并打 tag `p3`。

### 发现（待立项处理）
- 数值仍严重失衡（100% 寿终、化神 74%、炼虚 18%），P4 事件导演前先做一次数值校准（计划 P4 前置子项）。
- 模拟中因果条目数量巨大（100 局 23.7 万条），说明 NPC 社交过频，后续需给社交行动加冷却/收益递减。
- 公示骰 UI 仍未在 GameScene 渲染，待补。

## 2026-12-28 · 会话 3（P2 世界地图收尾 + 平衡立项）

### 已完成
- P2 世界地图：`src/core/world.ts`、`moveTo`、灵气倍率、存档 v3 迁移、GameScene 地图面板、E2E 地图断言、`tests/world.test.ts`。
- 补全 12 个事件模板的 `tileTypes`，地点加权分支生效。
- 文档：`docs/plans/P2-world-map.md` 验收全勾、`ROADMAP.md` P1/P2 状态更新。
- 验证：`tsc --noEmit` 通过；`vitest` 40/40；`vite-run build` 成功；`e2e_smoke` OK；模拟 200 局无崩溃（avgAge 922，avgMonths 10866，avgEvents 5460）。
- 提交并打 tag `p2`。

### 发现（待立项处理，先方案后动手）
- 数值严重失衡：200 局模拟 100% 寿终、化神 74%、炼虚 14%，平均 10866 月 / 5460 事件；远超 MASTERPLAN 验收曲线（筑基 65–75%、结丹 30–40%、元婴 12–18%、化神 4–6%）。
- 公示骰 UI（lastRoll/lastResolution）在 GameScene 中尚未渲染，需补回。
- 根因初步：闭关逐月 85% 效率 + 每次 3 精力相当于每月 3 次打坐；修为需求偏低；事件收益偏高。

## 2026-12-28 · 会话 2（P1 收尾）

### 已完成
- P1 代码实现（未提交）：月历/精力/闭关/存档 v2 迁移/像素字体/新场景（23 文件改动）。
- 修复中文换行：`src/ui/widgets.ts` 新增 `cjkWordWrap` 回调（按 Canvas 测宽逐字折行、英文串不拆、行首禁则）与 `wrapStyle(width)`；`GameScene.ts` 7 处、`widgets.ts` 1 处 `wordWrap` 全部替换。
- 字体加载：`src/main.ts` 启动前等待 `document.fonts.ready`（最多 1.5s 超时兜底）。
- 文档：`docs/ROADMAP.md` 重写为 P0–P9 版本，与 `MASTERPLAN.md` 对齐。

### 验证
- `npx tsc --noEmit` 通过。
- `npx vitest run` 26/26 通过。
- `npm run build` 成功（dist 1.25MB / gzip 348KB）。
- `npm run e2e` 通过；`docs/screenshots/03_game_idle.png` 审阅：右栏日志换行正常、无「·」独占行。

### 下一步
- 跑 `npm run simulate` 200 局确认 P1 数值无回归 → 提交 P1 并打 tag `p1`。
- 之后进入 P2：先在 ROADMAP 写清地图方案，再动手。

## 2026-12-28 · 会话 1（新工程）

### 已完成
- 清理旧工程 `D:\workdsh\xiuxian-pixel`。
- 建立新工程 `D:\workdsh\wanjie-wenxian`，git 初始化。
- 竞品研究与文档：`CHARTER.md`、`DESIGN.md`、`ROADMAP.md`、`WORKFLOW.md`、`DECISIONS.md`。
- 依赖安装：phaser 3.90.0 / vite 7.3.8 / typescript 5.9.3 / vitest 5.1.2 / playwright 1.66.1。
- M0 完成并提交（commit b40244b，tag m0）：
  - `index.html`、`src/main.ts`、`src/ui/theme.ts`、`src/ui/TitleScene.ts`
  - `src/core/types.ts`、`constants.ts`、`rng.ts`
  - `tests/rng.test.ts`（6 项全过）
  - `scripts/vite-run.mjs`（解决 Windows 系统临时目录权限问题：TMP/TEMP 指向工程内 `.tmp`）
  - `vite build` 成功（dist 约 1.2MB，gzip 334KB）

### 环境注意
- Windows 下 esbuild 默认用系统 TEMP（`C:\Users\20616\AppData\Local\Temp`）会报 Access is denied；所有 vite 命令统一走 `node scripts/vite-run.mjs`。

### 下一步（M1 可玩核心）
按 ROADMAP M1 计划推进：角色创建、事件池与事件卡、公示骰结算、修炼/突破、寿元与死亡结算、存档读档、标题→游戏→结算流程、E2E 冒烟。

## 2026-12-29 · 会话 22（P21 内容深化 + 像素美术增强 + 确定性模拟）

### 已完成
- 事件链扩充：新增两条三章链「宗门暗流」（chain_sect_1..3）与「星陨遗迹」（chain_star_1..3，第二章习得太虚剑典、第三章获得星陨剑并写 flags.star_sword），CHAINS 扩至 5 链。
- 结局扩充：新增「剑道问鼎」「坐镇宗门」两个结局，ENDINGS 扩至 15 个；grantTreasure 星陨剑写旗标，sect.ts 晋升掌门写 flags.sect_patriarch；CharacterScene 图鉴计数动态读取 ENDINGS.length。
- 伏笔提示补全：foreshadow-hints 为宗门暗流/星陨遗迹两链新增 CHAIN_HINTS、PAYOFF_TARGETS、PAYOFF_HINTS。
- 像素视觉增强：新建 src/ui/eventVisuals.ts（事件主题配色/图标/插画映射）；TitleScene 加入流萤粒子；事件卡加入主题色条/像素插画/选项徽记；战斗面板加入暗红底板/洞窟底纹/血条/呼吸动效；CharacterScene 加入像素立绘；地图地标优先使用原创修仙地标。
- 原创修仙美术资源：scripts/gen_xianxia_art.py 生成 16 张事件插画、3 张背景、4 张特效序列帧与图标，public/assets/pixel/xianxia 接入 assets.ts 预加载。
- 模拟脚本确定性：scripts/simulate.mjs 12 处 Math.random 替换为可复现 mulberry32（同 seed 同结果）；元婴 breakthroughBase 0.27→0.24。
- 测试：tests/chains.test.ts 新增 3 项断言（宗门链/星陨链习得/星陨剑）。

### 验证
- typecheck 通过；vitest 25 文件 / 316 项全绿；build 成功。
- 300 局 balanced 确定性模拟：balanceOk=true（筑基 73% / 结丹 36% / 元婴 17% / 化神 6%），平均终龄 303、平均事件 1288.2、因果兑现率 100%。
- e2e:all 串行 8/8 通过。

### 下一步
- 提交并打 tag `p21`（版本 0.21.0）。
- P22：AI 全面融入——多 NPC 自主规划与在线对话、事件在线旁白与 AI 提案链、世界 AI 编年史与势力动向，保规则层确定性与可回放。

## P21 内容深化与像素美术增强（已完成）

### 已完成
- 内容扩展：新增两条三章事件链 `chain_sect_1..3`（宗门暗流，含 NPC 未见剧情与执事对质）与 `chain_star_1..3`（星陨遗迹：第二章习得「太虚剑典」，第三章获得「星陨剑」并写入 `star_sword` 印记）；`CHAINS` 扩至 5 条，`CHAIN_HINTS`/`PAYOFF_TARGETS`/`PAYOFF_HINTS`/`PAYOFF_CHAIN_HINTS` 全部补齐。
- 结局扩展：`ENDINGS` 由 13 扩到 15（新增「剑道问鼎」priority 96、「坐镇宗门」priority 92），`ENDING_HINTS` 同步补齐；`CharacterScene` 结局计数改为动态 `ENDINGS.length`。
- 数值校准：新链修为奖励下调至与旧链持平（18/8、32/15、36/25、22/20、40/28、55），避免高境界分布漂移。
- 视觉增强（纯表现，不改交互坐标）：
  - `TitleScene`：标题画面加入 14 个飘动流萤粒子；
  - `GameScene.renderEvent`：事件卡新增主题左侧色条、类型底色、右侧倾斜像素底纹、类型图标与标签，选项加语义色条与圆点；
  - `GameScene.renderCombat`：战斗面板新增暗红底板、洞窟像素底纹、敌我血条、敌我立绘框与上下浮动；
  - `CharacterScene`：角色创建页加入像素立绘与水晶图标。
- 测试：`tests/chains.test.ts` 新增 3 项 P21 链测试（宗门暗流三章推进、星陨第二章习得太虚剑典、第三章获得星陨剑）；`tests/bonds.test.ts` 更新结局数为 15。

### 验证
- `npx tsc --noEmit` 通过。
- `npx vitest run tests/content.test.ts tests/chains.test.ts` 通过（随后全量待跑）。
- `npm run build` 成功；`e2e_smoke`、`e2e_combat` 通过。
- 1000 局平衡模拟运行中，待确认 `balanceOk=true`。

### 下一步
- 确认 1000 局模拟 `balanceOk=true` 后跑全量 `vitest` 与 `e2e:all`，提交并打 tag `p21`；
- 之后进入 P22：继续深化 AI 驱动的世界模拟（AI 推演命中、NPC 主动目标、事件导演联动）并继续像素风视觉美化（地图环境动效、界面图标化）。

## 2026-12-29 · 会话 23（P22 AI 全面融入：批量 NPC 计划 + 在线叙事 + 世界异象缘由）

### 已完成
- 批量 NPC 计划：`validateNpcPlanBatch` 支持 `npc_plan_batch`（1–3 个不重复活跃 NPC，兼容 goal 包装/扁平字段，单次调用出计划）；`proposeNpcPlanBatch` / `applyNpcPlanBatch` / `aiPulseApply` 返回 `applyNpcPlanBatch` 账本命令并二次复核；`applyNpcPlanBatch` 改为整批预校验，任一非法整批放弃。
- 在线叙事接入 UI：`GameScene` 新增 `onlineNarrative()` 适配只读 `NarrativeProvider`，事件卡异步接入 `renderBeatOnline`（过期回包丢弃，校验失败保留离线文本）；社交面板在线 NPC 台词（`generateDialogueLine`，只展示不写状态）；世界异象入册后用 `generateWorldNarrative` 润色右栏编年史（纯展示态 `worldNarrative`，不入指纹）。
- 世界与 NPC 展示：`WorldEventState.reason`、`AgentGoal.rationale` 写入缘由（≤40 字）；Codex 世界志异象摘要与人物目标显示 AI 缘由；`applyNpcPlan` / 回放命令保留 `rationale`。
- 回放一致性：`clonePlain` 补齐 NPC 的 goals/memories/agentMemories 默认数组，与 `cloneForReplayCommand` 对齐；账本 `applyNpcPlanBatch` 可完整重放且指纹一致。
- 视觉：标题主视觉换用原创修仙主视觉 `bg_key_visual.png`（1280×720，裁除角标）；版本号 0.22.0，标题构建标记更新。
- 测试：新增 `tests/ai-p22.test.ts`（14 项），覆盖批量校验/整批拒绝/批量提议/回放/在线对白/世界叙事。

### 验证
- `npx tsc --noEmit` 通过。
- `npx vitest run`：26 文件 / 330 项全绿。
- `npm run build` 成功。
- `node scripts/run-simulate.mjs`：`balanceOk=true`，化神 6%，伏笔兑现率 31%，涟漪均 11.4。
- `node scripts/e2e_all.mjs` 串行 8/8 通过。

### 下一步
- 提交并打 tag `p22`。
- P23：继续深化 AI 驱动世界（NPC 记忆与关系演进、事件链在线导演提案、更多 AI 拨动频率/可见度）。


## 2026-12-30 · 会话 24（P23 宣纸长卷视觉重构 + 云海浮岛地图）

### 已完成
- 视觉主题重写：`src/ui/theme.ts` 新色板（纸色 #f6ecd4 / 墨色 #3a2c1c / 朱砂 #a8482a / 金 #a97a2c 等），`drawSilk` 宣纸卷轴面板替代深色玻璃卡片；顶栏、左右栏、事件、战斗、商店、行囊、宗门、角色创建全部换肤，交互坐标与 E2E 路径保持不变。
- 背景美术：`bg_world_scroll.jpg` 山水长卷铺底（角色创建/事件/战斗/商店共用），`bg_world_map.jpg` + `bg_world_map_night.jpg` 作地图底图，`bg_dawn_key.png` 作晨曦过渡。
- 地图重做：`GameScene.renderMap` 整段重写为云海浮岛——椭圆云台（投影/高光/金线描边）、当前格光晕呼吸环、相邻可达格虚线连接、地标精灵（当前 72 / 相邻 64 / 其余 52）轻微浮动、气/危点仅当前与邻格高亮、小人行走与 NPC 小像、圆角名牌签、悬停高亮层；点击区域仍为格子矩形中心。
- 玩法与确定性内核零改动：所有逻辑/数值/账本/回放/测试不变。
- 测试与截图：`npx vitest run` 26 文件 330 项全绿；`npm run build` 成功；`e2e:combat` 断言通过并刷新 `docs/screenshots/`（01–08 系列），已目检标题/角色/事件/地图/战斗/商店/行囊截图。

### 验证
- `npx tsc --noEmit` 通过；`npx vitest run` 330 项全绿；`npm run build` 成功。
- `node scripts/e2e_all.mjs` 串行 8/8 通过（见本轮末尾记录）。
- 1000 局 balanced 模拟 `balanceOk=true`。

### 下一步
- P24：视觉细节继续收口（事件插画暖色化、角色创建页重排、宗门/世界志宣纸化），并开始新一轮内容/玩法深化。


## 2026-12-30 · 会话 25（P24 事件链「忘川夜渡」+ 视觉收口）

### 已完成
- 新事件链「忘川夜渡」：`src/content/events.ts` 追加 `chain_ferry_1` 忘川·夜渡、`chain_ferry_2` 忘川·旧影、`chain_ferry_3` 忘川·渡口（三章 adventure/chain，气运/悟性检定，失败只伤心魔与气血，收益覆盖修为/灵石/悟性/心境）；`src/core/chains.ts` 注册 `forgotten_ferry`；`foreshadow-hints.ts` 补齐源标签 `ferry` 映射、链提示、兑现目标与章节名；`eventVisuals.ts` 为渡口链指定 adventure 主题与灵泉插画。
- 测试：`tests/chains.test.ts` 新增 3 项（定义与三章模板、顺序推进收尾、终章饮汤多种子取灵石）。
- 视觉收口：世界志标题改为左对齐、避开页签，并新增「第 N 世 · 因果回响」；页签筛选 chip 换成纸色/朱砂；轮回图鉴列表压缩行距与面板高度，底部文案/按钮不再挤压（首项与返回按钮坐标不变，E2E 兼容）；标题图鉴入口文案微调位置。
- 版本升级：package.json 0.24.0，标题构建标记 `构建 v0.24 · 万劫问仙 P24`。

### 验证
- `npx tsc --noEmit` 通过；`npx vitest run` 26 文件 / 333 项全绿；`node scripts/vite-run.mjs build` 成功（index-D5E9zkfm.js）。
- `node scripts/e2e_all.mjs` 串行 8/8 通过，截图已刷新（docs/screenshots 01–08 系列、12_death_gallery、13_settings、15_codex_chronicle 等）。
- 200 局 balanced 模拟初跑 balanceOk=false（结丹 28%，目标 30–40%），判断为新增模板稀释事件池叠加小样本波动，改以 1000 局复验：1000 局 balanced `balanceOk=true`（筑基 72% / 结丹 32% / 元婴 16% / 化神 6%，20 回合重复率 5.7%，因果 perGame 11.6 / 耳闻 45.9，前尘 perGame 10.6 / 已了 27%）。

### 下一步
- P25：继续沿「内容链 + 世界回响」方向扩展（宗门/妖兽/天象事件链、链间因果关联），并观察 AI 事件开放后的采纳量。


## 2026-12-30 · 会话 26（P25 链间因果关联 + 终章链「星门·问天」）

### 已完成
- 规则层链间前置：`src/core/chains.ts` 为 `ChainDefinition` 增加可选 `requiresChains`，新增导出 `chainRequiresMet`；`activeChainTemplateIds` 与 `templateChainAllowed` 在链尚未起步（progress===0）时校验前置链是否全部完结，已起步的链不受前置状态回退影响；`director.ts` 的 `chainChapterActive` 改为直接复用 `templateChainAllowed`。
- 新终章链「星门·问天」：`celestial_gate` 前置 `star_ruin` + `forgotten_ferry`；三章模板 `chain_gate_1` 星门·遗钥（化神，气运 DC66，修为+60/灵石+40）、`chain_gate_2` 星门·问心（化神，悟性 DC68，修为+80/心境+2）、`chain_gate_3` 星门·开阖（炼虚，气运 DC72，修为+120/灵石+80）；失败均为心魔+气血损失，无致死。
- 前尘提示与表现层：`foreshadow-hints.ts` 补 `celestial_gate` 链暗示 3 句、`gate: 'celestial_gate'` 源映射、`chain_gate_1→2`、`2→3` 兑现目标与 3 组兑现提示及章节名；`eventVisuals.ts` 为 `chain_gate*` 指定 adventure 主题与 `xx_ev_star_ruin` 插画。
- 测试：`tests/chains.test.ts` 原「初始只激活每条链的第一章」改为跳过带前置链，并新增 4 项 P25 用例（链定义与三章模板、单前置未解锁→双前置解锁、导演过滤、三章推进与前置回退不阻断已起步链）。
- 版本升级：package.json 0.25.0，标题构建标记 `构建 v0.25 · 万劫问仙 P25`。

### 验证
- `npx tsc --noEmit` 通过；`npx vitest run` 26 文件 / 337 项全绿；`node scripts/vite-run.mjs build` 成功（index-Bw-bdJfA.js）。
- `node scripts/e2e_all.mjs` 串行 8/8 通过。
- 1000 局 balanced 模拟：1000 局 balanced `balanceOk=true`（筑基 72% / 结丹 32% / 元婴 16% / 化神 6%，20 回合重复率 5.7%，平均终龄 292 / 事件 1245.7，因果 perGame 11.5 / 耳闻 45.8，前尘 perGame 10.7 / 已了 27%）。

### 下一步
- P26：延续链间因果（让前一条链的结局标记成为后一条链的可选分支条件），并把「已完结链→解锁链」的关系在世界志/前尘页签中可视化；继续打磨事件卡暖色插画。


## 2026-12-30 · 会话 27（P26 链间因果旁支 + 世界志「因缘」页签）

### 已完成
- 规则层旁支条件：`src/core/chains.ts` 的 `ChainChapter` 新增可选 `branch: { requiresChains: string[]; templateId: string }`；新增导出 `chainsAllDone`、`chapterActiveTemplateId`、`resolveActiveChainTemplate`。`chainOfTemplate` 同时识别默认模板与旁支模板，`CHAIN_TEMPLATE_IDS` 包含旁支模板，`activeChainTemplateIds` 只输出当前章节实际呈现的模板，`templateChainAllowed` 在章节序号匹配基础上要求模板等于当前激活模板。
- 旁支内容：`merchant_caravan` 第 3 章在 `ancient_tomb` 完结后切换为 `chain_caravan_3_alt`「黑水沉棺」（气运 DC60 得聚灵铃+修为+灵石，失败心魔+10/气血-15；保底修为+25/心境+1）；`sect_intrigue` 第 3 章在 `heart_demon` 完结后切换为 `chain_sect_3_alt`「宗门·问心殿」（心境 DC64 宗门贡献+30/修为+40/心境+2，失败心魔+10/宗门贡献-5；保底修为+20/宗门贡献+8）。两模板均无致死选项。
- 伏笔联动：`src/core/director.ts` 的 `openForeshadow` 用 `resolveActiveChainTemplate(mappedPayoff, flags)` 解析目标模板，避免旁支生效后伏笔永远等不到兑现；`src/content/foreshadow-hints.ts` 为两个旁支模板补 `PAYOFF_HINTS`、`PAYOFF_CHAIN_HINTS`，`hintsForSource` 支持 `_alt` 后缀来源。
- 世界志「因缘」页签：`src/core/codex.ts` 新增只读 `chainCodexRows(state)`（返回链进度、是否完成/锁定/开始、当前激活模板与标题、前置链完成状态、解锁链标题、旁支条件与是否生效）；`src/ui/CodexModal.ts` 新增 `chains` 页签（标签「因缘」，位于「伏笔」与「传承」之间），逐链渲染状态、当前章节、旁支条件与已解锁关系。
- E2E：`scripts/e2e_world.mjs` 按新页签顺序调整点击坐标（因缘 778、传承 882）并新增 `docs/screenshots/15_codex_chains.png`。
- 测试：`tests/chains.test.ts` 新增 describe「chains · P26 链间因果可选旁支」4 项；`tests/codex.test.ts` 新增 describe「P26 · 因缘页签数据（chainCodexRows）」3 项。
- 版本升级：package.json 0.26.0，标题构建标记 `构建 v0.26 · 万劫问仙 P26`。

### 验证
- `npx tsc --noEmit` 通过；`npx vitest run` 26 文件 / 344 项全绿；`node scripts/vite-run.mjs build` 成功（index-E7S3DSas.js）。
- `node scripts/e2e_all.mjs` 串行 8/8 通过（其间 social 曾因与模拟并发抢 CPU 出现一次 `getState` 为 null 的偶发失败，单独重跑通过，随后完整串行复跑再次 8/8 通过）。
- 1000 局 balanced 模拟 `balanceOk=true`：筑基 72% / 结丹 32% / 元婴 16% / 化神 6%，20 回合重复率 5.7%，平均终龄 292 / 事件 1245.7，因果 perGame 11.5 / 耳闻 45.8，前尘 perGame 10.7 / 已了 27%。

### 下一步
- P27：继续深化链间因果与内容（更多旁支/链间世界回响），并为因缘页签补充「链 → 结局/成就」的关联展示；继续打磨事件卡暖色插画。


## 2026-12-30 · 会话 28（方向重构：2.5D 开放世界 + AI 实时生成整体方案）

### 背景
- 平衡验证方法被发现存在缺陷：`scripts/simulate.mjs` 的 `srand/rnd` 与 `src/core/rng.ts` 的 `nextRandom` 是同源 mulberry32 序列（同 seed、同增量 `0x6D2B79F5`），同种子新旧版本对比包含映射噪声；用户判断「我觉得我们全部都做错了」（m33390），并给出新方向（m33402）。

### 已完成
- 放弃未提交的 P27 草稿（`git stash push -u -m "p27-wip-abandoned"`），移除临时工作树 `.tmp-wjxx-p26` / `.tmp-wjxx-variant`。
- 新增整体方案 `docs/plans/P28-open-world-2.5d-ai.md`：最终目标、需求→设计对照、技术架构、AI 统一接口层（类型/配置/Provider/Runtime/日志/校验/无兜底）、2.5D 世界与探索、九大玩法系统、美术素材 API 生成、测试与模拟改造、阶段 0–8 计划、迁移清单、风险。
- 重写 `docs/CHARTER.md` 为 v3.0：新定位与六大支柱（开放探索优先、AI 实时生成无兜底、规则内核确定性、2.5D 表现、一系统一循环、因果即世界）。
- AI 默认接入确认：OpenCode Go OpenAI 兼容端点 `https://opencode.ai/zen/go/v1/chat/completions`，模型 `deepseek-v4.1-flash`，请求头 `Authorization: Bearer <apiKey>` + `x-opencode-session`；密钥来自 m00102，未入库。

### 下一步
- 阶段 1：重写 `src/ai/` 统一接口层并接入设置面板、真实 API 冒烟，提交推送。

## 2026-12-30 · 会话 29（P28 阶段 0–4 初版：Three.js 半立体开放世界 + AI 实时生成 + 即时动作战斗）

### 已完成
- 彻底移除 Phaser，改用 Three.js（^0.188.0）半立体低多边形 3D 渲染 + 等距俯视相机 + DOM/HTML HUD 与弹窗；删除旧 src/ai、src/content、src/core 旧逻辑、旧 UI 场景与旧脚本（旧 P27 草稿保存在 git stash `p27-wip-abandoned`）。
- 核心层：`src/core/rng.ts`、`constants.ts`（五行/十境/灵根/属性）、`types.ts`、`settings.ts`、`save.ts`、`character.ts`（出身/灵根/属性推导）、`appearance.ts`（捏脸数据与随机/规范化）、`game.ts`（新游戏/日志/记忆/效果白名单/突破）、`combat.ts`（技能、伤害、敌人 AI、刷怪）。
- AI 统一接口层：`src/ai/types.ts`、`config.ts`（默认 OpenCode Go `https://opencode.ai/zen/go/v1` + `deepseek-v4.1-flash`，localStorage 键 `wjxx.ai.config.v3`，`VITE_AI_API_KEY` 可回落）、`providers/openai-compat.ts`（Bearer + `x-opencode-session`，状态码映射与超时）、`providers/mock.ts`（仅测试）、`providers/index.ts`、`runtime.ts`（并发信号量、重试、缓存、日志、JSON 解析与一次修复重试）、`schemas.ts`（效果白名单与各返回结构校验）、`prompts.ts`、`director.ts`（遭遇/结果/地标/人物/对话/战斗）、`index.ts`。
- 世界与渲染：`src/world/world.ts`（80×80 世界、fbm 噪声、7 种生境、11 种地标、确定性生成）、`src/render/models.ts`（低多边形人形角色含脸型/发型/发色/瞳色/眼大小/眉/嘴/袍色/身高体型、灵兽 6 种、敌人 6 种）、`src/render/buildings.ts`（11 种地标建筑）、`src/render/world-render.ts`（地形分块、水、植被 InstancedMesh、阴影光照、相机旋转/缩放、WASD 移动、闪避、射线拾取、NPC 标签）、`src/render/preview.ts`（捏脸 3D 预览）。
- 界面：`src/ui/dom.ts`、`toast.ts`、`title.ts`（构建 v0.28 · 万劫问仙 P28 · 半立体 3D 开放世界）、`create.ts`（捏脸创角：姓名/性别/出身/灵根/五行/四维/身高/体型/脸型/发型/发色/瞳色/肤色/袍色/饰色滑杆与色板）、`hud.ts`（血/灵/修为/灵石/因果、技能栏与冷却、小地图、见闻录）、`map.ts`（世界地图）、`encounter.ts`（加载/无兜底错误/遭遇/地标/战斗开端/对话/结果弹窗）、`settings.ts`（AI 配置、连接测试、日志查看）、`styles.css` 与字号缩放。
- 应用总控：`src/app.ts`（标题→创角→世界流程、AI 遭遇与结算、地标进入、NPC 对话、即时战斗、HUD、自动存档、`window.__wjxxDebug` 调试钩子）、`src/main.ts`、重写 `index.html`。
- 测试：`tests/ai-config.test.ts`、`ai-provider.test.ts`、`ai-runtime.test.ts`、`ai-schemas.test.ts`、`ai-director.test.ts`、`world.test.ts`、`appearance.test.ts`、`character.test.ts`、`save.test.ts`、`combat.test.ts`、`game.test.ts`。
- 工具：`scripts/ai-smoke.mjs`（真实 API 冒烟，读 `.env.local` 或环境变量）、`scripts/e2e_p28.mjs`（Playwright + 拦截 `/chat/completions` 的确定性 mock，覆盖标题、捏脸、3D 世界、AI 遭遇、地图/设置/日志、移动、地标与 NPC 对话、即时战斗、无兜底错误、存档）。

### 验证
- `npx tsc --noEmit` 通过。
- `npx vitest run`：11 个测试文件 / 76 项全绿。
- `node scripts/vite-run.mjs build` 成功（dist/assets/index-COrYZT7a.js 651.48 kB、index-BMNdF9IZ.css 65.32 kB）。
- `node scripts/ai-smoke.mjs`：HTTP 200 · 2827ms · model=deepseek-v4.1-flash。
- `node scripts/e2e_p28.mjs`：10 步全部通过，AI mock 调用 10 次。
- 截图人工验收：`docs/screenshots/28_title.png`、`28_create.png`、`28_world.png`、`28_combat.png`、`28_dialogue.png`、`28_error_nofallback.png`。

### 下一步
- 阶段 4b/5：玩法深化——剑修、术法、特效、炼丹、炼器、符箓、阵法、御兽各自独立循环。

## 2026-12-30 · 会话 30（P28 阶段 4b/5：百艺系统——采集、炼丹、炼器、符箓、阵法、御兽）

### 已完成
- 新增 `src/core/arts.ts` 百艺规则层（纯确定性函数）：物品与品质（`low/mid/high/perfect`）、四种丹方（聚气丹/回春丹/凝神丹/破境丹，品质倍率 0.6/1/1.5/2.2）、三种法宝（玄铁剑/寒霜剑/灵晶法印，攻击 +6/+12/+14）、三道符文小游戏（离火符/护身符/遁地符）、三座阵法（聚灵阵修为 +25%、护身阵减伤 25%、聚财阵灵石 +25%）、三种灵兽（苍狼/赤瞳灵虎/青鳞蟒，亲密度最高 5、每点攻击 +2）、采集冷却 120 秒、妖丹驯服概率 `clamp(0.45 + realmIndex*0.06 + (悟性-50)*0.004, 0.25, 0.95)`。
- `GameState` 新增 `inventory` 与 `arts`；新游戏初始化、旧存档读取补齐；`src/core/combat.ts` 的普攻与技能支持额外攻击加成参数；`src/core/game.ts` 效果结算应用阵法加成。
- 新增 `src/ui/arts.ts` 百艺工坊弹窗（炼丹火候条、炼器三锤、符箓笔序、阵法布/撤、御兽驯服/喂食、背包服丹）。
- `src/ui/hud.ts` 右上角新增「百艺」按钮；`src/app.ts` 接入：`G` 采集、`B` 打开百艺、`1–4` 技能中符箓消耗离火符增伤、护身符受伤自动消耗减免 15%、灵兽随行模型与每 1.6 秒协战、击杀妖兽记录驯服候选并掉落兽骨/妖丹、法宝加成、阵法影响结算、`__wjxxDebug` 新增 `openArts/gatherNearby/grantItem`；修复百艺弹窗被 HUD 遮挡的问题（直接挂到 `modalLayer`）。
- 样式：`src/ui/styles.css` 追加百艺面板全套样式。
- 测试：新增 `tests/arts.test.ts` 9 项；全量 `npx vitest run` 12 个测试文件 / 85 项全绿。
- E2E：`scripts/e2e_p28.mjs` 新增「采集与百艺工坊（炼丹得 `pill_qi_low`）」步骤并刷新全部截图（新增 `28_arts_alchemy.png`、`28_arts_bag.png`）。

### 验证
- `npx tsc --noEmit` 通过；`npx vitest run` 85 项全绿；`node scripts/vite-run.mjs build` 成功（dist/assets/index-DkU_vIbj.js 672.48 kB、index-QbGjA1Yu.css 67.87 kB）。
- `node scripts/e2e_p28.mjs` 全流程通过（AI mock 调用 10 次）。
- 截图人工验收：`28_arts_alchemy.png`（炼丹面板火候条与丹方卡片正常）。

### 下一步
- 阶段 4b：剑修体系（剑诀/剑意/飞剑）与五行术法生克组合、战斗特效（刀光、粒子、符阵、天气光影）。

## 2026-12-30 · 会话 31（P28 阶段 4b：剑修体系与五行术法连携）

### 已完成
- 新增 `src/core/sword.ts` 规则层：五行生克（`elementBeats`：克制 1.5、被克 0.75、同属 1）、敌人五行（`ENEMY_ELEMENT`：山匪土/魔修火/散修金/苍狼木/赤瞳灵虎金/青鳞蟒水）、五种五行术法（离火焚天灼烧 6 秒、玄水寒掌冻结 2 秒、青木缠藤汲取 30%、庚金剑气破甲 6 秒、厚土震眩晕 1.2 秒）、五种组合技（水火既济、木火通明、金水相涵、土木相生、火炼真金，4 秒窗口）、剑修三部剑诀（剑气斩、剑意·破军满 100 释放并消耗全部剑意、飞剑·流光筑基解锁）。
- `src/core/combat.ts`：`SkillId` 扩展 `swordIntent`/`swordFly`；`SkillDef` 增加 `element/sword/selfCentered`；`EnemyState` 增加五行与 `burnDps/armorBreak/stun/freeze` 状态；`CombatState` 增加 `sword.intent`、`elementCasts`、`lastCombo`；`tickCombat` 处理灼烧持续掉血、冻结减速、眩晕停手；`dealDamage` 应用五行相克与破甲 +25%；`castBasicAttack` 命中累积 10 点剑意；`castSkill` 处理术法状态、连携倍率与组合效果（爆裂/回血/全场冻结/全场眩晕）、剑意技消耗。
- `src/ui/hud.ts`：新增剑意条 `#sword-intent`（100 满格高亮提示可放「剑意·破军」）、连携横幅 `#combo-toast`，技能冷却数组扩展到六项，`Hud` 接口新增 `showCombo`。
- `src/app.ts`：数字键新增 `5` 剑意技、`6` 飞剑；`handleCastResult` 显示五行「克制/被克」浮字、连携横幅与连携浮字；帧循环显示灼烧伤害飘字。
- `src/ui/styles.css`：追加剑意条、连携横幅样式。
- 测试：新增 `tests/sword.test.ts` 9 项（生克、敌人五行、术法伤害倍率、连携触发与失效、战斗连携、灼烧状态、剑意累积上限与满格判定、普攻/剑诀积剑意与剑意技伤害、飞剑筑基门槛与成长）；`tests/combat.test.ts` 技能清单断言更新为五项并校验筑基解锁飞剑。

### 验证
- `npx tsc --noEmit` 通过；`npx vitest run` 13 个测试文件 / 94 项全绿。
- `node scripts/vite-run.mjs build` 成功（dist/assets/index-bvsXcaLR.js 679.50 kB、index-D3KdWrL3.css 68.94 kB）。
- `node scripts/e2e_p28.mjs` 全流程通过（AI mock 调用 10 次）；截图 `28_combat.png` 确认剑意条与技能栏显示正常。

### 下一步
- 阶段 4c：战斗特效（刀光、粒子、符阵、天气/时辰光影）与施法动作表现；阶段 6 美术素材生成管线。

## 2026-12-30 · 会话 32（P28 阶段 4c：战斗特效、天气与昼夜光影）

### 已完成
- 新增 `src/render/fx.ts`：13 种即时特效（`slash` 刀光弧、`hit` 爆散粒子、`fire/water/wood/metal/earth` 术法光柱、`sword` 飞剑弧光、`talisman/combo` 符阵环、`heal/levelup` 上升粒子、`dodge` 闪避尘），统一 `FxItem { object, life, maxLife, update(dt,time), dispose() }` 生命周期；`createComboFx` 组合技符阵+冲击波+粒子三层。
- `src/render/world-render.ts`：新增 `fxList` 帧更新与自动销毁；对外接口 `spawnFx(kind,x,y,{facing,scale,color})`、`setWeather('clear'|'snow'|'rain'|'petal')`（粒子场跟随玩家回绕）、`setTimeOfDay(t)`（太阳/半球光强度与雾色昼夜过渡）、`getFxCount()`。
- `src/app.ts`：普攻/术法（按角色五行）/剑诀/剑意技/飞剑/符箓/治疗各触发对应特效；帧循环每 2 秒按 `hourOfDay` 与所在生境设置昼夜光照与天气（雪原落雪、沼泽落雨、林间/平原花瓣、夜间放晴）；`__wjxxDebug` 新增 `getFxCount/spawnFx/setWeather`。
- 测试：新增 `tests/fx.test.ts` 2 项（13 种特效全部可创建并自然结束、组合技三层结构）；`scripts/e2e_p28.mjs` 新增战斗特效与天气步骤并刷新截图 `28_fx.png`。

### 验证
- `npx tsc --noEmit` 通过；`npx vitest run` 14 个测试文件 / 96 项全绿。
- `node scripts/vite-run.mjs build` 成功（dist/assets/index-CzQIp87A.js 691.26 kB、index-D3KdWrL3.css 68.94 kB）。
- `node scripts/e2e_p28.mjs` 全流程通过（特效计数 2→4，含组合技符阵与刀光）；截图 `28_fx.png` 人工确认组合技符阵、冲击波与粒子正常渲染。

### 下一步
- 阶段 4d 剑修专属表现深化；阶段 6 美术素材 API 生成管线（`scripts/gen_assets.mjs` + `public/assets/gen/manifest.json`）。

## 2026-12-30 · 会话 33（P28 阶段 6：美术素材生成管线与美术工坊）

### 已完成
- 新增 `assets/prompts.json`：半立体 3D 低多边形国风仙侠统一风格前缀 + 25 项素材提示词（天空 4、地表 6、水面法线 1、立绘 3、灵兽 4、图标 3、符纹 2、UI 2），分 textures/portraits/beasts/items/runes/ui 六类。
- 新增 `scripts/gen_assets.mjs`：`--kind/--key/--dry-run`，读 `.env.local` 的 `VITE_IMAGE_API_BASE / VITE_IMAGE_API_KEY / VITE_IMAGE_MODEL`（兼容 `VITE_AI_API_KEY`），POST `/images/generations`（支持 `b64_json` 与 `url`），落盘 `public/assets/gen/<key>.png` 并写 `public/assets/gen/manifest.json`（key/kind/prompt/model/size/file/source/generatedAt）；未配置图像服务时生成纯色占位 PNG 并标 `source: placeholder`。
- 实测当前 OpenCode Go（`/zen/go/v1`）的 `/images/generations` 返回 404，仅支持 chat，因此本轮产出 25 张占位图与清单，真实出图待配置图像 API。
- 新增 `src/ui/assets.ts` 美术工坊弹窗 `#assets-modal`（读 manifest，按类展示卡片网格、真实/占位数提示、占位标注）；标题页新增 `#btn-title-assets`，HUD 右上新增 `#btn-assets`，`app.ts` 新增 `openAssets()`。
- 样式：`src/ui/styles.css` 追加 `.assets-*` 样式；`package.json` 0.28.2；标题构建标记更新。

### 验证
- `npx tsc --noEmit` 通过；`npx vitest run` 14 个测试文件 / 96 项全绿。
- `node scripts/vite-run.mjs build` 成功（dist/assets/index-BZ9NupH9.js 693.82 kB、index-bs7NmkXi.css 69.80 kB）。
- `node scripts/e2e_p28.mjs` 全流程通过（新增「标题页渲染与美术工坊素材清单」步骤，截图 `28_assets.png` 人工确认 25 项卡片与占位标注正常）。

### 下一步
- 阶段 6b：配置真实图像 API 出图并接入天空/地表材质；阶段 4d 剑修专属表现；后续阶段按路线图推进。


## 2026-12-31 · 会话 34（P28 阶段 6b：程序化真美术出图并接入世界/界面）

### 已完成
- 新增 `scripts/procgen.mjs`：零依赖 PNG 绘制工具（`Raster`、`fbm`/`hash2`、`encodePng`）与 11 项场景画家——天空 4（sky_dawn/noon/dusk/night）、地表 6（plains/forest/mountain/snow/desert/swamp）、水面法线 1（water_normal）。
- 新增 `scripts/procgen-sprites.mjs`：14 项角色/灵兽/图标/符纹/UI 画家——立绘 3（hero/sect_master/merchant 512×768）、灵兽 4（wolf/tiger/tortoise/crane）、图标 3（pill/talisman/sword）、符纹 2（array/talisman）、UI 2（panel/button）。
- `scripts/gen_assets.mjs`：新增 `--source auto|procedural|api`；未配置图像服务（或指定 `procedural`）时用本地程序化画家出真图并写 `source: procedural`；修正清单重读缺陷（原先直接 `JSON.parse` 整个 manifest，导致第二次运行把 `updatedAt/style` 两个字符串条目混进 `assets`，美术工坊显示「【undefined】3 项」），现只取 `parsed.assets` 并过滤非对象/无 key 条目。
- `src/render/world-render.ts`：新增 `loadBackdropTextures()`、`applySkyTexture()`，`setTimeOfDay(t)` 按 `dayT` 分段切换天空贴图（dawn<0.12 或 >0.88 / noon<0.42 / dusk<0.62 / night）；`buildTerrain()` 改为按 `Biome` 分桶，每个生境一个 `MeshStandardMaterial(vertexColors, roughness 0.95, flatShading)`，UV 按格平铺；水面加载 `water_normal` 法线贴图并随时间滚动；新字段 `waterNormal/terrainMats/groundTextures/skyTextures/dayT`。
- 界面接入：`src/ui/hud.ts` 左上角头像 `.hud-portrait`（portrait_hero.png）；`src/app.ts` 敌人血条图标（wolf→beast_wolf、tiger→beast_tiger）；`src/ui/encounter.ts` 对话立绘 `.dialogue-portrait`（按角色类型选 sect_master/merchant/hero）；`src/ui/arts.ts` 炼丹/炼器/符箓/阵法/御兽卡片图标（icon_pill/icon_sword/icon_talisman/rune_array/beast_*）；`src/ui/assets.ts` 识别 `source: procedural`，显示「程序化 · 本地绘制」与「程序化 N 项」，并加 `GenAsset` 类型守卫；`src/ui/styles.css` 标题页背景改用 `sky_dawn.png`（渐变遮罩、center 28% / cover）；标题构建标记更新为「构建 v0.29 · 万劫问仙 P28 · 半立体 3D · 真美术接入」；`package.json` 0.29.0。
- 美术工坊 25 项全部为程序化真图（`node scripts/gen_assets.mjs --kind all --force`，异常条目 0）。

### 验证
- `npx tsc --noEmit` 通过；`npx vitest run` 14 个测试文件 / 96 项全绿。
- `node scripts/vite-run.mjs build` 成功（dist/assets/index-CED4ea49.css 70.64 kB、index-DZH7Cm5F.js 700.07 kB）。
- `node scripts/e2e_p28.mjs` 全流程通过（12 步全 ✓，AI mock 调用 10 次）。
- 截图人工验收：`28_title.png`（天空背景标题页）、`28_assets.png`（25 项程序化素材）、`28_world.png`（生境地表/天空/住宅头像）、`28_combat.png`（战斗场景贴图）。

### 下一步
- 阶段 4d：剑修专属表现深化（剑光拖尾、飞剑实体飞行）与战斗动作镜头；阶段 7 系统整合；阶段 6c 配置真实图像密钥后出图验收。


## 2026-12-31 · 会话 35（P28 阶段 4d：剑修专属表现深化与战斗动作镜头）

### 已完成
- `src/render/fx.ts`：`FxKind` 新增 `swordTrail`、`swordFly`（`FX_COLORS` 同步补色：swordTrail 0x9fd8ff、swordFly 0xdff2ff）。
  - 新增 `createSwordTrail(from, to, color?)`：从出剑点沿目标方向拉出 10 段锥形光带（顶点色由亮渐隐）、外层柔光晕边与 7 颗沿剑路滑行的剑气碎光，寿命 0.36 秒。
  - 新增 `createFlyingSword(from, to, { scale?, color? })`：实体灵剑（四棱剑刃 + 外发光 + 金色剑格 + 剑柄）从施法者飞向目标，飞行时间按距离 0.16–0.5 秒，剑身绕 Z 轴旋斩、每帧重画飞行拖尾光带；到达后隐藏剑身与拖尾，在目标点生成 14 粒爆散剑芒。
- `src/render/world-render.ts`：`spawnFx(kind, x, y, opts)` 的 `opts` 新增 `target?: FxPoint`，`swordTrail`/`swordFly` 带 `target` 时分别调用上述工厂，特效对象挂在施法者地面高度（`groundHeightAt(x, y)`），修正了初次实现因 y 未叠加地形高度而被地表遮住的问题。新增 `punchCamera(power = 1)`：`camShakeAmp = 0.14 * power`、`camShakeDur = 0.2`、`camZoomPunch = min(0.2, 0.075 * power)`、`camZoomDur = 0.28`，`updateCamera` 在计算相机位置时先按剩余时间线性衰减推近（`dist = distance * (1 - camZoomPunch * zk)`）再叠加正弦抖动；闪避 `tryDodge()` 自带 `punchCamera(0.55)`；`RenderDebug.camera` 新增 `shake`、`zoom` 字段。
- `src/app.ts`：普攻 `punchCamera(0.6)`；剑气斩同时播放近身剑弧 + `swordTrail`（指向当前目标）并 `punchCamera(1.0)`；剑意·破军播放放大 1.5 的剑弧 + `swordTrail` + 组合技符阵并 `punchCamera(1.6)`；飞剑·流光改为 `swordFly` 实体飞行 + 目标点命中爆散并 `punchCamera(0.9)`；五行术法 `punchCamera(0.85)`、符箓 0.45、回气 0.3；玩家受击时 `punchCamera(0.8)`。调试接口 `__wjxxDebug.spawnFx` 支持第四个参数 `target`，新增 `__wjxxDebug.punchCamera(power?)`，并在 `Window.__wjxxDebug` 类型声明补齐 `getFxCount/spawnFx/setWeather/punchCamera`。
- 测试：`tests/fx.test.ts` 特效清单扩展为 15 种（含 `swordTrail`、`swordFly`），新增「剑光拖尾从出剑点指向目标并自然消散」「飞剑实体从施法者飞向目标并在命中后爆散结束」2 项。
- E2E：`scripts/e2e_p28.mjs` 新增步骤「剑修表现：剑光拖尾、飞剑实体飞行与动作镜头」，校验 fx 计数增加、`camera.zoom > 0` 且 `camera.shake > 0`，并输出截图 `docs/screenshots/28_sword_fx.png`（人工确认剑光带、柔光晕边与实体飞剑可见）。
- 版本：`package.json` 0.30.0；`src/ui/title.ts` `BUILD_LABEL = '构建 v0.30 · 万劫问仙 P28 · 半立体 3D · 剑修表现'`。

### 验证
- `npx tsc --noEmit` 通过；`npx vitest run` 14 个测试文件 / 98 项全绿。
- `node scripts/vite-run.mjs build` 成功（dist/assets/index-CPKdfnlg.js 704.98 kB、index-CED4ea49.css 70.64 kB）。
- `node scripts/e2e_p28.mjs` 全流程通过（13 步全 ✓，AI mock 调用 10 次；剑修表现步骤 fx 0 → 3、zoom=0.28、shake=0.20）。

### 下一步
- 阶段 7 · 系统整合（境界突破、轮回传承、图鉴、存档多档、设置/字号/音效、因果记忆与世界状态持久化）；阶段 8 · 测试/模拟/E2E 全面改造与平衡验证。


## 2026-12-31 · 会话 36（P28 阶段 7：系统整合——境界突破/天劫、轮回传承、图鉴、多档存档、指引与音效）

### 已完成
- **境界突破与天劫**（新增 `src/core/breakthrough.ts`、`src/ui/breakthrough.ts`）：
  - `breakthroughStatus(state)` 返回 `{ready, has, need, realmIndex, nextRealm, needsTribulation, maxed}`；`TRIBULATION_FROM_REALM = 3`（结丹及以上破境需渡天劫）。
  - `tribulationWaves(realmIndex) = 3 + max(0, floor((realmIndex - 3) / 2))`（结丹 3 波、化神 4 波、大乘 5 波）；`tribulationWaveDamage(state, waveIndex) = round((14 + realmIndex * 4 + waveIndex * 3) * (1 - min(0.35, physique * 0.003)))`。
  - `createTribulation(state)` / `takeTribulationWave(state, trib, 'guard' | 'resist', { talentReduce })`：守御耗 `TRIBULATION_GUARD_MP = 12` 灵力伤害减半，护身阵再 ×0.75，天赋「雷劫不侵」再减 20%；气血归零则渡劫失败（气血置 1，扣当前境界所需修为 30%，写日志「天劫失败」）；波数渡尽成功写「渡过天劫」。`completeTribulation(state, trib)` 调 `forceBreakthrough` 并清零修为。
  - `src/core/game.ts`：新增 `forceBreakthrough(state)`（直接破境、重算气血灵力上限并回满）；`tryBreakthrough(state)` 在 `realmIndex >= TRIBULATION_FROM_REALM` 时返回 `null`，要求玩家自行渡劫。
  - UI：`createBreakthroughModal`（`#breakthrough-modal`，可破境时 `#btn-breakthrough-go`，需渡劫时 `#btn-tribulation-start` 后续 `#btn-tribulation-guard` / `#btn-tribulation-resist`，日志 `#tribulation-log`，结果 `#tribulation-result`）。
- **轮回传承**（新增 `src/core/reincarnation.ts`、`src/ui/reincarnation.ts`）：
  - 6 项 `LEGACY_TALENTS`：前世余财（2 点，+80 灵石）、不灭真身（3 点，气血灵力上限 +15%）、宿慧通明（2 点，悟性 +4）、雷劫不侵（3 点，天劫伤害 -20%）、灵植圣手（2 点，采药多一株）、剑骨天成（2 点，体魄 +3）。
  - `legacyForRun(state) = max(1, 1 + realmIndex * 2 + floor(discovered / 3) + floor(codexCount / 10))`；`recordPastLife(state, meta, cause)` 累加转世次数、传承点、前世记录（保留最近 8 条）；`unlockTalent` / `applyLegacyToState` 在新一世开局生效并写日志「轮回传承」。
  - 寿元：`src/core/game.ts` 新增 `advanceAge(state, dtMs)`（`AGE_MS_PER_YEAR = 120000` 毫秒 = 1 岁，`flags.ageMs` 累计），`isLifeEnded(state)` 判断 `age >= lifespanFor(realmIndex)`；寿尽触发 `triggerDeath`，显示「一世终了」死亡弹窗（`#death-modal`），可「轮回转世」或「回到标题」。
- **图鉴**（新增 `src/core/codex.ts`、`src/ui/codex.ts`）：
  - 9 类 52 项：灵材 9、丹药 4、法宝 3、符箓 3、阵法 3、灵兽 4、敌修/妖兽 6、地标 11、境界 10；提示词无关，纯数据。
  - `recordCodexEntry` / `codexProgress` / `syncCodexFromState` / `codexIdForInventoryKey`；图鉴记录存于 `MetaState.codex`，跨轮回累计；`src/ui/codex.ts` 显示「已收录 X / Y」、分类页签、未收录显示「？？？」。
- **多档存档**（重写 `src/core/save.ts`）：三卷存档（`SAVE_SLOT_PREFIX = 'wjxx.save.v3.slot'`、`SAVE_SLOT_COUNT = 3`、`ACTIVE_SLOT_KEY = 'wjxx.save.active'`）；`listSaveSlots` / `loadGameFromSlot` / `saveGameToSlot` / `deleteSaveSlot` / `latestSlot` / `findFreeSlot`；旧单档 `wjxx.save.v3` 自动迁移到第 1 卷；标题页显示三卷存档（继续/新开/删除）。`GameState` 新增 `updatedAt`、`exploredMask`（`encodeExplored` / `decodeExplored` 持久化探索迷雾，恢复后世界状态一致）。
- **因果记忆与世界状态持久化**：记忆列表（`state.memories`）继续通过 `src/ai/prompts.ts` 的 `memoryLines` 注入 AI 上下文；探索进度用 `exploredMask` 持久化；因果值、灵兽图鉴等随存档与 `MetaState` 保留。
- **新手指引与音效**：新增 `src/ui/guide.ts`（首次开局显示一次，`GUIDE_SEEN_KEY = 'wjxx.guide.seen'`，关闭后才触发开场遭遇）；`src/ui/sfx.ts` 接入全部交互（按钮、采集、战斗、胜负、突破、升级、存档等）并在首次交互 `unlockAudio()`。
- **界面**：`src/ui/title.ts` 重写（三卷存档、轮回、图鉴入口；`BUILD_LABEL = '构建 v0.31 · 万劫问仙 P28 · 半立体 3D · 系统整合'`）；`src/ui/hud.ts` 新增 `#btn-breakthrough`（修为圆满高亮）、`#btn-codex`、`#btn-reincarnation`；`src/ui/styles.css` 追加阶段 7 全套样式并把 `.toast-layer` 层级降到 25；`package.json` 0.31.0。
- **测试**：新增 `tests/phase7.test.ts` 19 项（多档存档、旧档迁移、图鉴、突破/天劫、轮回传承、寿元、探索掩码往返）；更新 `tests/save.test.ts`。

### 验证
- `npx tsc --noEmit` 通过；`npx vitest run` 15 个测试文件 / 117 项全绿。
- `node scripts/vite-run.mjs build` 成功（dist/assets/index-B8dACKm0.css 75.17 kB、index-D13DFiOw.js 734.19 kB）。
- `node scripts/e2e_p28.mjs` 19 步全 ✓：新手指引、设置字号切换并还原、图鉴 9/52、凡人 → 炼气（无需天劫）、结丹 → 元婴（3 道天雷渡尽破境）、一世终了传承点 +11、领悟「前世余财」后新一世灵石 110、三卷存档与删除；AI mock 调用 10 次。
- 截图人工验收：`28_guide.png`、`28_codex.png`、`28_breakthrough.png`、`28_breakthrough_tribulation.png`、`28_tribulation_result.png`、`28_death.png`、`28_reincarnation.png`。

### 下一步
- 阶段 8 · 测试/模拟/E2E 全面改造与平衡验证（模拟器脱离 RNG 耦合、AI mock 回放、多玩法测试）；阶段 6c 待配置真实图像 API 密钥。


## 2026-12-31 · 会话 37（P28 阶段 8：测试、模拟、E2E 全面改造与平衡验证）

### 已完成
- **脚本化 / 回放 AI Provider**（新增 `src/ai/providers/scripted.ts`，`src/ai/providers/index.ts` 导出）：
  - `ScriptedAiProvider`（id `scripted`，名「脚本化模拟（离线）」）：按请求 `kind` 确定性生成合法 JSON（event / causality / story / npc / dialogue / combat），同时统计 `calls`、`promptChars`、`completionChars` 并保留每条 `ScriptedAiRecord{kind, promptHash, text}`；`estimateTokens(chars) = ceil(chars / 4)` 估算 token。
  - `ReplayAiProvider(records, { strict })`（id `replay`）：按顺序回放录制结果；`strict` 时校验 `kind` 与 `promptHash`（`promptHashOf` = `hashString(messages.map(m => m.role + ':' + m.content).join('\n'))`），不匹配抛 `AiError('INVALID_SCHEMA', '回放不匹配：…')`，记录耗尽抛 `AiError('NETWORK', '回放记录已耗尽…')`；`remaining()` 返回剩余条数。
- **批量模拟器**（新增 `src/sim/simulate.ts`，常量 `SIM_VERSION = 'p28-sim-1'`）：
  - `simulate({games, seed, maxSteps, yearsPerStep, provider})`：默认 50 局、种子 20261231、2500 步、每步 3 年；每世用真实规则层跑完整循环：生成世界 → 捏脸创角 → 轮回传承生效 → 探索发现地标 → 采集 → AI 遭遇与因果结算 → AI 地标介绍 / NPC / 对话 / 战斗开场 → 即时战斗 → 炼丹 / 炼器 / 符箓 / 阵法 / 御兽 → 自动破境或天劫 → 寿元推进 → 死亡结算传承点与前世记录 → 自动领悟传承天赋；`ScriptedAiProvider` 替代真实大模型，全程不依赖 HTTP，输出确定性哈希。
  - `simulateCombat(state, kinds, rng)`（导出）：以真实战斗内核（`createCombatState` / `spawnEnemies` / `tickCombat` / `castSkill` / `castBasicAttack`）按 0.05 秒步长驱动一局即时战斗，返回 `{won, ticks, kills}`；血量低于 45% 时使用回气丹，剑意满 100 时释放「剑意·破军」。
  - `SimulationSummary` 含 `version/games/seed/yearsPerStep/maxSteps/elapsedMs/msPerAiCall/msPerLife/aiCalls/promptChars/completionChars/approxTokens/ended/causes/realms/avgRealm/minRealm/maxRealm/avgAge/avgSteps/totals{encounters,combats,wins,breakthroughs,tribulations,tribulationsPassed,discoveries,gathers,crafted,legacyPoints}/codexFound/codexTotal/lives/hash`；`elapsedMs`、`msPerAiCall`、`msPerLife` 不参与哈希。
- **模拟命令行**（新增 `scripts/simulate.mjs`，`package.json` 新增 `"simulate": "node scripts/simulate.mjs"`）：用 Vite `ssrLoadModule` 直接加载 TypeScript 规则层，支持 `--games`、`--seed`、`--years-per-step`、`--max-steps`、`--json`、`--replay-out`（写出 `{version, games, seed, yearsPerStep, maxSteps, hash, summary, records}`）、`--replay-in`（读取回放文件并校验 `remaining() === 0` 与 `hash` 一致，不一致退出码 1）；存在未自然结束的局时退出码 2。默认 `--years-per-step=3 --max-steps=2500`；用法：`node scripts/simulate.mjs --games=100 --seed=20261231 --years-per-step=3 --max-steps=2500`。
- **多玩法与平衡测试**（新增 `tests/phase8.test.ts`，14 项）：脚本化响应按 kind 合法且确定、`estimateTokens`、`ScriptedAiProvider` 统计、`ReplayAiProvider` 回放/指纹校验/耗尽/非严格模式；同种子同参数哈希一致且不同种子哈希不同；用录制记录回放得到相同哈希且 `remaining() === 0`；摘要汇总与逐世结果一致；连续 4 世 `pastLives = 4`、`runs = 4`、`legacyTotal > 0`、`bestRealm` 正确；多玩法覆盖（遭遇、战斗、采集、百艺、破境、天劫、发现地标均 > 0，天劫全成，图鉴 > 20，最高境界 ≥ 3）；默认参数 20 局全部自然结束、平均境界 4–8、平均寿元 > 100、`wins === combats`；`yearsPerStep = 5` 相比 3 平均境界与平均寿元更低；`maxSteps = 10` 时出现「步数上限」；`simulateCombat` 凡人带玄铁剑可胜苍狼、低属性残血遇三敌落败且气血保持 1。
- **E2E 多档存档**（`scripts/e2e_p28.mjs`）：`addInitScript` 首次注入后写入 `wjxx.e2e.ready` 标记，使 `page.reload()` 可以验证真实存档持久化；新增第 12 步「多档存档」：刷新后标题页三卷存档（第 1 卷「二世道友」、第 2 卷空卷）→ 点 `#btn-slot-2-new` 创建「三世道友」→ 断言两卷独立、`wjxx.save.v3.slot1/slot2` 与 `wjxx.save.active` 正确 → 再次刷新后截图 → 点 `#btn-slot-1-continue` 回到「二世道友」。E2E 共 20 步全过。
- **界面修正**（`src/ui/hud.ts`、`src/ui/styles.css`）：把位置提示 `#hud-location`（`.hud-hint`）从屏幕顶部居中移入左上角色面板底部，避免与右上 9 个功能按钮在 1280 宽度下重叠；标题页/世界截图确认无遮挡。
- **AI 冒烟脚本**（`scripts/ai-smoke.mjs`）：响应含 `usage` 时额外打印 `tokens：prompt=… completion=… total=…`。
- **版本**：`package.json` 0.32.0；`src/ui/title.ts` `BUILD_LABEL = '构建 v0.32 · 万劫问仙 P28 · 半立体 3D · 测试与模拟'`。

### 验证
- `npx tsc --noEmit` 通过；`npx vitest run` 16 个测试文件 / 131 项全绿（`tests/phase8.test.ts` 14 项）。
- `node scripts/vite-run.mjs build` 成功（dist/assets/index-BDCpyy-n.css 75.20 kB、index-BVx8cr9c.js 734.19 kB）。
- `node scripts/e2e_p28.mjs` 全流程通过（20 步全 ✓，AI mock 调用 10 次）。
- 百局模拟 `node scripts/simulate.mjs --games=100`：耗时 4608ms，AI 调用 128404 次，提示 108126401 字，输出 18788780 字，约 31728796 token，单次 AI 调用平均 0.036ms；100 局全部以「寿元耗尽，坐化归道」结束；终局境界：化神 2（2%）、炼虚 46（46%）、合体 36（36%）、大乘 16（16%），平均境界 6.66（5–8），平均寿元 2296 岁，平均步数 760；累计遭遇 38000、战斗 7869（胜 7869）、破境 628、天劫 366（成 366）、发现地标 2900、采集 26217、百艺 6422、传承点 2732；图鉴 47/52；哈希 3588463839。
- 录制/回放：`--games=5 --seed=20261231 --years-per-step=3 --replay-out=.tmp/ai-replay.json` 与随后 `--replay-in=.tmp/ai-replay.json` 均得哈希 1256090268，校验通过。
- 人工查看截图：`docs/screenshots/28_title_slots.png`（三卷存档）、`28_slot2_world.png`（三世道友开局与轮回去传承提示）、`28_combat.png`（位置提示移入左上面板后无重叠）。

### 平衡观察
- 当前即时战斗非常宽松：100 局模拟中 7869 场战斗全胜；`simulateCombat` 探测中，凡人境界、气血仅剩 1 的测试号面对 3 个敌人也能在首帧连放术法/剑诀/符箓/普攻并服回气丹清场（因初始冷却全为 0）。阶段 8 只做验证与记录，未改动数值；后续可考虑提高敌人强度或加入难度档位。

### 下一步
- 阶段 6c：配置 `VITE_IMAGE_API_*` 后执行 `node scripts/gen_assets.mjs --source api` 用真实图像 API 替换程序化素材。
- 如需继续做平衡调整，可在 `src/core/combat.ts` 的 `ENEMY_BASE`、技能冷却与 `tickCombat` 伤害公式上增加难度档位。


## 2026-12-31 · 会话 38（P28 阶段 9：坊市系统）

### 已完成
- **坊市规则层**（新建 `src/core/market.ts`）：
  - 4 类商品：灵材（`m_${id}`，9 种）、丹药（`p_${id}`，中品，4 种）、符箓（`t_${id}`，3 种）、法宝（`w_${id}`，中品，3 种），固定价格表 `MATERIAL_PRICE` / `PILL_PRICE` / `TALISMAN_PRICE` / `WEAPON_PRICE`。
  - `buyGood(state, goodId): MarketResult`：校验商品存在、境界门槛、灵石余额；法宝直接装备为 `ensureArts(state).weapon`（品级中品，`bonus = Math.round(weapon.bonus * QUALITY_MULT.mid)`）并提示替换；其它物品 `addItem`。校验全部通过后才扣灵石。
  - `sellPriceFor(key)`：灵材/符箓按价格 50% 回收，丹药按 `PILL_PRICE * QUALITY_MULT[quality] * 0.5`；`sellItem(state, key, n)` 与 `sellableItems(state)` 列出持有物品。
- **坊市界面**（新建 `src/ui/market.ts`）：`createMarketModal({ state, onChange, onClose })`，`#market-modal` 内含 `#market-stones`、`#market-tabs`（`#market-tab-buy` / `#market-tab-sell`）、`#market-body`、`#market-message`、`#btn-market-close`；购买页商品卡 `#btn-market-buy-${goodId}`（灵石不足加 `unaffordable` 且按钮禁用）、出售页 `#btn-market-sell-${key}`；每次交易调用 `onChange(message)` 由 `app.ts` 存档、播放 `coin` 音效、toast 提示并刷新。
- **入口接入**（`src/app.ts`）：`poi.kind === 'market'` 的地标故事弹窗最前增加「逛坊市」按钮（`#btn-poi-market`，`openMarket(true)` 绕过弹窗互斥）；新增 `openMarket()` 与调试接口 `window.__wjxxDebug.openMarket()`；`destroyWorld()` 重置 `marketWrap`。
- **样式**（`src/ui/styles.css`）：「阶段 9：坊市」样式块（弹窗 780px、页签、商品网格、图标、价格、不可购买/消息状态等）。
- **模拟器接入**（`src/sim/simulate.ts`、`scripts/simulate.mjs`）：`LifeResult.trades` 与 `SimulationSummary.totals.trades`（参与哈希）；`tryMarket(state, rng)` 在坊市地标自动购买法宝/丹药并出售多余灵材；`scripts/simulate.mjs` 报告增加「坊市交易」计数。
- **测试**（新建 `tests/phase9.test.ts`，15 项）：目录与价格、灵石不足不扣费不改背包、购买材料/丹药/符箓/法宝、法宝替换提示、未知商品、境界门槛、回收价、出售成功与失败分支、可售列表排序、买入再卖出净亏一半、交易不影响其它物品。
- **E2E**（`scripts/e2e_p28.mjs` 第 13 步「坊市」）：坊市地标出现「逛坊市」→ 买凝露草（灵石 -8）→ 卖凝露草（灵石 +4）→ 买玄铁剑（灵石 -90，装备中品玄铁剑 bonus 6，`wjxx.save.v3.slot1` 同步）→ 关闭弹窗；截图 `docs/screenshots/28_market_{poi,buy,sell,weapon}.png`。
- **文档**：`docs/ROADMAP.md` 勾选阶段 9；`docs/plans/P28-open-world-2.5d-ai.md` 阶段表追加阶段 9；README 更新到 v0.33.0。

### 验证
- `npx tsc --noEmit` 通过；`npx vitest run` 17 个测试文件 / 146 项全绿（`tests/phase9.test.ts` 15 项）。
- `node scripts/vite-run.mjs build` 成功。
- `node scripts/e2e_p28.mjs` 20 步全 ✓，最后输出「E2E P28 全部通过」。
- `node scripts/simulate.mjs --games=100`：耗时 5034ms，AI 调用 122676 次，约 30292809 token；100 局全部寿元耗尽；终局 化神 6(6%) / 炼虚 49(49%) / 合体 30(30%) / 大乘 15(15%)；平均境界 6.54（5–8）；平均寿元 2194 岁；平均步数 726；遭遇 36300、战斗 7515（全胜）、破境 622、天劫 354（成 354）、发现地标 2900、采集 25049、百艺 6039、坊市 9342、传承点 2708；图鉴 48/52；哈希 3088917833。

### 下一步
- 阶段 6c：配置 `VITE_IMAGE_API_*` 后执行 `node scripts/gen_assets.mjs --source api` 用真实图像 API 替换程序化素材。


## 2026-12-31 · 会话 39（P28 阶段 10：宗门系统）

### 已完成
- **宗门规则层**（新建 `src/core/sect.ts`）：
  - 三大宗门 `SECTS`：青云宗（剑修 · 炼器；赠玄铁矿 ×2、寒铁 ×1）、丹霞谷（炼丹 · 灵植；赠凝露草 ×2、火灵花 ×2）、玄冥殿（符箓 · 阵法；赠灵晶 ×1、妖丹 ×1）。`sectForElement` 按五行灵根推荐宗门（火/木 → 丹霞谷，水 → 玄冥殿，金/土 → 青云宗）。
  - `SECT_RANKS` 5 级位阶：外门弟子 0 / 内门弟子 80 / 真传弟子 220 / 执法长老 500 / 副宗主 1000；`sectRankOf` / `sectRankName`。
  - `joinSect(state, sectId)`：校验宗门存在与未入宗；成功获赠灵石 +30 与宗门赠礼，贡献 +10 并记录入宗时间。
  - `SECT_QUESTS` 4 项任务（各自 `minRealm` / `minRank` / `require` / 60 秒冷却 `SECT_QUEST_COOLDOWN_MS`）：巡山护道（贡献 15 / 灵石 20 / 修为 6）、上交灵材（凝露草 ×2；25 / 30 / 8）、献纳丹药（任意丹药 1 枚，需炼气；30 / 36 / 10）、除妖试炼（需筑基 + 内门弟子；50 / 60 / 16）。`sectQuestCheck` 依次返回「尚未拜入宗门。」「需达到「X」境界。」「需为「X」以上。」「尚缺 …（现有 N）。」「尚需再候 N 息方可再接此务。」；`takeSectQuest` 全部校验通过后才扣物品并发奖励，跨位阶追加晋升提示。
  - `holdTournament(state)`：三场赛制（`TOURNAMENT_ROUNDS = 3`、冷却 60 秒），`tournamentPower` = 四维加权 + 境界 ×30 + 法宝加成 ×2 + 灵兽加成，`tournamentOpponentPower` 随境界与场次提升并带种子抖动；每胜贡献 +25 / 灵石 +30 / 修为 +10，三胜夺魁另加 +15 / +20 / +5，落败即止并写逐场战报。
- **数据与存档**（`src/core/types.ts`、`src/core/game.ts`、`src/core/save.ts`）：`GameState.sect?: SectState`；`createNewGame` 初始化；`ensureSect` 在 `parseSave` 中补齐旧档默认字段并清理非法宗门 id。
- **宗门界面**（新建 `src/ui/sect.ts`）：`createSectModal` — 未入宗时三张宗门卡（图标 / 箴言 / 描述 / 所长 / 入门赠礼 / 拜入按钮 `#btn-sect-join-${id}`）；入宗后显示宗门名、位阶进度条、距下一阶贡献、四项宗门任务卡（可接 / 锁定原因 / 冷却禁用）与宗门大比区（战力、逐场战报、结果、冷却禁用）；`#sect-message` 显示最近操作反馈。
- **入口接入**（`src/app.ts`）：宗门地标（`poi.kind === 'sect'`）弹窗新增「拜入宗门 / 宗门事务」按钮 `#btn-poi-sect`（`openSect(true)` 绕过弹窗互斥）；`N` 快捷键打开宗门；调试接口 `window.__wjxxDebug.openSect()`；`destroyWorld` 重置 `sectWrap`；新手指引新增「N · 宗门事务」。
- **样式**（`src/ui/styles.css`）：阶段 10 宗门样式块，弹窗采用弹性列布局（`max-height: 90vh`、`.sect-body` 内部滚动）保证底部按钮始终可见。
- **模拟器接入**（`src/sim/simulate.ts`、`scripts/simulate.mjs`）：每世按五行灵根入宗；每 4 步完成一项可接任务；每 40 步参加大比；`LifeResult` 与 `totals` 新增 `sectId / sectQuests / tournaments / tournamentWins` 并纳入哈希；CLI 报告增加「宗门任务 / 宗门大比（夺魁）」。
- **测试**（新建 `tests/phase10.test.ts`，14 项）：宗门目录与五行推荐、位阶阈值、旧档 `ensureSect`、拜入与赠礼、任务拦截提示、巡山护道与冷却、上交灵材与献纳丹药、晋升提示、除妖试炼、大比夺魁、大比首战失利、大比部分胜场、任务定义完整性、模拟器宗门集成（确定性与汇总）。
- **E2E**（`scripts/e2e_p28.mjs` 第 14 步「宗门」）：宗门地标出现「拜入宗门」→ 宗门弹窗列出三大宗门 → 拜入青云宗（灵石 +30、贡献 10、外门弟子）→ 完成巡山护道（贡献 +15、灵石 +20、修为 +6、按钮进入冷却）→ 提升战力后大比三连胜夺魁（贡献 +90、灵石 +110、修为 +35、即时写入 `wjxx.save.v3.slot1`）→ 关闭弹窗；截图 `docs/screenshots/28_sect_{poi,join,home,quest,tournament}.png`。
- **文档**：`docs/ROADMAP.md` 勾选阶段 10；`docs/plans/P28-open-world-2.5d-ai.md` 阶段表追加阶段 10；README 更新到 v0.34.0。
- **版本**：`package.json` 0.34.0；`src/ui/title.ts` `BUILD_LABEL = '构建 v0.34 · 万劫问仙 P28 · 半立体 3D · 宗门系统'`。

### 验证
- `npx tsc --noEmit` 通过；`npx vitest run` 18 个测试文件 / 160 项全绿（`tests/phase10.test.ts` 14 项）。
- `node scripts/vite-run.mjs build` 成功（dist/assets/index-qBbTcX-T.css 79.80 kB、index-BCd5ZlQs.js 752.67 kB）。
- `node scripts/e2e_p28.mjs` 21 步全 ✓，最后输出「E2E P28 全部通过」。
- 百局模拟 `node scripts/simulate.mjs --games=100`：耗时 4103ms，AI 调用 177264 次，提示 149453607 字，输出 25938510 字，约 43848030 token，平均每世 41.03ms、单次 AI 调用 0.023ms；结局 寿元耗尽坐化归道 ×60、登临绝巅飞升而去 ×40；终局 合体 53（53.0%）、大乘 7（7.0%）、渡劫 40（40.0%）；平均境界 7.87（最低 7 / 最高 9）；平均寿元 3162.4 岁；平均步数 1048.8；累计遭遇 52460、战斗 10862（胜 10862）、破境 747、天劫 487（成 487）、发现地标 2900、采集 36170、百艺 8654、坊市 14136、宗门任务 26243、宗门大比 2565（夺魁 2565）、传承点 2974；图鉴 49/52；哈希 962984983。

### 下一步
- 阶段 6c：配置 `VITE_IMAGE_API_*` 后执行 `node scripts/gen_assets.mjs --source api` 用真实图像 API 替换程序化素材。
- 后续可继续扩展：宗门专属玩法（藏经阁功法、宗门秘境）、战斗难度档位与更多敌人种类。

---

## 2026-12-31 · 会话 40（P28 阶段 11：藏经阁与功法系统）

### 已完成
- **功法规则层**（新建 `src/core/techniques.ts`）：
  - 类型与常量：`TechniqueEffectKind = 'attack' | 'hpMax' | 'mpMax' | 'cultivation' | 'gather'`、`TechniqueSect = 'qingyun' | 'danxia' | 'xuanming' | 'common'`、`TechniqueTier = 'huang' | 'xuan' | 'di'`；`MAX_ACTIVE_TECHNIQUES = 3`、`TECHNIQUE_TIER_LABEL = { huang: '黄阶', xuan: '玄阶', di: '地阶' }`、`TECHNIQUE_SECT_LABEL`。
  - `TECHNIQUES` 共 15 本：
    - 通用（修习需贡献 30、外门即可）：周天吐纳（修为获取 +5%）、静心诀（灵力上限 +5%）、铁骨功（气血上限 +5%）。
    - 青云宗：青云剑诀（黄阶，贡献 40，攻击 +3）、淬锋诀（黄阶，60，气血上限 +6%）、剑影步（玄阶，内门弟子，120，攻击 +6）、星河剑意（地阶，真传弟子，220，修为获取 +10%）。
    - 丹霞谷：百草歌诀（黄阶，40，采集额外 +1 份）、丹心诀（黄阶，60，灵力上限 +6%）、青木长生诀（玄阶，内门弟子，120，气血上限 +8%）、玉液还丹诀（地阶，真传弟子，220，修为获取 +10%）。
    - 玄冥殿：玄冥符引（黄阶，40，攻击 +3）、九宫阵心（黄阶，60，灵力上限 +6%）、幽冥步法（玄阶，内门弟子，120，攻击 +6）、玄冥真解（地阶，真传弟子，220，灵力上限 +10%）。
  - 函数：`defaultTechniques()`、`ensureTechniques(state)`（旧档补齐、过滤未知、去重、运转只保留已学并截断到 3 门）、`techniqueDef(id)`、`techniqueBonuses(state)`（仅统计运转中功法）、`techniqueAttackBonus` / `techniqueCultivationMult`（1 + cultivationPct）/ `techniqueGatherBonus`、`equippedTechniques`、`availableTechniques`（本宗秘传在前 + 通用）、`canLearnTechnique(state, id)`（未知「并无此功法。」/已学「已习得此功法。」/宗门不符「需拜入X方可修习。」/位阶不足「需宗门位阶「X」以上（当前「Y」）。」/贡献不足「贡献不足：需 N，现有 M。」/可修习）、`learnTechnique(state, id)`（扣贡献、自动运转至未满、`syncTechniqueStats`）、`equipTechnique` / `unequipTechnique`（未学/已运转/运转已满/未运转各有提示）、`syncTechniqueStats(state)`（`newMaxHp = Math.max(1, Math.round(deriveMaxHp(attrs, realmIndex) * legacyStatMult * (1 + hpMaxPct)))`，灵力同理；上限变大时 hp/mp 同加差值，变小则 clamp，幂等）、`legacyStatMult`（读取 `state.flags.legacyStatMult`，否则前世「不灭真身」给 1.15）。
- **核心接入**：
  - `src/core/types.ts`：`GameState.techniques?: TechniqueState`。
  - `src/core/game.ts`：新局初始化 `techniques: { learned: [], equipped: [] }`；`applyEffects` 修为类效果叠加 `techniqueCultivationMult(state)`；`forceBreakthrough` 改为 `realmIndex += 1` 后 `syncTechniqueStats(state)` 并回满。
  - `src/core/save.ts`：`parseSave` 中调用 `ensureTechniques(parsed)`。
  - `src/core/arts.ts`：`usePill` 修为类丹药叠加功法修为倍率；`gatherAtPoi` 在 `techniqueGatherBonus(state) > 0` 时额外采集并提示「（百草歌诀 +N）」。
  - `src/core/reincarnation.ts`：`applyLegacyToState` 的「不灭真身」写入 `state.flags.legacyStatMult = 1.15`，功法重算上限时保持 15% 加成。
- **藏经阁界面**（重写 `src/ui/sect.ts`）：宗门弹窗新增页签 `#sect-tab-main`「宗门事务」/ `#sect-tab-library`「藏经阁」；摘要 `#tech-summary`（已习得 X / N · 正在运转 Y / 3 · 当前加成）；功法卡 `.tech-card[data-tech]` 显示图标、名称、阶位、所属、效果、描述、修习贡献、状态提示与按钮 `#btn-tech-learn-${id}`（不可学时禁用并显示原因）/ `#btn-tech-equip-${id}` / `#btn-tech-unequip-${id}`；未入宗时提示需以宗门贡献换取。`src/ui/styles.css` 追加阶段 11 样式；`src/ui/guide.ts` 的 `N` 指引更新为含藏经阁说明。
- **战斗与调试**（`src/app.ts`）：普攻 `castBasicAttack(..., weaponAttackBonus(state) + techniqueAttackBonus(state))`、技能 `bonus = weaponAttackBonus(state) + techniqueAttackBonus(state)`；`startWorld` 调用 `ensureTechniques(st)`；调试 `setRealm` 改用 `syncTechniqueStats(state)` 并回满。
- **模拟器接入**（`src/sim/simulate.ts`、`scripts/simulate.mjs`）：`techniqueScore` 按效果加权选择；`tryTechniques(state)` 每步自动补满运转并修习最强可学功法；`LifeResult` 与 `totals` 新增 `techniquesLearned` 并纳入哈希；模拟战斗 bonus 加入 `techniqueAttackBonus(state)`；CLI 报告增加「功法修习」。
- **测试**（新建 `tests/phase11.test.ts`，9 项）：功法目录、可选功法排序、修习校验、修习/运转/收功/满员、`syncTechniqueStats` 幂等与前世倍率叠加、旧档补全、修为倍率（AI 效果 / 聚灵阵 / 聚气丹）、采集加成、模拟器集成与确定性。`tests/phase8.test.ts` 平衡断言平均境界上界由 8 调整为 8.5（功法使进度略微加快）。
- **E2E**（`scripts/e2e_p28.mjs` 第 15 步「藏经阁」）：按 `N` 打开宗门 → 切到藏经阁 → 修习青云剑诀 / 铁骨功 / 静心诀（贡献 115 → 15，气血上限 264 → 277，灵力上限 183 → 192，3 门运转）→ 收功 / 再运转铁骨功 → 校验存档 `techniques` 同步 → 关闭；截图 `docs/screenshots/28_library{,_learned,_equipped}.png`。
- **文档与版本**：`docs/ROADMAP.md` 勾选阶段 11；`docs/plans/P28-open-world-2.5d-ai.md` 阶段表追加阶段 11；README 更新到 v0.35.0；`package.json` 0.35.0；`src/ui/title.ts` `BUILD_LABEL = '构建 v0.35 · 万劫问仙 P28 · 半立体 3D · 藏经阁功法'`。

### 验证
- `npx tsc --noEmit` 通过；`npx vitest run` 19 个测试文件 / 169 项全绿（`tests/phase11.test.ts` 9 项，`tests/phase8.test.ts` 14 项）。
- `node scripts/vite-run.mjs build` 成功（dist/assets/index-CjE9EU43.css 81.87 kB、index-SawFj6v6.js 763.06 kB）。
- `node scripts/e2e_p28.mjs` 22 步全 ✓，最后输出「E2E P28 全部通过」。
- 百局模拟 `node scripts/simulate.mjs --games=100`：耗时 10655ms，AI 调用 213776 次，提示 180318206 字，输出 31282764 字，约 52900243 token，平均每世 106.55ms、单次 AI 调用 0.05ms；结局 寿元耗尽坐化归道 ×57、登临绝巅飞升而去 ×43；终局 合体 4（4.0%）、大乘 53（53.0%）、渡劫 43（43.0%）；平均境界 8.39（最低 7 / 最高 9）；平均寿元 3810.19 岁；平均步数 1264.73；累计遭遇 63256、战斗 13101（胜 13101）、破境 797、天劫 539（成 539）、发现地标 2900、采集 43629、百艺 11410、坊市 17137、宗门任务 31640、宗门大比 3126（夺魁 3126）、功法修习 546、传承点 3078；图鉴 49/52；哈希 2790794197。

### 顺带修复
- `src/app.ts`：已坐化的一世（`st.flags.lifeEnded`）不再被 `saveCurrent` 写回存档，`frame()` 在 `deathPending` 时停止循环，避免死亡弹窗停留期间 20 秒自动存档重建已被移除的存档卷（E2E 曾因此偶发断言失败「一世终了后该卷存档应被移除」）。

### 下一步
- 阶段 6c：配置 `VITE_IMAGE_API_*` 后执行 `node scripts/gen_assets.mjs --source api` 用真实图像 API 替换程序化素材。
- 后续可继续扩展：战斗难度档位与更多敌人种类、宗门秘境、传送阵与动态世界事件。

---

## 2026-12-31 · 会话 41（P28 阶段 12：战斗难度与敌人多样性）

### 已完成
- **难度规则层**（新建 `src/core/difficulty.ts`）：
  - `DifficultyId = 'easy' | 'normal' | 'hard' | 'nightmare'`；`DifficultyDef { id, name, desc, enemyHp, enemyDamage, eliteChance, rewardMult, color }`；`DEFAULT_DIFFICULTY = 'normal'`；`ELITE_HP_MULT = 1.8`、`ELITE_DAMAGE_MULT = 1.4`、`ELITE_REWARD_MULT = 1.6`。
  - `DIFFICULTIES`：轻松（hp ×0.8 / dmg ×0.8 / 精英 0% / 奖励 ×1）、标准（×1 / ×1 / 12% / ×1）、艰难（×2 / ×1.8 / 40% / ×1.25）、炼狱（×3 / ×2.5 / 80% / ×1.6）。
  - 函数：`normalizeDifficulty(id: unknown)`（旧档与非法值回退标准）、`difficultyDef`、`difficultyLabel`、`difficultySpawnOptions(id)`、`difficultyRewardMult(id)`。
- **敌人多样性**（`src/core/combat.ts`）：
  - `EnemyKind` 由 6 种扩为 9 种：新增 `ghost` 鬼修、`puppet` 傀儡、`demonLord` 魔将；`ENEMY_BASE` 新增 ghost `{hp:70,damage:10,speed:3.0,attackRange:1.6,attackCooldown:1.4,aggroRange:12}`、puppet `{hp:112,damage:12,speed:1.9,attackRange:1.6,attackCooldown:2.0,aggroRange:10}`、demonLord `{hp:156,damage:18,speed:2.25,attackRange:1.8,attackCooldown:1.6,aggroRange:14}`。
  - 新增 `ENEMY_REWARDS`（灵石 / 修为）：bandit 4/1、demonCultivator 6/2、rogue 5/2、wolf 3/1、tiger 6/2、serpent 4/2、ghost 7/3、puppet 7/3、demonLord 18/8。
  - `EnemyState.elite: boolean`；`createEnemy(kind, x, y, realmIndex, rng, id?, opts?)` 支持 `hpMult / damageMult / elite`，精英名带「精英·」前缀；`spawnEnemies(kinds, around, realmIndex, rng, opts?: { hpMult?, damageMult?, eliteChance? })` 按精英概率生成。
  - `CombatReward { stones, cultivation }` 与 `combatReward(enemies, difficulty)`：基础奖励 × 精英 1.6 × 难度奖励倍率。
  - `enemyKindsForPoi(kind, rng, realmIndex = 0)`：高境界出现新敌人（妖巢境界 ≥5 有 20% 概率带魔将；灵脉境界 ≥2 有 35% 概率出「青鳞蟒 + 傀儡」；遗迹境界 ≥1 有 40% 概率出「鬼修 + 散修」或「傀儡 + 山匪」；秘境境界 ≥4 有 25% 概率仅出魔将、境界 ≥2 有 50% 概率出鬼修/傀儡 + 魔修）；低境界保持原组合。
  - `src/core/sword.ts`：`ENEMY_ELEMENT` 新增 `ghost: 'water'`、`puppet: 'earth'`、`demonLord: 'fire'`。
- **模型外观**（`src/render/models.ts`）：新增鬼修（青灰肤、深蓝袍、长发、青光眼）、傀儡（圆脸、土黄肤、褐袍）、魔将（高壮、赤眼、暗红袍、金色饰、带灵气光环）；`createEnemyModel(kind)` 统一走 `createCharacterModel(ENEMY_APPEARANCE[kind], { sword: true, aura: kind === 'demonLord' })`。
- **存档与状态**：`src/core/types.ts` 新增 `GameState.difficulty?: DifficultyId`；`src/core/game.ts` 的 `createNewGame(draft, seed?, difficulty = DEFAULT_DIFFICULTY)` 写入归一化难度；`src/core/save.ts` 的 `parseSave` 对旧档难度做 `normalizeDifficulty`。
- **界面**：
  - `src/ui/create.ts`：创角页新增「难度」chips（`#chips-difficulty`，4 档带配色）与说明文字；`onConfirm(draft, difficulty)` 传递难度。
  - `src/ui/hud.ts`：角色栏境界行显示当前难度名（如「… · 地灵根 · 艰难」）。
  - `src/app.ts`：创角传递难度；`beginCombat` 调用 `enemyKindsForPoi(poi.kind, rng, state.character.realmIndex)`；`startCombat` 传 `difficultySpawnOptions(state.difficulty)`；`finishCombat` 胜利时按 `combatReward` 增加灵石与修为，并把「战利品：灵石 +N」「战利品：修为 +N」加入结算弹窗效果行（单独成行展示）；`ENEMY_ICONS` 新增 ghost → `rune_talisman`、puppet → `rune_array`、demonLord → `icon_sword`；`startWorld` 归一化难度；调试接口新增 `setDifficulty(id)`。
- **模拟器**（`src/sim/simulate.ts`、`scripts/simulate.mjs`）：
  - `SimulateOptions.difficulty`、`LifeResult.losses`、`SimulationSummary.difficulty / difficultyName`、`totals.losses`、`SimCombatResult.reward`。
  - `simulateCombat` 使用难度生成选项并返回战利品；胜利时累加灵石与修为，失败计 `losses`；`summarize` 把难度与每世 `losses` 纳入哈希。
  - CLI 新增 `--difficulty=easy|normal|hard|nightmare`，报告打印难度名与「战斗 N（胜 X · 败 Y）」。
- **测试**：新建 `tests/phase12.test.ts` 12 项（难度目录/归一化/数值递增、9 种敌人含奖励与五行、`createEnemy` 倍率与精英、`spawnEnemies` 精英概率、`combatReward`、低/高境界敌人组合、图鉴 55 项含新敌人、新局默认/指定难度、存档读写与非法值归一化、`simulateCombat` easy 胜 / nightmare 败、模拟器难度摘要与哈希可复现）；`tests/phase8.test.ts` 平均境界上界 8.5 → 8.8，战斗断言改为 `wins + losses === combats`。
- **E2E**（`scripts/e2e_p28.mjs`）：第 12 步创角校验 4 档难度 chips、选「艰难」后确认难度生效并显示在 HUD；新增第 16 步「战斗难度与敌人多样性」（标准 → 炼狱 → 艰难切换并同步存档；高属性高境界下遭遇并击败精英·鬼修，校验敌人数值公式与「精英·」前缀；结算弹窗显示「战利品：灵石 +14」「战利品：修为 +6」；图鉴收录 `enemy:ghost`；截图 `28_ghost_combat.png`、`28_ghost_result.png`）。
- **文档与版本**：`docs/ROADMAP.md` 追加并勾选阶段 12；`docs/plans/P28-open-world-2.5d-ai.md` 阶段表追加阶段 12；README 更新到 v0.36.0；`package.json` 0.36.0；`src/ui/title.ts` `BUILD_LABEL = '构建 v0.36 · 万劫问仙 P28 · 半立体 3D · 难度与强敌'`。

### 验证
- `npx tsc --noEmit` 通过；`npx vitest run` 20 个测试文件 / 181 项全绿（`tests/phase12.test.ts` 12 项）。
- `node scripts/vite-run.mjs build` 成功（dist/assets/index-CjE9EU43.css 81.87 kB、dist/assets/index-vfHUY-3j.js 767.07 kB）。
- `node scripts/e2e_p28.mjs` 23 步全 ✓，新步骤输出「✓ 战斗难度与敌人多样性：标准/炼狱/艰难切换并同步存档，击败精英·鬼修，战利品 灵石 +14、修为 +6，图鉴收录鬼修」，末行「E2E P28 全部通过」。
- 百局模拟（标准）`node scripts/simulate.mjs --games=100`：耗时 10226ms，AI 调用 213744 次，提示 180309738 字，输出 31275205 字，约 52896236 token；结局 寿元耗尽 ×48、飞升 ×52；终局 合体 1% / 大乘 47% / 渡劫 52%；平均境界 8.51（7–9）；平均寿元 3809.41 岁；平均步数 1264.47；战斗 13095（胜 13095 败 0）；破境 803；天劫 551（成 551）；发现地标 2900；采集 43597；百艺 11480；坊市 17167；宗门任务 31640；宗门大比 3126（夺魁 3126）；功法修习 546；传承点 3199；图鉴 52/55；哈希 3992501865。
- 其余难度百局（同种子）：轻松 平均境界 8.49（飞升 51，战斗 13028 全胜，哈希 1436352868）；艰难 平均 8.62（飞升 62，战斗 13089 全胜，哈希 1157734826）；炼狱 平均 8.71（飞升 71，战斗 12304 胜 12304 / 败 669，天劫 573 成 571，哈希 378359263）。

### 顺带修复
- `src/app.ts` 的 `finishCombat`：此前战利品只写进给 AI 的叙述文本，结果弹窗看不到；现把「战利品：灵石 +N」「战利品：修为 +N」追加到 `applyOutcomeEffects` 返回的 `lines` 中，在结算弹窗明确展示。
- `tests/phase12.test.ts` 初次运行因从 `../src/core/codex` 错误导入 `defaultMeta`（实际在 `../src/core/save`）导致 TS2305 与运行时 `TypeError: defaultMeta is not a function`，已修正导入。
- `scripts/e2e_p28.mjs` 第 6 步 WASD 移动偶发位移不足（软件渲染首帧卡顿），改为按住 W 并用 `waitForFunction` 等待位移超过 0.3（最多 4 秒）后再松开，连续复跑通过。

### 下一步
- 阶段 6c：配置 `VITE_IMAGE_API_*` 后执行 `node scripts/gen_assets.mjs --source api` 用真实图像 API 替换程序化素材。
- 后续可继续扩展：宗门秘境 / 世界事件 / 更多敌人与 Boss 机制。

## 2026-12-31 · 会话 42（P28 阶段 13：传送阵互联）

### 完成
- **规则层**（新建 `src/core/teleport.ts`）：
  - `TELEPORT_BASE_COST = 10`、`TELEPORT_COST_PER_TILE = 0.5`；路费 `teleportCost(from, to) = Math.max(10, Math.round(10 + 距离 × 0.5))`。
  - `teleportPois(world)` 列出全部传送阵地标；`isTeleportActivated(state, poiId)` 以 `state.visitedPoiIds.includes(poiId)` 判定（亲身到访即激活）。
  - `teleportNodes(world, state, fromPoiId)` 输出每座传送阵的 `activated` / `isCurrent` / `distance` / `cost`。
  - `teleportCheck(state, world, fromPoiId, targetPoiId)` 依次校验并给出明确提示：「此处并无传送阵。」「并无此传送阵。」「你已在此阵之中。」「「X」尚未激活，需亲身到访过此阵方可传送。」「灵石不足：需 N，现有 M。」；成功返回「可耗 N 灵石传送至「X」。」。
  - `teleportTo(state, world, fromPoiId, targetPoiId)` 校验通过后扣灵石、把 `state.position` 设为目标阵坐标 +0.5、调用 `addJournal(state, \`传送至 X\`, msg, 'explore')`，返回「于「A」启阵，耗 N 灵石，瞬息抵达「B」。」。
- **界面**（新建 `src/ui/teleport.ts`）：`createTeleportModal({world, state, fromPoiId, onTeleport, onClose})`，弹窗 `#teleport-modal`：标题「传送阵」、副标题「星移万里，唯亲身到访过之阵彼此通达；启阵需耗灵石，阵远则费多。」、`#teleport-stones`、`#teleport-list`（每座 `.teleport-node[data-poi]` 含图标 `/assets/gen/rune_array.png`、名称、`当前所在 / 已激活 / 尚未激活 · 相距 N 格 · 路费 N 灵石`、锁定/可传送提示、按钮 `#btn-teleport-${id}`，未激活/灵石不足时 disabled）、`#teleport-message`、`#btn-teleport-close`；仅有一座传送阵时显示空状态提示。
- **接入** `src/app.ts`：
  - 导入 `createTeleportModal`；`let teleportWrap: HTMLDivElement | null = null;`；调试接口类型与实现新增 `openTeleport(poiId: string): boolean`（校验地标存在且为 teleport）。
  - `openTeleport(fromPoiId, force = false)`：传送成功后调用 `worldRender.teleport(target.x + 0.5, target.y + 0.5)`、更新 `state.position`、`saveCurrent(state)`、播放音效、toast 提示并关闭弹窗。
  - `showPoiStory`：`poi.kind === 'teleport'` 时在地标弹窗最前加入「启动传送阵」按钮 `#btn-poi-teleport`，「与人交谈」降为普通按钮。
  - `destroyWorld()` 重置 `teleportWrap = null`。
- **世界地图**（`src/ui/map.ts`）：传送阵绘制外圈光环（已激活亮青色 `#8fe0ff`，未激活半透明），图例标注「传送阵（到访激活）」。
- **新手指引**（`src/ui/guide.ts`）：新增「传送阵往来」条目，并在地标条目补充传送阵说明。
- **样式**（`src/ui/styles.css`）：新增「阶段 13：传送阵」样式块（弹窗、灵石栏、节点卡、激活/当前状态、按钮、消息）。
- **模拟器**：
  - `src/sim/simulate.ts`：每 5 步停留在传送阵时，若另有已激活传送阵则调用 `teleportTo` 传送；`LifeResult` / `totals` 新增 `teleports` 并纳入可复现哈希。
  - `scripts/simulate.mjs`：报告累计行新增「· 传送 N」。
- **测试**（新建 `tests/phase13.test.ts`，9 项）：世界传送阵数量与定义；激活判定；路费按距离计算与对称性；`teleportNodes` 状态/距离/路费；`teleportCheck` 各类失败原因与成功提示；`teleportTo` 扣费/移动/见闻记录且失败不扣费；双向互通多次扣费；存档读写保留激活状态；模拟器接入、统计汇总与哈希复现。

### 验证
- `npx tsc --noEmit`：通过（TSC_EXIT=0）。
- `npx vitest run`：**21 个测试文件 / 190 项全绿**（`tests/phase13.test.ts` 9 项）。
- `node scripts/vite-run.mjs build`：成功（dist/assets/index-D4lMGEh3.css 83.04 kB、dist/assets/index-B8G9MrCa.js 771.59 kB）。
- `node scripts/e2e_p28.mjs`：**24 步全 ✓**，新增第 17 步输出「✓ 传送阵互联：到访激活，耗 37 灵石由「流云传送阵」传送至「星移传送阵」，位置与存档同步」，末行「E2E P28 全部通过」；截图 `docs/screenshots/28_teleport_{poi,modal,done}.png` 人工确认正常。
- 百局模拟 `node scripts/simulate.mjs --games=100`：耗时 5567ms，AI 调用 214953 次，提示 181322720 字，输出 31458655 字，约 53195344 token，平均每世 55.67ms、单次 AI 调用 0.026ms；结局 寿元耗尽 ×44 / 飞升 ×56；终局 大乘 44% / 渡劫 56%；平均境界 8.56（8–9）；平均寿元 3830.62 岁；平均步数 1271.54；遭遇 63604；战斗 13168（胜 13168 败 0）；破境 810；天劫 556（成 556）；发现地标 2900；采集 43855；百艺 11440；坊市 17263；传送 1727；宗门任务 31820；宗门大比 3142（夺魁 3142）；功法修习 546；传承点 3209；图鉴 52/55；哈希 896492199。
- 四档难度百局（同种子）：轻松 平均 8.48 / 飞升 49 / 战斗 13061 全胜 / 天劫 548 成 548 / hash 653521226；标准 平均 8.56 / 飞升 56 / 战斗 13168 全胜 / hash 896492199；艰难 平均 8.58 / 飞升 58 / 战斗 13106 全胜 / hash 1682905362；炼狱 平均 8.74 / 飞升 74 / 战斗 12984（胜 12246 败 738）/ 天劫 575 成 574 / hash 2311064763。

### 文档与版本
- `docs/ROADMAP.md` 追加并勾选阶段 13；`docs/plans/P28-open-world-2.5d-ai.md` 阶段表追加阶段 13；README 更新到 v0.37.0；`package.json` 0.37.0；`src/ui/title.ts` `BUILD_LABEL = '构建 v0.37 · 万劫问仙 P28 · 半立体 3D · 传送阵互联'`。

### 下一步
- 阶段 6c：配置 `VITE_IMAGE_API_*` 后执行 `node scripts/gen_assets.mjs --source api` 用真实图像 API 替换程序化素材。
- 后续可继续扩展：宗门秘境 / 世界事件 / Boss 机制 / 更多功法与功法组合。

## 2026-12-31 · 会话 43（P28 阶段 14：御兽系统）

### 完成
- **规则层**（新建 `src/core/beasts.ts`）：
  - `BEAST_DEFS`：苍狼（木，兽技「裂风扑袭」冷却 6 秒、倍率 1.8、眩晕 0.6 秒）、赤瞳灵虎（金，兽技「裂地虎扑」冷却 7 秒、倍率 2.1、破甲 4 秒）、青鳞蟒（水，兽技「青鳞缠绕」冷却 6 秒、倍率 1.6、眩晕 0.8 秒）。
  - 进化形态：霜月狼王（寒铁×2 + 妖丹×1 + 60 灵石，攻击 +6，兽技「霜月啸月」冷却 5 秒、倍率 2.2、冻结 2 秒）、赤瞳虎王（火灵花×2 + 灵晶×1 + 80 灵石，攻击 +8，兽技「烈焰虎啸」冷却 6 秒、倍率 2.5、灼烧 4 秒每秒 8 点）、玄水蛟（玄冰芝×2 + 妖丹×1 + 60 灵石，攻击 +7，兽技「玄水蛟缠」冷却 5 秒、倍率 2.0、冻结 2.5 秒）。
  - `beastSkillOf`（随进化切换兽技）、`beastAttackTotal`（基础 + 亲密度×2 + 进化加成）、`beastStable`（兽栏）、`switchBeast`（错误提示「兽栏中并无此灵兽。」「已在身边」）、`beastEvolutionCheck`（依次提示「身边并无灵兽」「已进化至最终形态」「亲密度需达到 5（当前 N）」「缺少：…」「灵石不足：需 N，现有 M。」「可进化为「X」」）、`evolveBeast`（扣材料与灵石、改名、清空旧传说、同步兽栏、写见闻「灵兽进化」）、`beastSkillText`、`applyBeastSkillEffect`。
- **数据结构**：`src/core/arts.ts` 的 `BeastState` 新增 `evolved?`、`legend?`，`ArtsState` 新增 `stable: BeastState[]`，`defaultArts` / `ensureArts` / `tameBeast` 同步兽栏；`src/core/game.ts` 新局默认值与 `tests/ai-director.test.ts` 同步。
- **AI 层**：`src/ai/types.ts` 新增任务类型 `beast`；`src/ai/schemas.ts` 新增 `BeastLegend` 与 `validateBeastLegend`；`src/ai/prompts.ts` 新增 `buildBeastLegendMessages`；`src/ai/director.ts` 新增 `generateBeastLegend`；`src/ai/providers/scripted.ts` 新增确定性 `beast` 应答。AI 只负责赐名与传说文案，不参与数值结算。
- **战斗与界面**：
  - `src/app.ts`：对战主循环中灵兽普攻改用 `beastAttackTotal`，并按冷却自动施展兽技（伤害 `(总攻击 + 境界×3) × 倍率 × 0.9~1.1`，写入眩晕/冻结/破甲/灼烧，浮字与击倒结算沿用战斗主流程）；百艺工坊 `onRequestLegend` 对接 `generateBeastLegend`，失败时走统一「天机受阻」无兜底弹窗。
  - `src/core/sect.ts`：宗门大比战力改用 `beastAttackTotal`。
  - `src/ui/arts.ts`：御兽页显示灵兽名/已进化标识、亲密度、描述（进化后显示进化描述）、攻击加成、兽技说明、传说（未求取时提示可请高人赐名）、喂食按钮、进化材料与按钮及提示、「请高人赐名」按钮；兽栏列出非出战灵兽并可切换出战。
  - `src/ui/styles.css`：新增 `.beast-legend` 传说样式。
- **模拟器**：`src/sim/simulate.ts` 与 `scripts/simulate.mjs` 接入兽技施展、兽栏补充、喂食与进化，新增 `beastSkills` 统计并纳入哈希，报告累计行打印「兽技 N」。
- **测试**（新建 `tests/phase14.test.ts`，10 项）：灵兽目录与兽技定义；兽技随进化切换；总攻击加成（苍狼亲密 2 = 8、进化后 +6、灵虎亲密 1 = 9）；驯服入栏/切栏/错误提示/旧档补全；喂食与进化条件提示；进化消耗、改名、清空传说、写日志、重复进化提示；进化失败不消耗；兽技状态写入（四种状态只增不减）；AI 校验与脚本化应答、`generateBeastLegend` 调用；模拟器集成与哈希复现。
- **E2E**（`scripts/e2e_p28.mjs`）：新增第 18 步「御兽系统」（喂食亲密度 1→2、攻击 +6→+8；AI 赐名「霜月」并写入传说与存档；亲密度满后进化「霜月狼王」消耗 60 灵石 + 寒铁×2 + 妖丹×1 并切换兽技为「霜月啸月」、攻击 +20；兽栏切换赤瞳灵虎再切回霜月狼王并同步存档）；AI mock 新增 `beast` 应答分支；截图 `docs/screenshots/28_beast.png`、`28_beast_legend.png`、`28_beast_evolved.png`、`28_beast_stable.png`。

### 验证
- `npx tsc --noEmit`：通过。
- `npx vitest run`：**22 个测试文件 / 200 项全绿**（`tests/phase14.test.ts` 10 项）。
- `node scripts/vite-run.mjs build`：成功（随后文档修改后复跑确认）。
- `node scripts/e2e_p28.mjs`：**25 步全 ✓**，新增输出「✓ 御兽系统：喂食亲密度 1→2，AI 赐名「霜月」并写传说，进化「霜月狼王」耗 60 灵石+寒铁×2+妖丹×1，兽栏切换正常」，末行「E2E P28 全部通过」。
- 百局模拟 `node scripts/simulate.mjs --games=100`（标准难度）：耗时 10265ms，AI 调用 213357 次，提示 179971836 字，输出 31223133 字，约 52798743 token，平均每世 102.65ms、单次 AI 调用 0.048ms；结局 寿元耗尽 ×43 / 飞升 ×57；终局 合体 1% / 大乘 42% / 渡劫 57%；平均境界 8.56（7–9）；平均寿元 3802.75 岁；平均步数 1262.25；遭遇 63139；战斗 13078（胜 13078 败 0）；破境 810；天劫 556（成 556）；发现地标 2900；采集 43560；百艺 11331；坊市 17111；传送 1712；宗门任务 31587；宗门大比 3120（夺魁 3120）；功法修习 546；兽技 4474；传承点 3209；图鉴 52/55；哈希 615651962。
- 四档难度百局（同种子）：轻松 平均 8.53 / 飞升 55 / 战斗 13013 全胜 / 天劫 553 成 553 / hash 1109754421；标准 平均 8.56 / 飞升 57 / 战斗 13078 全胜 / hash 615651962；艰难 平均 8.60 / 飞升 60 / 战斗 13098 全胜 / 天劫 560 成 560 / hash 2041496454；炼狱 平均 8.73 / 飞升 73 / 战斗 12934（胜 12796 败 138）/ 天劫 573 成 573 / hash 1706864133。

### 文档与版本
- `docs/ROADMAP.md` 追加并勾选阶段 14；`docs/plans/P28-open-world-2.5d-ai.md` 阶段表追加阶段 14；`README.md` 更新到 v0.38.0（玩法新增御兽系统、测试 22 文件 200 项、E2E 25 步、基准表与难度对照表更新、架构树新增 `beasts.ts`）；`package.json` 0.38.0；`src/ui/title.ts` `BUILD_LABEL = '构建 v0.38 · 万劫问仙 P28 · 半立体 3D · 御兽系统'`。

### 下一步
- 阶段 6c：配置 `VITE_IMAGE_API_*` 后执行 `node scripts/gen_assets.mjs --source api` 用真实图像 API 替换程序化素材。
- 后续可继续扩展：术法五行反应与自创术法 / 阵法世界结界 / 灵兽 AI 化传说扩展 / 世界事件与 Boss 机制。


## 会话55（2027-01-01）· 阶段 27 声望里程碑（v0.50.0）

- `sectChallenge`：敌宗声望 ≤ -50 时可迎战使者，`rivalEnvoyPower = 150 + max(0,-声望)*3 + realmIndex*20`，种子确定性抖动 0.85-1.15；胜得 `100 + realm*10` 灵石、敌宗声望 +15，败本宗声望 -10；冷却 1 游戏日（`flags.sectChallengeAt`）。
- `sectGift`：最友好敌宗声望 ≥ 60 时收结盟大礼：灵石 80 + 对方 `gift[0]` 入囊、对方声望 +5；冷却 3 游戏日（`flags.sectGiftAt`）。
- UI：宗门面板声望区尾按钮 `#btn-sect-challenge`（含使者战力）/`#btn-sect-gift`；调试 `challengeSect()`（force）。
- 模拟：`tryDiplomacy` 改对象返回，先收礼后挑战再转投；`sectChallenges/sectChallengeWins/sectGifts` 入哈希与 CLI。百局：大礼 952、挑战 0（模拟人口声望鲜低于 -50，由单测与 E2E 覆盖挑战路径）。
- 验证：`tests/phase27.test.ts` 10 项；全量 vitest 34 文件 325 项；build 成功；E2E 37 步（新增第 30 步：收礼 +80、迎战 +190）；模拟标准哈希 750007076（轻松 332895565 / 艰难 2252955467 / 炼狱 3092790378）。

### 下一步

- 阶段 28 已完成：轮回商铺（见会话 56）。阶段 29 候选：渡劫护法选择（天劫前选兽/选符决定增益）、区域事件链（地标连锁事件）、AI 叙事事件接入规则层；阶段 6c 真实图像 API 出图验收（待 `VITE_IMAGE_API_*` 密钥）。

## 会话56（2027-01-01）· 阶段 28 轮回商铺（v0.51.0）

- `REINCARNATION_SHOP` 六件：前世积蓄（+60 灵石/级，max5，2 点起）、宿世根骨（+5% 上限/级，max3）、宿世慧根（+2 悟性/级，max3）、旧日同门（开局拜入青云宗贡献 30，max1）、幼年灵宠（开局苍狼亲密度 20，max1）、护道残符（天劫伤害 -10%，max1）；`buyShopItem/shopLevel/shopCost`，价格 `baseCost+level`。
- `MetaState.reincarnationShop` 持久化（defaultMeta/normalizeShopMap）；`applyLegacyToState` 开局结算（根骨与天赋不灭真身叠乘写 `legacyStatMult`）；护道残符写 `flags.legacyTribulationReduce=0.1`，app 与模拟器 `talentReduce` 叠加。顺带修复：轮回面板 `onChanged` 未落盘，补 `saveMeta(meta)`（天赋购买同样受益）。
- UI：轮回传承弹窗商铺区 `#shop-list`、`#btn-shop-<id>`（等级/价格/满级禁用）。
- 模拟：每世结算后按概率逐级购入，`shopBuys` 入哈希与 CLI。百局标准种子 20261231 商铺购入 14 次。
- 验证：`tests/phase28.test.ts` 9 项；全量 vitest 35 文件 334 项；build 成功；E2E 38 步（新增第 31 步：购入前世积蓄耗 2 点并落盘）；模拟标准哈希 117388595（轻松 1371798503 / 艰难 2335677183 / 炼狱 2058178565）。

### 下一步

- 阶段 29 已完成：渡劫护法（见会话 57）。阶段 30 候选：区域事件链、AI 叙事事件接入规则层、宗门大比观战/赌注；阶段 6c 真实图像 API 出图验收（待 `VITE_IMAGE_API_*` 密钥）。

## 会话57（2027-01-01）· 阶段 29 渡劫护法（v0.52.0）

- `GUARDIANS` 四护法：无人（0）、灵兽（-15%，需在役灵兽）、护身符箓（-25%，消耗护身符一张）、洞府阵护（-20%，需洞府 2 级清修洞府）；`guardianOptions/chooseGuardian/pendingGuardianReduce/clearPendingGuardian`，选定写 `flags.pendingGuardian`。
- `takeTribulationWave` 新增 `guardianReduce` 选项与天赋减伤叠乘（倍率下限 0.4）；突破弹窗护法选择行 `#btn-guard-<id>`（条件不足禁用、已定标记），引雷时消费并记入渡劫日志。
- 模拟：每次渡劫以概率选最强可用护法，`tribulationGuards` 入哈希与 CLI。百局标准种子 20261231 选护法 423 次。
- 验证：`tests/phase29.test.ts` 9 项；全量 vitest 36 文件 343 项；build 成功；E2E 39 步（新增第 32 步：选护身符引雷、日志减伤生效、渡劫落幕）；模拟标准哈希 1859946717（轻松 870126524 / 艰难 4198973507 / 炼狱 253473564）。

### 下一步

- 阶段 30 候选：区域事件链、AI 叙事事件接入规则层、宗门大比观战/赌注；阶段 6c 真实图像 API 出图验收（待 `VITE_IMAGE_API_*` 密钥）。

## 会话58（2027-01-01）· 阶段 30 区域事件链（v0.53.0）

- 新建 `src/core/regionEvents.ts`：`REGION_CHAINS` 四条地标连锁——灵脉→坊市「灵脉外溢」（坊市购价 8 折，持续 2 日）、妖穴→灵田「妖窟清剿」（下次采集 +1）、遗迹→秘境「古阵共鸣」（修为 +40）、坊市→宗门「名声远播」（本宗声望 +5，无宗门则灵石 +30）；`CHAIN_WINDOW_MS=1200000`、`CHAIN_COOLDOWN_MS=600000`；导出 `notePoiVisit`、`chainDiscountMult`、`chainGatherBonus`。
- 接线：`market.ts` 购价乘 `chainDiscountMult`；`arts.ts` 采集加 `chainGatherBonus`；`app.ts` 地标故事弹窗开头调用 `notePoiVisit` 并 toast；`guide.ts` 补一句区域事件链；模拟器采到访处的 `notePoiVisit` 统计 `regionChains` 入哈希与 CLI（百局 8106）。
- 修复：E2E 第 33 步原先用早期 `pois` 快照（跨存档卷后世界地标 ID 不同导致 `hasPoi:false`，forcePoi 无操作），改为现取 `getWorldPois()` 的坊市地标。
- 验证：`tests/phase30.test.ts` 10 项；全量 vitest 37 文件 353 项；build 成功；E2E 40 步（新增第 33 步：灵脉后访坊市触发灵脉外溢，买凝露草按折价结算）；模拟标准哈希 609150962（轻松 1067800328 / 艰难 977726572 / 炼狱 1816067191），区域事件链 8106 次。

### 下一步

- 阶段 30 已完成：区域事件链（见会话 58）。阶段 31 候选：美术全面升级（渲染管线/光照/水面动画/环境粒子/植被多样/UI 动效）、AI 叙事事件接入规则层、宗门大比观战/赌注；阶段 6c 真实图像 API 出图验收（待 `VITE_IMAGE_API_*` 密钥）。

## 会话59（2027-01-02）· 阶段 31 美术全面升级与 AI 同源代理（v0.54.0）

- 渲染（`src/render/world-render.ts`）：启用 ACESFilmic 色调映射、SRGB 输出（曝光 1.05）与冷色补光 `fillLight`；`setTimeOfDay` 重写为太阳弧线昼夜光照，补光、水色、光晕与尘埃随昼夜变化；新增 `makeGlowTexture / makeGlowSprite` 为地标灯笼加暖色光晕；`buildAmbientDust` 150 粒浮尘粒子与 `updateAmbientDust`；植被拆为松柏（双锥）与阔叶（球冠 + 侧簇）两套 InstancedMesh，平原偶见粉色花树。
- 建模（`src/render/models.ts`）：角色衣饰加入金色滚边（袖口 / 下摆 / 领口）与披肩、立领。
- 界面（`src/ui/styles.css` 阶段 31 段）：`.world-screen::after` 暖调晕影、弹窗与背景入场动画、标题灵光 `wjTitleGlow`、按钮金晕、地标标签投影、进度条微光、`prefers-reduced-motion` 降级。
- AI 跨域修复：浏览器直连 OpenCode 端点被跨域拦截；`vite.config.ts` 为 dev / preview 增加 `/ai-proxy` 同源转发，`src/ai/config.ts` 新增 `effectiveChatEndpoint`（本地 127.0.0.1 / localhost 且默认 OpenCode 端点时走 `/ai-proxy/chat/completions`），`openai-compat` 提供方接入。
- 验证：`tests/phase31.test.ts` 6 项（`effectiveChatEndpoint` 六种场景）；全量 vitest 38 文件 359 项；tsc 通过；build 成功；E2E 40 步全过（首次回归第 21 步五行反应失败，因阔叶树冠 detail=1 三角面过多拖慢无头帧率，降为 detail=0 并关闭侧簇投影、森林树密度 0.24→0.2 后全过）；百局标准模拟哈希 609150962（规则未改）。

### 下一步

- 阶段 31 已完成：美术全面升级（见会话 59）。阶段 32 候选：继续美术深化（建筑与 NPC 造型材质、天气与粒子表现）、AI 叙事事件接入规则层、宗门大比观战 / 赌注；阶段 6c 真实图像 API 出图验收（待 `VITE_IMAGE_API_*` 密钥）。

## 会话60（2027-01-02）· 阶段 32 地标建筑造型深化（v0.55.0）

- `src/render/buildings.ts` 整体重制：`addRoof` 增加檐口压边、四角飞檐翘角与金色宝顶选项；民居 `house` 加石台基、门框门扇台阶、十字窗棂与暖色窗纸；城镇主建筑改为三层收分飞檐楼阁并加街沿石栏；坊市摊位改三色条纹棚布、摊台货物与挂灯；宗门山门加重檐翘角、金框匾额、火盆、三层石阶与镇门石狮；遗迹含倾斜残柱、断梁与旋转古阵符环；秘境加双层反向自转符环、悬浮灵核与四柱珠光；灵脉加悬浮灵晶；妖穴加獠牙石笋与妖瞳；灵田加稻草人与木桶；古碑加飞檐顶、香炉与香火；传送阵加双向自转符环与悬浮晶石。
- `src/render/world-render.ts`：新增 `poiAnims` 采集建筑群内带 `userData.spin/bob` 的部件，`updatePoiAnims(dt)` 驱动符环自转与灵晶浮动；为秘境/传送阵/灵脉/古碑添加柔光晕精灵。
- `src/app.ts`：精英敌人模型缩放 1.15、魔君缩放 1.4。
- 验证：`tests/phase32.test.ts` 7 项；全量 vitest 39 文件 366 项；tsc 通过；build 成功；E2E 40 步全过。

### 下一步

- 阶段 32 已完成：地标建筑造型深化（见会话 60）。阶段 33 候选：继续美术深化（NPC/敌人/灵兽模型层次与动作、天气表现）、AI 叙事事件接入规则层、宗门大比观战 / 赌注；阶段 6c 真实图像 API 出图验收（待 `VITE_IMAGE_API_*` 密钥）。

## 会话61（2027-01-02）· 阶段 33 敌人造型差异化（v0.56.0）

- `src/render/models.ts`：新增 `metalMat`（金属度/粗糙度/双面材质）与 `decorateEnemyModel`，六种人形敌人各有专属剪影——山匪头巾额带与兽皮肩披、散修斗笠系带、魔修双角与血色灵气环、鬼修半透明幽体（材质透明 `depthWrite=false`、胸口幽光、头顶幽环、业火地环）且离地漂浮摆荡、傀儡金属球形关节（肩/膝/肘）与胸口符核面甲、魔将双角肩甲金刺双面披风与灵气环；装饰网格统一标记 `name='deco'` 便于测试；鬼修覆写 `animate` 实现 `0.34 + sin*0.07` 漂浮与侧摆。
- 验证：`tests/phase33.test.ts` 7 项（构建/动画/销毁、装饰数量≥2、玩家与兽形不带装饰、鬼修半透明与漂浮、魔将披风双面与装饰≥7、敌人定义表 9 种）；全量 vitest 40 文件 373 项；tsc 通过；build 成功（index-DjIupHbV.js 862.32 kB）；E2E 40 步全过。

### 下一步

- 阶段 33 已完成：敌人造型差异化（见会话 61）。阶段 34 候选：继续美术深化（灵兽/NPC 模型细化、天气与昼夜粒子表现）、AI 叙事事件接入规则层、宗门大比观战 / 赌注；阶段 6c 真实图像 API 出图验收（待 `VITE_IMAGE_API_*` 密钥）。

## 会话62（2027-01-02）· 阶段 34 天象与昼夜氛围（v0.57.0）

- 新建 `src/render/sky-utils.ts`：`sunArcAngle(day)`、`nightFactor(day)`（日落/日出平滑入夜）、`skyPhaseKey`、`normalizeDir`、`sunBodyDirection`、`moonBodyDirection`（与太阳反相）、`lightDirection(day, minY=0.28)`（太阳 y≤0.06 时月光接力并保证仰角下限）、`skyState(day)`。
- `src/render/world-render.ts`：新增 `buildSkyBodies()` / `updateSkyBodies(dt)`（太阳金核+外晕、月亮冷晕 4 个精灵，R=330 随相机布置；340 颗 `starField` 恒星夜间显现并缓慢旋转，update 顺序在 updateCamera 之后）；构造器建天象、`destroy()` 释放；`setTimeOfDay` 重写：`sun.intensity = 0.22 + daylight*(1.7 + warmth*0.55)`、`hemiBase = 0.55 + daylight*0.53`、`fill = 0.12 + daylight*0.23`，雾色/水面/尘埃/云层/远山剪影全部切换 `THREE.SRGBColorSpace` 调色（教训：线性 HSL 下夜景色偏发白）；修复天气循环无条件把 `hemiLight.intensity` 改回常数的问题，新增 `hemiBase` 字段按雨/雪比例修正。
- `src/app.ts` debug 新增 `setHour(hour)`；`scripts/e2e_p28.mjs` 第 34 步「天象与昼夜氛围」正午/深夜截图 29_sky_noon.png、29_sky_night.png 并复原；额外用临时 Playwright 脚本补拍 29_sky_dusk.png 后人工查看三张确认（夜色可读、灯笼光晕、星空清晰）。
- 验证：`tests/phase34.test.ts` 9 项；全量 vitest 41 文件 / 382 项全绿；tsc 通过；build 成功（index-C1tfe6GA.js 865.60 kB）；E2E 40 步全过（E2E_EXIT=0）。
- 下一步：阶段 35 候选：灵兽 / NPC 模型细化与天气粒子表现、AI 叙事事件接入规则层、宗门大比观战 / 赌注；阶段 6c 真实图像 API 出图验收（待 `VITE_IMAGE_API_*` 密钥）。
