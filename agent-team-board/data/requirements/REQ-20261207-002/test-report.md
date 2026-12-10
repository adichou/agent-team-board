# 测试报告 — REQ-20261207-002 搜索结果面板改为全局任务的右侧弹窗面板

- 时间：2026-12-07T15:46:23.231Z
- 执行者：sess_f9c8cb96-3d47-4b54-838c-c28b5118f2fd
- 测试框架：litenvi-node UI 黑盒（lite 内存卷/git/http + Playwright）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261207-002
- 上报时工作区 HEAD：263d3ad67ff132d9bd4b02a814a614348425b909

搜索结果面板改版：面板从条目列表上方改为全局右侧弹窗（延迟 300ms 挂载防闪烁，远程搜索进行中不占版面）；面板互斥抑制（openGlobalPanel 关闭搜索面板）；搜索抽屉打开不再误触 /api/search（resQ 标记）；文件命中抽屉标题收窄选择器；done 列表 50 上限不再为搜索豁免；build/tasks 命中行打开对应版本/队列视图；文件-only 命中补截断与「另有 N 条项目文件命中」提示；i18n 新键 9 个 EN 同步。本轮 6+67+30=103 例全绿（含 refine-4 修订后重跑），lint 通过，用例修订均由分析轮完成。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-07T15:46:26.191Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261207-002 · 263d3ad67ff132d9bd4b02a814a614348425b909 · `npm run lint` · 通过（退出码 0）
- 2026-12-07T15:49:41.804Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261207-002 · 263d3ad67ff132d9bd4b02a814a614348425b909 · `node --test --test-name-pattern ^(?:SP-01 搜索打开右侧面板且列表不再收窄|SP-05 发布模块版本命中进面板且卡片不收窄|SP-02 面板按组展示命中数与行结构|SP-06 任务模块命中进面板且队列记录不过滤|SP-03 点击命中行打开详情且面板保持|SP-11 刷新后关键词恢复且面板重开|SP-04 关闭清空联动与全局面板互斥|SP-07 迟到旧响应不覆盖新词面板结果|SP-08 搜索失败面板报错与重试恢复|SP-09 无命中面板空态且列表不受影响|SP-10 子组超五十条截断提示)$ scripts/tests/ui/requirements/search-panel-req-20261207-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SP-01 搜索打开右侧面板且列表不再收窄
ok 2 - SP-02 面板按组展示命中数与行结构
ok 3 - SP-03 点击命中行打开详情且面板保持
ok 4 - SP-04 关闭清空联动与全局面板互斥
ok 5 - SP-05 发布模块版本命中进面板且卡片不收窄
ok 6 - SP-06 任务模块命中进面板且队列记录不过滤
ok 7 - SP-07 迟到旧响应不覆盖新词面板结果
ok 8 - SP-08 搜索失败面板报错与重试恢复
ok 9 - SP-09 无命中面板空态且列表不受影响
ok 10 - SP-10 子组超五十条截断提示
ok 11 - SP-11 刷新后关键词恢复且面板重开
````

- 2026-12-07T15:49:47.329Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261207-002 · 263d3ad67ff132d9bd4b02a814a614348425b909 · `node --test --test-name-pattern ^(?:SC-REQ-LIST-05 搜索标题和编号并清除|SC-REQ-LIST-08 已完成上限和历史定位|SC-REQ-LIST-06 文档命中可打开对应说明|SC-REQ-LIST-07 搜索空态与失败重试|SC-REQ-LIST-13 搜索重查失败保留既有结果)$ scripts/tests/ui/requirements/requirements-list.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-REQ-LIST-05 搜索标题和编号并清除
ok 2 - SC-REQ-LIST-06 文档命中可打开对应说明
ok 3 - SC-REQ-LIST-07 搜索空态与失败重试
ok 4 - SC-REQ-LIST-08 已完成上限和历史定位
ok 5 - SC-REQ-LIST-13 搜索重查失败保留既有结果
````

- 2026-12-07T15:49:51.069Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261207-002 · 263d3ad67ff132d9bd4b02a814a614348425b909 · `node --test --test-name-pattern ^(?:SC-REQ-BATCH-02 搜索不收窄列表与勾选池)$ scripts/tests/ui/requirements/requirements-batch.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-REQ-BATCH-02 搜索不收窄列表与勾选池
````

- 2026-12-07T15:49:52.891Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261207-002 · 263d3ad67ff132d9bd4b02a814a614348425b909 · `node --test --test-name-pattern ^(?:SC-REQ-TASK-02 AI 分析创建与提示词复制不受搜索勾选收窄)$ scripts/tests/ui/requirements/requirements-tasks.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-REQ-TASK-02 AI 分析创建与提示词复制不受搜索勾选收窄
````

- 2026-12-07T15:49:54.607Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261207-002 · 263d3ad67ff132d9bd4b02a814a614348425b909 · `node --test --test-name-pattern ^(?:SC-TASK-19 任务命中进面板且队列记录不过滤|仅分析批次的任务命中进面板且队列记录不过滤)$ scripts/tests/ui/tasks/tasks.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-TASK-19 任务命中进面板且队列记录不过滤
ok 2 - 仅分析批次的任务命中进面板且队列记录不过滤
````

- 2026-12-07T15:49:57.018Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261207-002 · 263d3ad67ff132d9bd4b02a814a614348425b909 · `node --test --test-name-pattern ^(?:SC-06 空输入点击外部或Esc收起而有内容时不收起|SC-07 刷新后有关键词直接展开而无关键词保持收起|SC-08 搜索失败保留关键词并保持展开且重试后恢复)$ scripts/tests/ui/site/layout-req-20261124-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-06 空输入点击外部或Esc收起而有内容时不收起
ok 2 - SC-07 刷新后有关键词直接展开而无关键词保持收起
ok 3 - SC-08 搜索失败保留关键词并保持展开且重试后恢复
````

- 2026-12-07T15:49:59.642Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261207-002 · 263d3ad67ff132d9bd4b02a814a614348425b909 · `node --test --test-name-pattern ^(?:历史留痕不进入页面文档页签和搜索)$ scripts/tests/ui/tasks/confirm-runtime-traces.test.mjs` · 通过（退出码 0）

````text
ok 1 - 历史留痕不进入页面文档页签和搜索
````

- 2026-12-07T15:50:01.383Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261207-002 · 263d3ad67ff132d9bd4b02a814a614348425b909 · `node --test --test-name-pattern ^(?:SC-SEARCH-01 单号片段跨类型命中大小写不敏感|SC-SEARCH-02 标题关键词跨类型精确命中|SC-SEARCH-03 文档双命中结构与行号正文|SC-SEARCH-04 H1 不算内容命中|SC-SEARCH-07 每类五十条截断与页面提示)$ scripts/tests/ui/requirements/search-api.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-SEARCH-01 单号片段跨类型命中大小写不敏感
ok 2 - SC-SEARCH-02 标题关键词跨类型精确命中
ok 3 - SC-SEARCH-03 文档双命中结构与行号正文
ok 4 - SC-SEARCH-04 H1 不算内容命中
ok 5 - SC-SEARCH-07 每类五十条截断与页面提示
````

- 2026-12-07T15:50:04.174Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261207-002 · 263d3ad67ff132d9bd4b02a814a614348425b909 · `node --test --test-name-pattern ^(?:SC-REQ-SEARCH-01 新搜索胜过迟到旧响应|SC-REQ-SEARCH-02 清空搜索使在途响应失效)$ scripts/tests/ui/requirements/requirements-races.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-REQ-SEARCH-01 新搜索胜过迟到旧响应
ok 2 - SC-REQ-SEARCH-02 清空搜索使在途响应失效
````

- 2026-12-07T15:50:07.018Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261207-002 · 263d3ad67ff132d9bd4b02a814a614348425b909 · `node --test --test-name-pattern ^(?:SC-REQ-ROBUST-04 搜索旧响应不覆盖新关键词)$ scripts/tests/ui/requirements/requirements-resilience.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-REQ-ROBUST-04 搜索旧响应不覆盖新关键词
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-07T15:50:09.610Z · /Users/adichou/Documents/src/agent-team-board · 741e8da4d27b18687c032f40f0748b74d5152f83 · `node --test --test-name-pattern ^(?:SP-01 搜索打开右侧面板且列表不再收窄|SP-05 发布模块版本命中进面板且卡片不收窄|SP-02 面板按组展示命中数与行结构|SP-06 任务模块命中进面板且队列记录不过滤|SP-03 点击命中行打开详情且面板保持|SP-11 刷新后关键词恢复且面板重开|SP-04 关闭清空联动与全局面板互斥|SP-07 迟到旧响应不覆盖新词面板结果|SP-08 搜索失败面板报错与重试恢复|SP-09 无命中面板空态且列表不受影响|SP-10 子组超五十条截断提示)$ scripts/tests/ui/requirements/search-panel-req-20261207-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SP-01 搜索打开右侧面板且列表不再收窄
ok 2 - SP-02 面板按组展示命中数与行结构
ok 3 - SP-03 点击命中行打开详情且面板保持
ok 4 - SP-04 关闭清空联动与全局面板互斥
ok 5 - SP-05 发布模块版本命中进面板且卡片不收窄
ok 6 - SP-06 任务模块命中进面板且队列记录不过滤
ok 7 - SP-07 迟到旧响应不覆盖新词面板结果
ok 8 - SP-08 搜索失败面板报错与重试恢复
ok 9 - SP-09 无命中面板空态且列表不受影响
ok 10 - SP-10 子组超五十条截断提示
ok 11 - SP-11 刷新后关键词恢复且面板重开
````

- 2026-12-07T15:50:16.054Z · /Users/adichou/Documents/src/agent-team-board · 741e8da4d27b18687c032f40f0748b74d5152f83 · `node --test --test-name-pattern ^(?:SC-REQ-LIST-05 搜索标题和编号并清除|SC-REQ-LIST-08 已完成上限和历史定位|SC-REQ-LIST-06 文档命中可打开对应说明|SC-REQ-LIST-07 搜索空态与失败重试|SC-REQ-LIST-13 搜索重查失败保留既有结果)$ scripts/tests/ui/requirements/requirements-list.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-REQ-LIST-05 搜索标题和编号并清除
ok 2 - SC-REQ-LIST-06 文档命中可打开对应说明
ok 3 - SC-REQ-LIST-07 搜索空态与失败重试
ok 4 - SC-REQ-LIST-08 已完成上限和历史定位
ok 5 - SC-REQ-LIST-13 搜索重查失败保留既有结果
````

- 2026-12-07T15:50:19.188Z · /Users/adichou/Documents/src/agent-team-board · 741e8da4d27b18687c032f40f0748b74d5152f83 · `node --test --test-name-pattern ^(?:SC-REQ-BATCH-02 搜索不收窄列表与勾选池)$ scripts/tests/ui/requirements/requirements-batch.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-REQ-BATCH-02 搜索不收窄列表与勾选池
````

- 2026-12-07T15:50:21.198Z · /Users/adichou/Documents/src/agent-team-board · 741e8da4d27b18687c032f40f0748b74d5152f83 · `node --test --test-name-pattern ^(?:SC-REQ-TASK-02 AI 分析创建与提示词复制不受搜索勾选收窄)$ scripts/tests/ui/requirements/requirements-tasks.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-REQ-TASK-02 AI 分析创建与提示词复制不受搜索勾选收窄
````

- 2026-12-07T15:50:22.786Z · /Users/adichou/Documents/src/agent-team-board · 741e8da4d27b18687c032f40f0748b74d5152f83 · `node --test --test-name-pattern ^(?:SC-TASK-19 任务命中进面板且队列记录不过滤|仅分析批次的任务命中进面板且队列记录不过滤)$ scripts/tests/ui/tasks/tasks.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-TASK-19 任务命中进面板且队列记录不过滤
ok 2 - 仅分析批次的任务命中进面板且队列记录不过滤
````

- 2026-12-07T15:50:24.892Z · /Users/adichou/Documents/src/agent-team-board · 741e8da4d27b18687c032f40f0748b74d5152f83 · `node --test --test-name-pattern ^(?:SC-06 空输入点击外部或Esc收起而有内容时不收起|SC-07 刷新后有关键词直接展开而无关键词保持收起|SC-08 搜索失败保留关键词并保持展开且重试后恢复)$ scripts/tests/ui/site/layout-req-20261124-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-06 空输入点击外部或Esc收起而有内容时不收起
ok 2 - SC-07 刷新后有关键词直接展开而无关键词保持收起
ok 3 - SC-08 搜索失败保留关键词并保持展开且重试后恢复
````

- 2026-12-07T15:50:27.188Z · /Users/adichou/Documents/src/agent-team-board · 741e8da4d27b18687c032f40f0748b74d5152f83 · `node --test --test-name-pattern ^(?:历史留痕不进入页面文档页签和搜索)$ scripts/tests/ui/tasks/confirm-runtime-traces.test.mjs` · 通过（退出码 0）

````text
ok 1 - 历史留痕不进入页面文档页签和搜索
````

- 2026-12-07T15:50:28.893Z · /Users/adichou/Documents/src/agent-team-board · 741e8da4d27b18687c032f40f0748b74d5152f83 · `node --test --test-name-pattern ^(?:SC-SEARCH-01 单号片段跨类型命中大小写不敏感|SC-SEARCH-02 标题关键词跨类型精确命中|SC-SEARCH-03 文档双命中结构与行号正文|SC-SEARCH-04 H1 不算内容命中|SC-SEARCH-07 每类五十条截断与页面提示)$ scripts/tests/ui/requirements/search-api.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-SEARCH-01 单号片段跨类型命中大小写不敏感
ok 2 - SC-SEARCH-02 标题关键词跨类型精确命中
ok 3 - SC-SEARCH-03 文档双命中结构与行号正文
ok 4 - SC-SEARCH-04 H1 不算内容命中
ok 5 - SC-SEARCH-07 每类五十条截断与页面提示
````

- 2026-12-07T15:50:31.368Z · /Users/adichou/Documents/src/agent-team-board · 741e8da4d27b18687c032f40f0748b74d5152f83 · `node --test --test-name-pattern ^(?:SC-REQ-SEARCH-01 新搜索胜过迟到旧响应|SC-REQ-SEARCH-02 清空搜索使在途响应失效)$ scripts/tests/ui/requirements/requirements-races.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-REQ-SEARCH-01 新搜索胜过迟到旧响应
ok 2 - SC-REQ-SEARCH-02 清空搜索使在途响应失效
````

- 2026-12-07T15:50:34.037Z · /Users/adichou/Documents/src/agent-team-board · 741e8da4d27b18687c032f40f0748b74d5152f83 · `node --test --test-name-pattern ^(?:SC-REQ-ROBUST-04 搜索旧响应不覆盖新关键词)$ scripts/tests/ui/requirements/requirements-resilience.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-REQ-ROBUST-04 搜索旧响应不覆盖新关键词
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261207-002/1796658385987-d3149bb7`。
