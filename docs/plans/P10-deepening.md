# P10 · 长线深化（计划）

> 目标：P0–P9 已打通主循环并平衡到验收区间；P10 起进入「长线内容 + 轮回体验 + 稳定性」深化，让每一局有更多新事件、让轮回后的图鉴与回顾更完整、让串行 E2E 稳定运行。

## 一、范围

1. **事件内容扩容**：
   - 提高境界 `minRealm >= 4`（元婴及以上）的事件覆盖（当前几乎空白），让高境界玩家仍有适配事件。
   - 扩充宗门深度剧情（`sect` 类）：内门/核心/长老层级的专属事件、宗门大比与势力冲突的新分支，保持 `requiresSectRank`/`requiresSect` 门控。
   - 新增若干高境界危机、心魔、天劫事件，数值对齐现有同境界尺度。
   - 同步更新 `tests/content.test.ts`（若需要）并新增内容覆盖断言：高境界（`minRealm>=4`）模板 ≥ 6、宗门深度剧情 ≥ 4。
2. **轮回长线体验**：
   - 死亡/轮回结算界面补充「历史高光回顾」（累计事件、解锁结局数、最高境界），标题图鉴面板显示已解锁/未解锁结局列表与前世回响提示。
   - `previewReincarnate` 展示前世回响灵石与天赋数量（已有数据），UI 显式呈现。
   - 确保 `MetaProgress` 结构向后兼容，不破坏存档 v8 与既有 32 项 meta 测试。
3. **稳定性**：
   - 修复 `scripts/e2e_polish.mjs` 未 `browser.close()` 的问题，并把 `e2e_social`/`e2e_sect` 的端口冲突改为错开（当前二者都 5198）。
   - `npm run e2e:all` 串行一次通过。

## 二、改动文件清单

- `src/content/events.ts`：新增高境界事件与宗门深度事件（约 +12–16 个模板）。
- `tests/content.test.ts`：内容覆盖断言（高境界、宗门深度、总数）。
- `src/core/endings.ts`（如有需要）：保持 11 个结局与图鉴顺序稳定。
- `src/ui/TitleScene.ts`、`src/ui/GameScene.ts`：图鉴/结算界面补充长线回顾展示（不改交互坐标，避免破坏 E2E）。
- `scripts/e2e_polish.mjs`、`scripts/e2e_social.mjs`（端口）、`scripts/e2e_sect.mjs`（端口）：修复稳定性。
- `docs/PROGRESS.md`、`docs/ROADMAP.md`、`docs/MASTERPLAN.md`：P10 记录与状态。

## 三、验收清单

- [ ] `npm run typecheck` 通过
- [ ] `npx vitest run` 全绿（新增内容覆盖断言）
- [ ] `npm run build` 成功
- [ ] 1000 局 balanced 模拟仍达标（`balanceOk=true`），无崩溃
- [ ] 6 个 E2E 通过 `npm run e2e:all` 串行一次通过且零 console error
- [ ] 截图审阅（标题图鉴与死亡结算回顾）
- [ ] 提交并打 tag `p10`

## 四、设计决定

- **只加内容、不动随机序列**：新事件加入模板池会改变抽取分布，但所有结算仍走确定性内核与白名单；以 1000 局 balanced 验证平衡不退化，若偏离再调权重或数值。
- **门控明确**：高境界事件用 `minRealm`/`maxRealm` 与 `requiresSectRank` 精确门控，不靠文案暗示。
- **UI 保守**：图鉴与结算界面只增文字行，不移动现有按钮坐标，保证 E2E 稳定。
