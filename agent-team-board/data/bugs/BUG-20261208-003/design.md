# 设计 — BUG-20261208-003 隔离合并把内容已在 main 的提交报成冲突：补丁已随发布文档进入 main，但只认提交 hash，重试永远失败

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：REQ-20260920-003（构建和发布流程整改）。归因过程：问题出在 `scripts/lib/build-git.mjs` 的 `i_mergeIsolatedIntoMain`——重放前只做两种幂等判定：原始提交本身是 main 的祖先，或该提交在 `merge.replays` 里登记过的重放提交是 main 的祖先；两者都不满足就直接 `cherry-pick -x`，冲突即中止（文档合并步骤的重放证据记在 `docsMerge.replays`，两边不互通）。追溯：`git log -S "alreadyIncluded" -- scripts/lib/build-git.mjs` 最早的引入提交是 `58bfd1e1`「feat: 构建和发布流程整改。 REQ-20260920-003」，该提交新建 build-git.mjs 并带入隔离合并与 `merge-base --is-ancestor` 幂等判定；条目号经 `atb list` 核验存在。其后的 BUG-20260921-015（提交 `4988023b`）补充「重放提交已在主分支 → 幂等记成功」，仍属同一 hash 口径的扩展。「改动内容是否已在 main」这层判定自初版即缺失，本 Bug 随之引入。

## 根因分析

隔离合并（`i_mergeIsolatedIntoMain`）逐提交 cherry-pick 时，判定「这条提交是否已经进过 main」只有两条路：

1. 原始提交 hash 是 main 的祖先（`git merge-base --is-ancestor`）；
2. `merge.replays` 里登记过的重放提交是 main 的祖先（本功能自己重放过的证据）。

而本单现场里，提交 X 的**改动内容**是被「文档合并」步骤带进 main 的——那条证据记在 `docsMerge.replays`（另一个账本），X 自己永远不是 main 的祖先。两条幂等判定都不命中，于是直接 `cherry-pick -x X`：main 上同一批行已是新文字、相邻行还有 GUIDE 等后续改动，三方合并按冲突处理，cherry-pick 失败即 `--abort` 并中止整批。由于每次重试 X 都不是 main 祖先、`merge.replays` 也永远不会记它，冲突每次重现——合并死锁在 X 上。

本质：幂等判定停留在「提交 hash」层面，缺少「改动内容是否已在 main」这一层判定。文档合并（`i_mergeDocsCommitIntoMain`）同样只认 hash 类证据，但文档提交按流程总会在合并前重放，所以问题只在挑选合并这一侧爆发。

另一个必须一起修的联动点：发布创建与预检的条目包含性核验（`scripts/lib/build-publish.mjs` 的 `f_assertItemsIncluded`）与合并用同一套 hash 类证据（main 祖先 / `merge.replays` 重放祖先）。只修合并会把死锁从「合并入 main」步平移到「创建发布」步——版本合并成功，发布检查报「条目 X 的提交未包含在主分支」。所以「已包含」必须留下可被发布核验消费的证据。

## 方案

**开源选型（REQ-20260909-015）**：无合适开源库——本问题是本项目合并流程内的判定策略，操作对象是自家 Git 仓库与版本账本，Git 原生命令（`cherry-pick`、`diff`、`show`、`log -S` 等）加上既有 `build-git.mjs` 编排模式已覆盖全部所需能力，引入依赖反而增加边界。沿用纯自研。

核心改动都在 `scripts/lib/build-git.mjs` 的 `i_mergeIsolatedIntoMain` 冲突分支，分四步：

### 1. 冲突时先做「已包含探测」，再决定报不报冲突

cherry-pick 失败后（含「重放结果为空提交」这一形态——改动全部已在 main 时 Git 会拒绝创建空提交，同样走到失败分支），在隔离工作树内按序探测：

1. 收集未合并文件（`git diff --name-only --diff-filter=U`）。
2. **内容包含性校验（防误判关键）**：对每个未合并文件，比较「X 相对其父提交的改动」与「main 当前文件内容」——X 新增/改写后的每一行都已在 main 文件中、X 删除的旧行已不在 main 文件中（行内容级核对，用 `git show <commit>:<file>` 取三方各版本）。校验通过才可能判「已包含」；任一行对不上（例如两边把同一处改成了不同内容，或 X 有一半改动没进 main）即判定为真实冲突。这一步落实 README 预期 2 的「只用于改动确实已在 main 的情况」——没有它，「按 main 现状保留后无差异」会把与 main 互不兼容的冲突也误判成已包含，静默丢弃提交的改动。
3. 把未合并文件按 main 现状保留（`git checkout --ours -- <files>`），然后看整树剩余差异（`git diff HEAD`，含已暂存部分）：
   - 无剩余差异 + 内容包含性校验通过 → X 的改动全部已在 main，记「已包含」，清理 cherry-pick 现场（`cherry-pick --abort` 即可，内容与 main 一致不会丢东西），**不 break**，继续下一条提交。
   - 有剩余差异或校验不过 → 沿现有路径 `cherry-pick --abort` 并报冲突（提交号、冲突文件、原因，文案不变）。

「重放结果为空提交」形态没有未合并文件，用结构信号识别：失败发生时 cherry-pick 序列器状态存在（`git rev-parse --git-path sequencer`）且工作树/索引相对 HEAD 干净，才算空提交形态；索引被占用等未真正开始合并的失败不满足该组合，照旧按错误报出，防止把没执行过的合并误判成已包含。

### 2. 「已包含」落证据：复用 `merge.replays` 账本，加来源标记

已包含的提交不产生重放提交，但必须留证据给两处消费（重试幂等 + 发布包含性核验）。建议直接复用 `merge.replays = [{ itemId, original, replayed }]` 结构（`i_saveMergeReplays` 已按 original 去重累积、server 已透传），加来源标记字段：

```js
{ itemId, original: <X 的 hash>, replayed: <依据提交 hash>, via: 'content' }
```

`replayed` 指向「把这段内容带进 main 的那个提交」（下节定位）。这样：

- 发布核验 `f_assertItemsIncluded` 现有逻辑零改动即可放行（它只检查 `replayed` 是否 main 祖先，来源标记对它透明）；
- `merge.replays` 语义从「重放证据」扩展为「合入证据」，来源字段区分「replay（真重放）」与「content（内容已包含）」，UI 与排查按标记区分展示；
- 发布冻结输入（`run.frozen.replays`）与「额外提交」排除列表自然带上依据提交，行为一致。

依据提交定位（best-effort，不阻塞已包含判定）：对 X 改动文件的新增行用 pickaxe 在 main 历史定位引入提交（`git log -1 --format=%H -S'<新增行>' main -- <file>`，取最新命中且为 main 祖先者），多个文件去重；定位失败（多候选、无命中等）时依据字段留空，UI 退化为展示判定事实「冲突文件按 main 现状保留后无剩余差异」。判定本身不依赖依据提交——找不到依据也要放行，卡人的是误报冲突，不是依据展示。

### 3. 结果落盘与 UI 展示（EXPECT-04）

- `i_finishMerge`（build-store）把结果行的已包含信息聚合到条目：新增条目级字段（建议 `mergedVia: 'content'` + `mergeBasis`（依据短描述，含依据提交短 hash 或「按 main 现状保留后无剩余差异」），命名实现时可调）。已包含按合并成功处理（写 `mergedAt`），重试幂等随之成立：重试的 pending 集合不再包含它。
- 发布页关联条目行：全部提交均已包含的条目显示「已包含」徽标，title 带依据；混合条目沿用普通「已合并入 main」。合并完成说明行保持现状（已包含不计入重放证据条数）。
- 新增文案（徽标文字、title）在 `scripts/web/i18n.js` 同步中英文（BUG-20260912-001），并跑 i18n 相关测试。

### 4. 涉及文件清单（开发实现参考）

| 文件 | 改动 |
| --- | --- |
| scripts/lib/build-git.mjs | `i_mergeIsolatedIntoMain` 冲突分支加「已包含探测」（上文第 1、2 步），结果行带 `alreadyIncluded` + 依据字段 |
| scripts/lib/build-store.mjs | `i_finishMerge` 聚合条目级已包含字段与依据；`i_saveMergeReplays` 接受 `via` 标记（去重口径不变） |
| scripts/web/build.js | 条目行「已包含」徽标 + title 依据；失败态下已包含条目保持徽标 |
| scripts/web/i18n.js | 新增文案中英文同步 |
| scripts/tests/ui/build/…（本单新增用例） | 红灯用例随分析交付，开发实现后转绿 |

## 风险与边界

- **误判方向不对称**：把真实冲突判成「已包含」会静默丢改动（严重），把已包含判成冲突会让用户再卡一次（可恢复）。内容包含性校验（第 1 步第 2 项）按从严方向设计：行级核对有一行对不上就报冲突。由此产生的已知边界——X 删除的旧行若在 main 文件其他位置巧合出现，会被从严判为冲突（安全方向，不丢数据）。
- **行级校验的适用范围**：按文本文件逐行核对设计；二进制文件、纯模式（mode）变更、重命名类改动不在行核对范围内，命中时从严报冲突（现状行为），不扩展本单范围。
- **多行 hunk / 相邻改动**：incident 现场 main 上有相邻行新增（GUIDE），行级核对只看「X 自己新增/删除了哪些行」，不受 main 侧额外相邻改动影响；这也是选行核对而非补丁等价（patch-id）的原因——相邻上下文一变 patch-id 就对不上。
- **重试幂等不依赖落账也成立**：探测是确定性判定（main 内容不变则结论不变），即使版本记录丢失，重试重新探测仍得出「已包含」，不会重复 cherry-pick；落账是给发布核验与 UI 用的。
- **文档合并侧不改**：`i_mergeDocsCommitIntoMain` 的幂等口径维持现状（文档提交按流程总在合并步前重放，无本单现场）；若后续发现对称问题另立条目。
- **依据定位是 best-effort**：pickaxe 定位失败不阻塞已包含判定与合并推进；依据展示退化为判定事实说明。发布核验消费的是 `replayed` 指向的依据提交，定位失败时该字段为空——此时发布核验回退到现状报错路径（可接受：依据可定位是常态，incident 现场 `-S` 能命中 9e4d14e0）。
