# 设计 — BUG-20261216-020 选中已发布版本时「＋ 新建版本」按钮被禁用，点不了；清单对比行与条目跳转也被一并锁住

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- **源单**：REQ-20261215-004（发布模块整体流程优化），引入提交 `b1336ad30`。
- **引入了什么**：该单重做版本页签时加了「已发布只读锁」。`scripts/web/build.js` 的 `VERSION_WRITE_CONTROLS` 清单里列了 11 类控件，`lockPublishedControls` 对每个控件调用 `controlVersion` 判断归属版本：控件在某个版本的卡片（`[data-ver-id]`）内就算该版本的，否则回落到「当前选中的版本」。
- **问题所在**：「＋ 新建版本」（`#bldNewBtn`）和新建面板里的输入框、创建按钮不在任何版本卡片内，是全局操作；清单对比的文件行、重试按钮、条目跳转也是只读的查看动作。它们都被列进了受控清单，只要当前选中的是已发布版本，就全部被禁用并拦截点击。
- **当前触发条件**：看板上只有一个版本计划且已发布（2.0.1），它默认被选中，于是按钮一直是灰的。

## 修复方向

1. 把全局操作从只读锁里拿出来：`#bldNewBtn`、`#bldCreateBtn`、`#bldNewVersion` 不受版本是否已发布影响。
2. 只读的查看动作（`[data-diff-file]`、`[data-diff-retry]`、`[data-goto-item]`）一并解锁（人工于 2026-12-16 确认）。只读锁的本意是「已发布版本不能改」，查看差异和打开条目详情不修改任何数据。
3. 真正的写操作（删除版本、编辑基本信息、发起发布）保持锁定不变；发布续跑的豁免（npm 查询 / 验证 / 重试）不变。

## 为什么没有测试发现

- 全部测试文件里没有任何用例引用 `#bldNewBtn`，新建版本面板的打开路径没有被点过。
- 没有用例覆盖已发布只读锁本身：没有「选中已发布版本 → 哪些控件应禁用、哪些应可用」的断言。
- REQ-20261215-004 的发布流程用例里，版本都处于未发布状态，锁从未触发。
- 修复时需补两类用例：① 已发布版本选中时「＋ 新建版本」可点并能打开面板；② 已发布版本下逐项列出应禁用与应可用的控件。

## 风险与边界

- 只改前端控件的归属判断，不动服务端。
- 已发布版本的删除、编辑、发起发布仍必须锁住，回归用例要覆盖。

## 实施记录（2026-12-16，dev-7）

### 工作区合流冲突的处理（2026-12-16 再次分析补记）

开发上报后退回分析期间，dev 合入了 REQ-20261216-016（清单对比左右分栏改版），本单工作区停放时 `scripts/web/build.js` 留有未解决的合并冲突标记（导致 lint 解析报错、用例无法跑）。再次分析按两侧合并解决了这一处冲突：保留 dev 侧新增的 `[data-diff-retry-file]` 重试与 `[data-dv-unfold]` 折叠段展开绑定，同时保留本单的 `atb:open-item` 条目跳转通道与说明注释；未改动任何一方的业务逻辑。冲突解决后 lint 0 错 0 警告，本单 4 例全绿；SC-03 的交互断言随 016 新口径（点选 + 右栏详情，aria-selected）同步修订。

### 改动一：收窄只读锁清单（scripts/web/build.js）

`VERSION_WRITE_CONTROLS` 从 10 个选择器收窄到 4 个，只保留版本内的写控件：`#bldEditInfo`、`[data-ver-delete]`、`#bldDeleteGo`、`[data-rel-start]`。移出清单的 6 类控件不再被 `lockPublishedControls` 禁用、不再被 `stopPublishedEvent` 拦截点击：

- 全局操作：`#bldNewBtn`（＋ 新建版本）、`#bldCreateBtn`（创建版本计划）、`#bldNewVersion`（版本号输入框）——不在任何版本卡片内，`controlVersion` 对它们回落到「当前选中的版本」，正是选中已发布版本时被误锁的原因。
- 只读查看：`[data-diff-file]`（清单对比文件行）、`[data-diff-retry]`（对比重试）、`[data-goto-item]`（条目详情跳转）——人工 2026-12-16 确认口径一并解锁。

写锁回归保持不变：已发布版本选中时删除入口（渲染态自带 disabled + 只读 title）与发布按钮（捕获拦截）仍锁定；发布续跑豁免（npm 查询 / 验证 / 重试，`npmResumeControl`）不变；`controlVersion` 的回落逻辑不动（删除确认弹窗等其余控件仍依赖它）。

### 改动二：修复条目跳转通道（附带发现，同属「跳转可点」口径）

解锁 `[data-goto-item]` 后自测发现点击仍是空操作：原绑定调用 `window.ATBActions?.application?.app?.openDrawer?.(...)`，而 `window.ATBActions.application` 是 action 工厂对象（只有 `createApplicationActions` 等创建方法）、没有 `.app` 实例属性，可选链恒为 undefined——即使锁不存在该跳转也从未生效（同类陷阱先例见 `scripts/web/actions/application.mjs` 轮询回调注释「直接取 .scheduledRelease 恒 undefined」）。改为派发 app.js 官方监听的全局事件 `atb:open-item`（`scripts/web/app.js` 监听端：切状态视图并 `openDrawer(id)`，与批量面板条目跳转同一行为口径），与 build.js 既有的 `atb:build-state` 事件解耦风格一致。

### 测试种子口径（用例文档同步说明）

已发布状态不能在 version.json 里直接 seed `release.published`——服务端 `/api/build/state` 会用发布账本推导结果覆盖 `release` 字段（`i_publishedByBld`）。用例按确认态种子：version.json 写 `release: { confirmedAt }`，`i_isReleased` 判定已发布、服务端回填 `release.published = true`，与线上已发布版本的读取形态同源。

### 验证记录

- `npm run lint`：0 错误 0 警告。
- 本单用例 `scripts/tests/ui/build/build-published-lock-bug-20261216-020.test.mjs` 4 例：单跑连续 10 遍全绿（40 例次）；与相邻同族 6 个测试文件并行跑一次 27 例全绿（界面用例稳定性复核通过）。
- 同目录既有用例回归：`scripts/tests/ui/build/` 全部 42 例绿；引用 `#buildView` 的 `ui/project/project.test.mjs`、`ui/site/` 两个布局文件 45 例绿。

### 验证记录（2026-12-17 复工复核，dev-c）

再次分析轮合流冲突解决后重新领取，在当前工作区（分支 `atb/BUG-20261216-020`，含冲突解决与 SC-03 口径修订）整轮复验：

- `npm run lint`：0 错误 0 警告（`eslint . --max-warnings 0`，退出码 0）。
- 本单 4 例：单跑连续 5 遍全绿（20 例次）；与相邻同族 6 个测试文件并行跑一次 23 例全绿（同族用例总数随 dev 演进较上轮 27 例有变化，全部通过）；`scripts/tests/ui/build/` 全目录回归 49 例绿（含 REQ-20261216-016 / 018 合入后的新增用例）。
- 改动范围核对：工作区脏文件仅 `scripts/web/build.js`（锁清单收窄 + 冲突解决 + 条目跳转事件通道）与本单测试文件，无归属不明改动。

### 合回冲突解决（dev-fix-serial，2026-12-17）

第二轮合回仍报同步冲突，根因是工作区合并起点过期（dev 又落了 BUG-20261216-016 修复与 REQ-20261216-018 识别规则改版）。对最新 dev（410839954）重新合并，解决 scripts/web/build.js 两处冲突：写锁清单维持本单确认的 4 写控件收窄口径（全局新建 / 清单对比行 / 条目跳转维持移出，注释保留 015 / BUG-20261216-016 / 本单三处出处）；条目跳转保留本单 atb:open-item 事件通道，dev 侧 018 的手动补充绑定原样并入。验证（合并提交 d1823ed8f）：lint 0 错 0 警；本单 4 例中 3 例绿（SC-01 / SC-02 / SC-04），SC-03 因 018 已确认的识别规则改版（识别不到项目配置文件时三类只列手动添加，夹具无配置播种的 README 变更不再默认归类）与本单夹具口径时序错位而失败——属用例与规格的时序冲突而非合并代码缺陷（018 规范用例在本工作区全绿），待用例修订流程处置；另有 4 例 dev 上已存在的同族失败（release-diff-bug-20261216-018 三例、016 布局 SC-01）与本单无关，已在主仓库 dev 原样复现。明细见 test-report.md。
