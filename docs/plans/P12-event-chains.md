# P12 · 事件链（连续剧情）

## 目标
让关键抉择在多回合间延续，不再是一次性独立事件：事件选项可推进/结束剧情链，后续章节受前置章节与选择结果门控；导演优先推进进行中的链，且链条可回放、可持久化。

## 设计
- `src/core/chains.ts`（纯函数、确定性）：
  - `ChainDefinition { id, title, chapters: ChainChapter[] }`，`ChainChapter { id, templateId, next: string[] }`
  - 链状态存 `character.flags['chain_<id>']`（当前章节 id），推进后写回标记；完结后写 `chain_<id>_done` 防重入。
  - 效果白名单新增：`chainAdvance?: { chainId: string; chapterId: string }`（选项结算后推进到指定章节），`chainStart?: string`。
  - `chainCandidates(state, templates)`：给事件池注入「下一章节」模板（以 `chain:<chainId>:<chapterId>` 的副本模板形式），权重提升 3 倍。
  - `onChainResolved(state, templateId)`：选择分支写入持久化状态，供后续章节的 `requiresFlag` 使用。
  - 链进度可回放：所有状态变化经 `cloneState` 深拷贝的 `character.flags`，不触碰全局 RNG。
- 内容：新增 3 条 3 章事件链（共 9 章），覆盖不同方向：
  1. `chain_ancient_tomb` 古墓疑云（炼气→筑基）：低境界即可起手，考验悟性/根骨，终章有战斗分支。
  2. `chain_merchant_caravan` 商队疑云（凡人→筑基）：宗门/势力相关，考验气运/心境。
  3. `chain_heart_demon` 心魔三问（筑基→结丹）：心魔相关，牵动心魔值。
- 导演：`filterCandidates` 不得排除链模板（链模板的 `requiresFlag` 已由章节进度保证），`templateWeight` 对 `tags:'chain'` 加权。
- 存档：不需升版本（链状态在 `character.flags`），但 normalizeState 保证 flags 存在。

## 验收
- `npm run typecheck`、`npx vitest run` 全绿（新增 `tests/chains.test.ts`）。
- 1000 局 balanced `balanceOk=true`。
- `npm run e2e:all` 通过，零 console error。
- 版本 0.12.0；提交并打 tag `p12`。
