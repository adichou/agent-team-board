# 测试用例 — REQ-20261210-010 设置模块中的 Git 工作流要增加 worktree 的相关说明

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

## 用例统计

- 总数 4 条，全部为本单新行为的 TDD 红灯用例（分析阶段登记、实现前必红的有效断言失败；不用占位断言充数）。实际执行 `node --test scripts/tests/ui/setting/git-workflow-worktree-note-req-20261210-010.test.mjs`：4 条全部红灯，失败点均为「独立工作区说明折叠区元素不存在」断言，各用例的基线断言（dev 状态行、禁用按钮、错误反馈与重试入口）先通过——红灯来自本单未实现的行为，非环境或装配问题。
- 规格维度分布：SC-1（Git 工作流面板展示独立工作区说明）1 条 · SC-2（非 git 仓库项目说明照常展示）1 条 · SC-3（说明区展开/收起交互）1 条 · SC-4（读取失败不展示说明、重试后恢复）1 条。
- 文件与方法：`scripts/tests/ui/setting/git-workflow-worktree-note-req-20261210-010.test.mjs` —— `test_SC_1_gitWorktreeNoteVisible`、`test_SC_2_gitWorktreeNoteWithoutRepo`、`test_SC_3_gitWorktreeNoteFoldInteraction`、`test_SC_4_gitWorktreeNoteErrorAndRetry`。
- 入口与分区（`atb/no-undeclared-entry-in-test`）：UI 分区 `scripts/tests/ui/setting/`；入口链为 `i_openSettings`（`scripts/tests/lib/setting_util.mjs`）→ `i_openBoard`（`scripts/tests/lib/lite-board.mjs`，按 package.json `uiTest.startup` 装配启动 `scripts/atb.mjs serve` 并导航 `http://127.0.0.1:{port}/`），面板切换用同包 helper `i_switchSettingsPanel`；页面黑盒操作 + lite 内存卷 / lite Git 沙盒 / lite-server 故障注入只控制环境边界，业务逻辑全真。
- 用例影响：本单为新行为登记，无既有用例受影响、无修订或删除。核查范围——设置页既有用例（`scripts/tests/ui/setting/settings.test.mjs` SC-SETTING-01～10、`scripts/tests/ui/project/project-init.test.mjs` SC-PROJECT-15/16/24）断言的都是面板既有行为（状态行、切换按钮、错误重试恢复），本单只在两个稳态的面板末尾追加静态说明区，不改变这些断言对象；SC-SETTING-09 注释中提到的旧分区职责描述句（REQ-20260912-001）已随 REQ-20261031-001 面板化下线，现行为例未断言该句，无冲突。新增文案的中英文同步由既有 i18n 护栏用例校验（护栏用例不登记、不写进条目用例）。
- lint：`npm run lint`（`eslint . --max-warnings 0`）→ 0 错误 0 警告。

## 具体用例

### SC-1 Git 工作流面板展示独立工作区说明

规格原文（同 README）：git 仓库项目，进入设置页后 Git 状态加载成功。用户点顶部「设置」、左栏点「Git 工作流」，面板在既有分支状态行与「切换至 dev 分支」按钮之下出现「独立工作区（worktree）说明」折叠区（复用 `details.settings-fold` 既有样式）。展开后说明内容覆盖六项关键事实（事实词必须原样可检索，作为断言锚点）：工作区位置模式 `<项目目录>-worktrees/<条目编号>/`（认领时以 dev 最新提交为起点检出）；工作分支命名 `atb/<条目编号>`；收口行为——上报完成把改动整理成提交、快进合回 dev，合回后删除工作区；停放行为——无法正常收口或交回分析时，现场提交到书签分支 `atb/parked/<条目编号>`，工作区保留；本地属性——工作区登记在 `runtime/workspaces/`，仅本机留存、不推送远端；清理行为——删除条目时一并清理关联工作区。既有状态行与切换按钮的行为不受影响。

#### 正常流程

##### SC-1 Git工作流面板展示独立工作区说明

- 对应规格：SC-1。前置数据：lite 缺省种子仓库（停在 dev，dev 分支已存在）。入口操作：打开设置 → 左栏切入「Git 工作流」面板 → 点开说明区摘要。
- 预期：基线（dev 分支：已存在、按钮「已在 dev 分支」）不变；说明折叠区出现；展开后含全部事实锚点（`<项目目录>-worktrees/<条目编号>/`、`atb/<条目编号>`、合回、删除、`atb/parked/<条目编号>`、`runtime/workspaces/`、不推送、一并清理）。当前红灯点：说明折叠区元素不存在。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/git-workflow-worktree-note-req-20261210-010.test.mjs",
  "method": "test_SC_1_gitWorktreeNoteVisible"
}
```

### SC-2 非 git 仓库项目说明照常展示

规格原文（同 README）：项目不是 git 仓库，操作同 SC-1。说明区照常出现且内容完整（说明讲的是机制本身，不依赖仓库状态）；同时既有「项目不是 git 仓库：请先在终端完成 git 初始化…」提示保留，「切换至 dev 分支」按钮保持禁用。说明区的出现与否不随仓库状态变化。

#### 正常流程

##### SC-2 非git仓库项目说明区照常展示

- 对应规格：SC-2。前置数据：`git: false` 装配（项目不是 git 仓库）的看板。入口操作：同 SC-1。
- 预期：基线（「项目不是 git 仓库」提示保留、切换按钮禁用）不变；说明折叠区出现；展开后含位置模式、工作分支、停放分支、不推送等锚点（与 SC-1 同一份说明）。当前红灯点：说明折叠区元素不存在。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/git-workflow-worktree-note-req-20261210-010.test.mjs",
  "method": "test_SC_2_gitWorktreeNoteWithoutRepo"
}
```

### SC-3 说明区展开/收起交互

规格原文（同 README）：SC-1 状态下，说明区默认收起，收起时只占一行摘要、不遮挡面板主操作；点摘要行展开显示完整说明，再点收起；在左栏切到其他面板（如「数据布局」）再切回「Git 工作流」，说明区的展开/收起状态保持不变（面板切换只翻可见性、不重建内容）。

#### 正常流程

##### SC-3 说明区默认收起且面板切换保持展开状态

- 对应规格：SC-3。前置数据：lite 缺省种子仓库。入口操作：打开设置切入「Git 工作流」→ 点摘要展开 → 切「数据布局」再切回 → 再点摘要收起。
- 预期：默认正文不可见；展开后正文可见；面板往返后仍展开；再点后收起。当前红灯点：说明折叠区元素不存在。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/git-workflow-worktree-note-req-20261210-010.test.mjs",
  "method": "test_SC_3_gitWorktreeNoteFoldInteraction"
}
```

### SC-4 Git 状态读取失败不展示说明、重试后恢复

规格原文（同 README）：Git 状态读取失败（如服务端暂不可用）时，面板展示既有错误反馈「Git 状态加载失败：<原因>」与「重试」按钮，该状态下不展示说明区（避免在未确认状态下罗列工作流说明造成误导）；解除故障后点「重试」，说明区随分支状态行一同恢复展示，且回到默认收起（面板重绘后不保留旧的展开状态）。

#### 异常流程

##### SC-4 读取失败不展示说明且重试后恢复

- 对应规格：SC-4。前置数据：lite 缺省种子仓库 + GET `/api/git/branch-state` 注入 503「Git 状态暂不可读」。入口操作：打开设置切入「Git 工作流」面板 → 清除故障 → 点「重试」。
- 预期：错误态显示「Git 状态加载失败」与注入原因、有重试入口、无说明区；重试后状态行恢复、说明区出现且默认收起。当前红灯点：重试成功后说明折叠区元素不存在（错误态断言已通过）。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/git-workflow-worktree-note-req-20261210-010.test.mjs",
  "method": "test_SC_4_gitWorktreeNoteErrorAndRetry"
}
```
