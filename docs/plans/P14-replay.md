# P14 · 回放一致性与命令账本

目标：把「账本可回放」从约束变成可验证功能。每局记录开局参数（seed/counter/draft/metaStart）与全部玩家命令（带执行前状态指纹），可一键重放并逐条校验，任一偏差即报出第几条命令不一致。

## 范围
1. 纯 TS 状态指纹：`canonicalJson` + 内容哈希（不依赖 node:crypto，浏览器/Node 一致），`stateFingerprint` 排除日志/结算展示态。
2. 回放账本 `ReplayLedger`：`seed/counter/draft/metaStart/commands[{before,type,arg}]/lastFingerprint`，23 类白名单命令与引擎纯函数一一映射。
3. 引擎：`startGame` 写入 `replayOrigin`，新增 `startReplaySession`；AI 提案池在重放会话中不参与，保证确定性。
4. 存档 v9：`SAVE_VERSION=9`、`SAVE_KEY='wanjie-save-v9'`，v8 迁移保留 `replayOrigin`/`replay` 兜底。
5. GameScene：所有状态更新经统一提交口记账（记录执行前指纹与命令），CharacterScene 开局创建账本。
6. 设置弹窗：新增「验证回放」入口，展示校验结果（一致/第几条不一致）。
7. 测试：`tests/replay.test.ts` 覆盖指纹稳定性、账本规范化、多种命令重放一致、篡改必被检出、AI 提案不干扰重放。

## 验收
- `npm run typecheck` 通过
- 全部单测通过（新增 replay 测试）
- `npm run build` 成功
- 批量模拟 1000 局 `balanced` 仍达标
- `npm run e2e:all` 全部通过
- 提交并打 tag `p14`
