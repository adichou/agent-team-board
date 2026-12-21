# 设计 — BUG-20261221-005 发布自动完成因条目文档未提交而跳过的条目，事后把文档提交了也没有补做完成的入口，只能停在已合入

> 分析阶段细化，开发按本方案实施；人可随时批注。

## 引入来源（源单）

- 引入来源：BUG-20261210-006（条目置为完成后，看板目录里仍留有该条目未提交的文档）

引入说明：该 Bug 的修复加了「完成入口残留防呆」——条目目录里有未提交文档时拒绝置为完成。发布自动完成调用同一个入口，遇到残留就只跳过本条目、把报错原文记进运行记录。这个防呆本身是对的；缺口在于它给出的出路「重试完成」在发布运行成功之后不存在。

## 根因分析

三件事叠在一起：

1. **防呆规则**（`scripts/lib/core.mjs`，`i_completeItemOnRelease` 内，BUG-20261210-006）：条目目录有未提交文档时抛错，发布自动完成捕获后跳过该条目。发布不阻塞，这是有意的设计。
2. **补做路径只有一条**（`scripts/lib/build-publish.mjs` 第⑫步「版本计划置为已发布」，BUG-20261218-020 加的范围口径）：发布运行重试时，如果重新经过这一步，会再跑一遍自动完成（`f_autoCompleteVersionItems`）。
3. **成功后不能重试**（`build-publish.mjs` `i_start`）：只有草稿、失败、已取消的运行可以再次发布。发布成功后这条路径就关了。

另外已合入条目按规则没有人工置为已完成的入口，所以三条路都走不通。错误提示里的「重试完成」只适用于「发布运行还没结束」这一种情况，对已成功的发布是误导。

登记时的核对：运行记录 `BPUB-83a742bf…` 的 `autoDone` 里 9 条跳过记录逐个点名了残留文件；发布范围固化文件 `items.json` 的 158 个条目里这 9 个都在；这 13 个文件的未提交改动都是 12 月 18 日的实质性文档修订。

## 方案

一句话：给「已发布版本的被跳过条目」一个独立的补做入口——发布页展示跳过清单 + 「补做完成」按钮，后端新增补做动作，逐个重走条目完成这一步；不经过发布运行重试，不触发任何发布动作。

### 后端：发布运行新增补做动作

- **新函数 `i_completeSkippedItems(dataDir, root, id)`**（`scripts/lib/build-publish.mjs`）：
  1. 读运行记录；运行状态不是 `succeeded` 时抛 `i_AtbError`「只有发布成功的运行才能补做完成（当前状态 X）」——EXPECT-05 的拒绝口径。
  2. 读该版本固化清单 `runtime/builds/versions/<bldId>/items.json`；缺失或没有条目时抛错「发布范围固化清单缺失，无法补做完成」（正常走不到：面板只在有跳过时出现）。
  3. 遍历固化清单条目（消费 `items.json`，不重算范围——EXPECT-03 的「只针对本次发布固化范围」由此保证），逐条分支，与 `f_autoCompleteVersionItems` 同口径：
     - 看板缺失：跳过「条目不在看板中」；
     - 已完成：跳过「已是已完成，幂等跳过」；
     - 非已合入：跳过「当前状态 X（非已合入），不流转」；
     - 已合入：调 `i_completeItemOnRelease(dataDir, id, { by: 'release', note: '发布成功自动完成（版本 <bldId> v<version>）' })`——历史留痕自动带版本号（EXPECT-02）；抛错（残留防呆等）按保守口径跳过并把报错原文（≤300 字）记入跳过原因。
  4. 结果写运行记录新字段 `r.autoDoneRedo = { at, completed: [], skipped: [{ itemId, reason }] }`——原 `autoDone` 不改写（发布当时的跳过记录是原始事实留痕，EXPECT-03）；函数返回更新后的运行记录。
  5. 全程只写条目状态文件与运行记录，不执行任何 git / npm 命令（EXPECT-04 由实现构造保证）；建议把第 3 步的逐条分支抽成与 `f_autoCompleteVersionItems` 共用的私有 helper，两处消费同一份口径，避免复制分叉。
- **API 路由**（`scripts/lib/build-publish-api.mjs`）：`POST /api/build-publish/run/<BPUB-id>/complete-skipped`。注意把 `complete-skipped` 加进 `i_assertUnpublished` 的豁免清单（现在豁免 `open / query / upload`）——补做的对象就是已发布版本，不豁免会被「已发布写守卫」拦下；豁免只放行本动作，其余动作守卫不变。

### 前端：发布页跳过面板与补做按钮

- **`scripts/web/build.js` `renderReleasePane`**：`latest.status === 'succeeded'` 时取展示清单——优先 `latest.autoDoneRedo`（补做后的最新事实），没有则用 `latest.autoDone`（发布当时的结果）；清单非空时在成功提示与操作区之间渲染「发布自动完成跳过的条目」面板：标题、说明一句、逐条「条目编号 + 跳过原因」行、`data-rel-complete-skipped="<runId>"` 的「补做完成」按钮；清单为空（无跳过，或补做后全部完成）时整个面板不渲染。
- **`scripts/web/actions/build.mjs` 新增 `doCompleteSkipped(runId)`**：POST `complete-skipped` → 成功后提示「补做完成：完成 X 个，仍跳过 Y 个」（X/Y 取响应里 `autoDoneRedo` 两清单长度）→ `ensureReleaseData(true)` 刷新并 `render()`；失败走既有 `toast('✕ …', true)` 错误提示。在途期间按钮禁用，防重复点击造成并发补做（补做本身幂等，禁用只为反馈清晰）。
- **事件绑定**（`build.js` bind 区）：`[data-rel-complete-skipped]` 与既有 `[data-rel-query]` 同款循环绑定，调 `buildActions().doCompleteSkipped(...)`。

### 文案修正与中英文同步

- **`scripts/lib/core.mjs` `i_completeItemOnRelease` 的残留防呆文案**：句尾「请先收口提交或人工核对移除后重试完成」改为「请先收口提交或人工核对移除，再在发布页点「补做完成」」——这句原文会作为跳过原因落进 `autoDone.skipped` 与新面板，必须与实际入口相符（EXPECT-07）。`i_setStatus` 人工完成路径的同类文案不动：那条路径的「重试完成」仍然真实存在（未上报条目人工置完成）。
- **`scripts/web/i18n.js`** 新增词条（EXPECT-06），静态 EN 三条 + 动态 EN_DYNAMIC 一条：

  | 中文（键） | 类型 | 英文 |
  | --- | --- | --- |
  | `发布自动完成跳过的条目` | EN | `Items the release auto-complete skipped` |
  | `以下条目发布成功时未能自动完成，原因见各条说明；文档收口提交后可点「补做完成」。` | EN | `These items could not be auto-completed when the release succeeded; commit or clean up their pending docs, then click "Redo auto-complete".` |
  | `补做完成` | EN | `Redo auto-complete` |
  | `补做完成：完成 ◇ 个，仍跳过 ◇ 个` | EN_DYNAMIC | `Redo complete: $1 completed, $2 still skipped` |

  跳过原因行是服务端数据（用户可见的原始报错），按既有口径原样透传不翻译。

### 界面设计

布局沿用发布页签既有结构（`.bld-release-pane`，发布动作清单之下），不新开页签：

- **位置**：`renderReleasePane` 里「发布成功：vX（main 已打标签并推送…）」成功提示之后、`rel-actions` 操作区之前；仅在最新运行 `succeeded` 且展示清单非空时出现。
- **信息层级**：面板标题（加粗小标题「发布自动完成跳过的条目」）→ 一句说明（指引先收口再补做）→ 条目清单（每行：条目编号粗体 + 跳过原因说明文字，原因长可换行）→ 主按钮「补做完成」（`.btn primary`，与「发布」同层级主操作）。
- **状态**：
  - 正常态（有跳过）：如上呈现；
  - 补做中：按钮禁用、文字不变（补做通常秒级完成，不加 spinner）；
  - 补做后部分完成：清单只留仍跳过的条目（读 `autoDoneRedo.skipped`），已完成条目消失，toast 报完成 / 仍跳过计数；
  - 补做后全部完成：清单为空 → 面板整体不渲染（版本详情回到干净的成功态）；
  - 补做失败：toast 显示服务端错误原文，面板保持原样可重试。
- **不改动**：版本计划条目页签、发布动作清单、npm 查询 / 补传面板、其他版本的状态展示都不动；无跳过的历史版本发布页外观零变化。

三个状态（待补做 / 补做后仍有残留 / 全部完成面板收起）的可交互演示见条目目录 [ui-demo.html](./ui-demo.html)。

### 开源选型（REQ-20260909-015）

本单不引入任何新开源库：全部改动是对本仓库既有函数的复用与胶水（`i_completeItemOnRelease`、`f_autoCompleteVersionItems` 的分支口径、既有 API 路由与前端渲染模式），没有可对应的成熟开源库，不新增依赖，不建 licenses.md。

## 用例影响与既有用例反查

被改动入口：① 新增 `i_completeSkippedItems`（新函数，无既有调用方）；② `i_buildPublishApi` 新增 action 并扩 `i_assertUnpublished` 豁免清单；③ `i_completeItemOnRelease` 残留文案句尾；④ `renderReleasePane` 追加面板节点；⑤ `i18n.js` 追加词条。按入口反查全部调用痕迹：

| 既有用例 | 是否受影响 | 核查依据 |
| --- | --- | --- |
| `scripts/tests/ui/build/release-autodone-scope-bug-20261218-020.test.mjs` | 不受影响 | 断言 `autoDone.completed` 与固化清单内容，夹具无残留、不断言跳过原因文案；http 驱动不读发布页 DOM，追加面板节点不触及 |
| `scripts/tests/bin/agent/board-residue-on-done-bug-20261210-006.test.mjs` | 不受影响 | 走 `i_setStatus` 人工完成路径的残留拦截（另一处文案，本单明确不改）；不触发布自动完成 |
| `scripts/tests/ui/build/release-uncommitted-docs-req-20261220-010.test.mjs` | 不受影响 | 断言第⑦步 dev-clean 检查的 detail 文案，与完成防呆文案无关 |
| 发布页 UI 用例（`release-info-layout-*`、`release-auto-refresh-*`、`release-skipped-npm-*`、`release-remote-links-*`、`build-published-lock-*`） | 不受影响 | 全部按具体 locator / 按钮名断言，无整页文本相等断言（已反查 `innerText` 使用面）；新面板是追加节点，既有定位不受位移影响；这些用例的夹具 `autoDone` 无 skipped 或无运行，面板不出现 |
| `scripts/tests/ui/i18n/i18n-wiring.test.mjs`、`scripts/tests/ui/site/i18n-dict-node-*` | 不受影响 | 断言 i18n 接线结构与既有词条行为；追加词条不改既有键 |
| `release-publish-auth-*`、`release-run-steps-*`、`release-stack-support-*` 等 http 发布链路用例 | 不受影响 | 不触及新 action 与豁免清单里的既有动作；`i_assertUnpublished` 对既有动作的拦截口径不变 |

开发阶段注意：若实现时把逐条完成分支抽成共用 helper 改动了 `f_autoCompleteVersionItems` 的行为路径，须复跑 `release-autodone-scope-bug-20261218-020.test.mjs` 全部用例确认既有口径（幂等跳过、非已合入不流转）不回退。

## 实施记录（开发阶段，2026-12-21）

按上述方案实施完毕，与方案的一点差异如实说明：

- **后端**：`scripts/lib/build-publish.mjs` 新增导出 `i_completeSkippedItems(dataDir, root, id)`；逐条完成分支按方案抽成共用私有 helper `f_completeItemRow`（发布自动完成 `f_autoCompleteVersionItems` 与补做消费同一份口径），分支行为与原有路径逐字一致（幂等跳过、非已合入不流转、报错原文 ≤300 字留原因、控制台警告文案不变）；`root` 参数保留为调用形态对称，实现未用到。固化清单读 `runtime/builds/versions/<bldId>/items.json`，缺失或为空抛「发布范围固化清单缺失，无法补做完成」。
- **API**：`scripts/lib/build-publish-api.mjs` 新增 `POST /api/build-publish/run/<BPUB-id>/complete-skipped`，`complete-skipped` 已加入 `i_assertUnpublished` 豁免清单（既有动作的拦截口径不变）。
- **文案**：`scripts/lib/core.mjs` `i_completeItemOnRelease` 残留防呆句尾改为「请先收口提交或人工核对移除，再在发布页点「补做完成」」；`i_setStatus` 人工完成路径文案未动（该路径「重试完成」仍真实存在）。
- **前端**：`scripts/web/build.js` 新增 `relSkippedPanel`（展示清单优先读 `autoDoneRedo.skipped`、回落 `autoDone.skipped`，非空才渲染；「补做完成」按钮 `data-rel-complete-skipped`，补做在途 `busyRedo` 禁用）并插在 npm 出口面板之后、操作区之前；`[data-rel-complete-skipped]` 与既有发布按钮同款循环绑定；已发布只读锁（`VERSION_WRITE_CONTROLS`）不含新按钮，点补做不受锁拦。
- **动作**：`scripts/web/actions/build.mjs` 新增 `doCompleteSkipped(runId)`（POST 后按响应 `autoDoneRedo` 计数提示「补做完成：完成 X 个，仍跳过 Y 个」，刷新发布数据并 render；失败 toast 服务端错误原文；已导出进 action 工厂）。
- **i18n**：`scripts/web/i18n.js` 按方案词条表新增静态 EN 三条与 EN_DYNAMIC 一条。
- **验证**：本单 6 例全绿（`node --test scripts/tests/ui/build/release-autodone-redo-bug-20261221-005.test.mjs`）；界面用例稳定性复核：单跑连续 3 轮 6/6 通过、与同族 `release-autodone-scope-bug-20261218-020` 并行跑 8/8 通过；`npm run lint` 0 错误 0 警告。既有受影响用例按 design.md「用例影响与既有用例反查」复跑全绿：`board-residue-on-done-bug-20261210-006`、`build-published-lock-bug-20261216-020`、`release-autodone-scope-bug-20261218-020`（抽 helper 涉及 `f_autoCompleteVersionItems` 行为路径）、发布页既有 UI 用例 4 个文件共 17 例（`release-auto-refresh` / `release-info-layout` / `release-info-tabs` / `release-skipped-npm`）。

## 风险与边界

- **补做不是发布重放**：补做只消费固化 `items.json` 与当前看板状态，不读发布标签、不跑 git——「发布范围外后来才合入的条目」不会被误完成（SC-03 用发布后才翻成已合入的计划内条目钉死这一点）。
- **残留防呆语义不变**：`i_completeItemOnRelease` 的拦截逻辑一行不动，只改报错句尾指引；残留仍在时补做照旧跳过，不会为「能补做」放宽防呆。
- **并发**：补做与发布运行共用 `i_completeItemOnRelease` 的幂等与守卫；补做动作本身无长任务，不需要接入发布运行的活动锁；前端按钮禁用防抖已覆盖重复点击。
- **历史数据**：v2.0.2 停在「已合入」的 9 个条目在修复上线后可直接用新入口补做，不需要迁移脚本；它们中间若有条目文档仍有未提交改动，按面板提示先收口再补做。
