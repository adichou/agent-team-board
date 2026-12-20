# 设计 — REQ-20261216-017 清单对比要提供一个按钮，点击后生成并复制一段提示词，让用户可以发给 Agent 让 Agent 分析这次的变更的详细情况，会对应用的用户有哪些影响，这些变更都来自哪些需求

> 由 Agent 在 /dev 开发前补充，人可随时批注。本节下方「实施记录（dev-19，2026-12-16）」为开发阶段的实施要点与验证记录。

## 背景

「清单对比」页签（REQ-20261215-004）已能以 main 为基准列出三类发布文件变更；发布前人工想弄清「改了什么、对用户有什么影响、来自哪些需求」，适合交给 AI Agent，但提示词要人工手写、手抄变更清单。

## 方案

（技术选型、接口设计、影响面）

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

本单不引入新开源库：提示词拼装是纯字符串组装，剪贴板写入复用项目既有 litenvi-node 剪贴板门面
（`scripts/web/actions/clipboard.mjs`，与确认面板等既有复制同通道），无 licenses.md。

## 实施记录（dev-19，2026-12-16）

### 服务端

- `scripts/lib/release-inspect.mjs` 新增 `i_releaseDiffPrompt(dataDir, root, id)`：与清单对比同源
  （同一 `f_releaseDiff` 分类与 `targetBranch` → main 解析），按版本记录拼装提示词，六要素齐备
  （角色与只读约束 / 项目根与版本 / 对比基准 / 三类清单含 A·M·D 标记 / 三项分析任务与溯源方法
  `git diff 基准..dev -- 路径`、`git log 基准..dev --oneline`、`atb commit which` / 关联条目线索，
  无关联条目如实注明），末尾要求按「变更详情 / 用户影响 / 来源需求」三节输出。提示词以中文生成
  （英文界面只翻译界面文案，不翻译提示词内容）。编号非法 / 不存在由 `i_readVersion` 抛 AtbError → 400。
- `scripts/server.mjs` 注册 `POST /api/build/release-diff/prompt`（body `{ id }`，返回 `{ prompt }`）。
  只读生成、无写副作用，不走 `runPost` 的已发布守卫（已发布版本在界面随只读锁禁用入口）。

### 前端

- `scripts/web/build.js`：`diffPromptControl` 渲染按钮与成功 / 失败反馈 span；按钮在清单对比
  加载中 / 读取失败 / 三类全空三种不可用态均渲染（禁用 + title 写明原因），就绪且有变更时可点，
  请求进行中短暂禁用显示「复制中…」。说明文字（「以 main 为基准…」）维持只在就绪态渲染——
  页面契约用例以它作「对比数据就绪」等待信号，按钮单独成行不破坏该信号。`VERSION_WRITE_CONTROLS`
  加入 `[data-diff-prompt]`，已发布只读锁（`lockPublishedControls`）自动接管禁用与悬停说明。
- `scripts/web/actions/build.mjs`：新增 `copyDiffPrompt` 动作——请求生成接口 → `i_clipboardActions.writeText`
  门面直写（无 execCommand 降级，失败语义可注入可观测）→ 写 `state.diff.promptFeedback`；生成或写入失败
  都不出成功提示、原剪贴板保持原样，恢复可点后再点即重试；重复点击按新请求处理。`diffHasChanges`
  供视图层判定三类是否全空。`state.diff` 缓存扩展 `promptBusy` / `promptFeedback`（切版本即重置）。
- `scripts/web/style.css`：`.bld-diff-head`（说明与按钮两端排布，窄屏折行）与 `.bld-diff-prompt`
  （按钮 + 反馈内联）最小样式。
- `scripts/web/i18n.js`：新增静态词条 7 条（按钮 / 悬停说明 / 三种禁用态原因 / 复制中 / 成功反馈）
  与动态词条 `✕ 复制失败：◇`（失败原因原样透传），中英同步；`i18n-dict-node` 词典用例通过。

### 验证记录（lint + 本单关联用例，v2 口径）

- `npm run lint`：0 错误 0 警告。
- 服务端契约 `release-diff-prompt-req-20261216-017.test.mjs`：2/2 通过（六要素提示词 + 编号不存在 400）。
- 相邻同族 `release-diff-req-20261215-004` + `release-info-tabs-req-20261215-004` 并行：8/8 通过（既有行为无回归）。
- i18n 词典 `i18n-dict-node-req-20261208-005.test.mjs`：3/3 通过。
- 页面契约 `release-diff-prompt-ui-req-20261216-017.test.mjs`：SC-02 通过；SC-03 通过到失败反馈全部断言
  （「✕ 复制失败」出现、原剪贴板未被覆盖、无成功提示、按钮恢复可点）；单跑循环 3 轮结果形态完全一致（无偶发）。
  **SC-01 / SC-03 / SC-04 三例未绿，均为已确认用例自身缺陷（非实现问题）**，已按交回分析处理：
  1. SC-01 / SC-03 的剪贴板断言写的是 `expect.poll(() => i_clipboard(f)).toContain([子串数组])`——收到的
     值是字符串时 Playwright 的 `toContain` 只接受字符串（独立复现报「Matcher error: expected value must
     be a string if received value is a string」）；红灯阶段按钮计数断言先失败、该行从未被执行过，故登记时
     未暴露。失败输出里剪贴板全文可见：项目根、版本编号、三类文件路径、关联条目编号都在，内容本身正确。
  2. SC-04 播种 `{ release: { published: true } }`，但 `GET /api/build/state` 的 `release` 字段由
     `i_publishedByBld`（succeeded 发布运行）与 `i_isReleased`（`release.confirmedAt`）推导后整体覆盖，
     种子里的 `published` 标记到不了页面，预期锁定态不可达；仓库既有已发布播种口径是
     `release: { confirmedAt: … }`（同 `scheduled-release-remind-req-20261210-013.test.mjs`）。
  3. 临时诊断用例（跑后已删，不入库）证明实现满足规格语义：按合法断言形式复现 SC-01 全绿（剪贴板含
     全部关键事实 + 「✓ 已复制分析提示词」反馈）；按 `release.confirmedAt` 口径复现 SC-04 全绿
     （按钮禁用 + 悬停说明「已发布，版本计划仅可查看…」）。

以上三处已由再分析（refine-29，2026-12-16）复核修订：SC-01 / SC-03 剪贴板断言改字符串子串口径
（先等含项目根，再取全文逐项核对），SC-04 播种改 `release: { confirmedAt: … }`（仓库既有已发布
播种口径）；实现未动。修订后页面契约 4/4 通过（单跑 4 轮结果一致 + 与同族并行 14/14），
`npm run lint` 0 错误 0 警告，修订明细见 test-cases.md「用例修订记录」。

### 认领同步合并（dev-h，2026-12-17）

重新认领时系统把 dev 最新提交并入本单工作分支，`scripts/web/build.js` 与 `scripts/web/actions/build.mjs`
出现内容冲突：同族需求 REQ-20261216-016（清单对比改左文件列表 + 右差异详情分栏）已先合入 dev，
与本单按钮改的是同一片代码。解决口径是两边都保留——分栏布局、文件徽标、语义差异渲染（016）
与本单「复制分析提示词」按钮、复制动作、反馈状态（017）合并到同一渲染与事件接线里：说明文字
随就绪态渲染进顶部 `.bld-diff-head`（沿用 016 的「点左侧文件在右侧看」措辞），按钮挂在说明文字旁；
`data-diff-file` 点选走 016 的 `selectDiffFile`，`[data-diff-prompt]` 保留在本单复制动作上并保留在
已发布只读锁清单 `VERSION_WRITE_CONTROLS`。同步合并提交后按 v2 口径重新验证：

- `npm run lint`：0 错误 0 警告。
- 本单关联用例：服务端契约 `release-diff-prompt-req-20261216-017` 2/2；页面契约
  `release-diff-prompt-ui-req-20261216-017` 单跑 3 轮均 4/4（界面用例稳定性复核）。
- 同族并行（服务端契约 + 页面契约 + 016 分栏布局 + 既有 `release-diff-req-20261215-004`、
  `release-info-tabs-req-20261215-004`）：18/18 通过，016 分栏与本单按钮在同一页面共存无回归。
- i18n 词典 `i18n-dict-node-req-20261208-005`：3/3 通过（016 / 017 两批词条在合并后的
  `scripts/web/i18n.js` 里齐备，中英同步）。

### 合回冲突解决（dev-conflict-serial，2026-12-17）

第二轮合回仍报同步冲突，根因是工作区合并起点过期（dev 又落了 BUG-20261216-016 修复与 REQ-20261216-018 识别规则改版）。对最新 dev（410839954）重新合并，解决 server.mjs / actions/build.mjs / build.js / i18n.js 四处冲突，两侧功能并存：写锁清单沿用 dev 现行收窄口径并保留本单 `[data-diff-prompt]`；清单对比头部合并为「就绪态说明文字 + 018 添加文件按钮 + 本单复制按钮三态常渲染」；动作函数、diff 缓存字段、i18n 词条全部取并集。验证（合并提交 e84da75ba）：lint 0 错 0 警；本单 6 例中 4 例绿，两条 SC-01 因 018 已确认的 SPEC-09（写死路径表删除，commands/ 不再默认归类）与本单夹具播种口径时序错位而失败——属用例与规格的时序冲突而非合并代码缺陷，018 规范用例在本工作区全绿，待用例修订流程处置；另有 4 例 dev 上已存在的同族失败（bug-018 三例、016 布局 SC-01）与本单无关，已在主仓库 dev 原样复现。明细见 test-report.md。

## 风险与边界
