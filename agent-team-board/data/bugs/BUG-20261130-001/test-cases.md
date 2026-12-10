# 测试用例 — BUG-20261130-001 定时任务页底部说明文字未随 REQ-20261127-001 更新

## 用例统计

本单是界面文案缺陷：定时任务页有两处文字只讲全量测试，没有讲 REQ-20261127-001 加进来的变异测试——面板底部的灰色说明段，以及没有任务时空状态卡片里的提示。用例从真实页面进入「任务 → 定时任务」页签，逐字比对这两处文字的定稿中英文，并验证切换英文后同步更新。

- **登记用例总数：4 条**，全部是真实行为用例，红灯已实际执行确认；没有占位用例。
- **本轮变化**：上一轮（挂起前）登记了 SC-CRONFOOT-01/02 并跑红；人工答复空状态提示「要」补充后，本轮新增 SC-CRONFOOT-03/04（EXPECT-03）。
- **测试文件**：`scripts/tests/ui/tasks/cron-footer-bug-20261130-001.test.mjs`（一个文件覆盖三项预期）。
- **未覆盖范围**：
  - 「旧词条不得残留」（`i18n.js` 里旧中文键的词条是否被删掉）属于源码层面的要求，黑盒用例无法在不读源码的前提下验证，留给评审核对；界面上只要显示的是新英文，旧词条即使残留也不会被看到。
  - 英文切回中文后的空状态提示：SC-CRONFOOT-04 只验证中文→英文这一个方向；切回中文的往返由翻译层既有的往返用例保障，本单不重复登记。
  - 加载中、读取失败时不显示底部说明，属于产品既有行为（护栏），本单不登记、不改动。

| 预期行为 | 用例 | 数量 |
| --- | --- | --- |
| EXPECT-01 底部说明如实写出两步 | SC-CRONFOOT-01 | 1 |
| EXPECT-02 英文界面同步更新 | SC-CRONFOOT-02 | 1 |
| EXPECT-03 空状态提示一并补充变异测试 | SC-CRONFOOT-03、SC-CRONFOOT-04 | 2 |

### 用例影响（既有用例核查）

核查范围：`scripts/tests/` 下所有提到定时任务面板或界面词典的用例文件，逐个确认它们有没有断言这段底部说明的文字。

| 用例编号与名称 | 实际文件/方法 | 核查结论 | 修订动作 |
| --- | --- | --- | --- |
| 定时任务页签系列（REQ-20261030-001 的 SC-CT-01 等用例） | `scripts/tests/ui/tasks/cron-tasks-ui-req-20261030-001.test.mjs` | 只操作任务列表、新建表单、启停开关和全局结果区，没有读取底部说明文字 | 保留，不改 |
| 变异测试系列（REQ-20261127-001 的 SC-MUT-01 等用例） | `scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs` | 验证服务端变异核验与运行记录，不读取面板底部说明 | 保留，不改 |
| cron-run-trigger / cron-run-failure 系列 | `scripts/tests/ui/tasks/cron-run-*-req-20261030-001.test.mjs` | 验证运行触发与失败处理，不读取面板底部说明 | 保留，不改 |
| SC-SITE-I18N-01 等 界面语言切换 | `scripts/tests/ui/site/site-i18n.test.mjs`、`scripts/tests/ui/i18n/i18n-wiring.test.mjs` | 断言页签、新建按钮、筛选档等文字与词典接线，不涉及底部说明和空状态提示 | 保留，不改 |
| （空状态提示的既有用例核查） | 全仓搜索 `还没有定时任务`、`Scheduled tasks run`、`No scheduled tasks yet`、`empty-card` | 只有本单的 SC-CRONFOOT-01 用空状态标题当就绪信号，不断言提示文字 | 保留，不改 |

结论：**没有既有用例受影响**，本单只新增一个测试文件，不修改其他条目的用例。

### 入口与装配（项目启用 `atb/no-undeclared-entry-in-test`）

- 分区：`scripts/tests/ui/`。启动命令沿用项目配置 `uiTest.startup`（`scripts/atb.mjs serve`），经页面导航到 `http://127.0.0.1:{port}/?project=…`（端口取自装配结果），再从顶栏「任务」按钮进入真实页面。
- 调用的 helper 链：`i_openBoard`、`i_BOARD_ROOT`（`scripts/tests/lib/lite-board.mjs`，其内部经 lite-browser / lite-fs / lite-server 装配内存卷与进程内后端）。本文件内 `f_openCronPanel`、`f_footer`、`f_emptyHint`、`f_seedOneTask` 只做操作、定位与种子数据，不含断言。
- 环境边界：全部复用项目已有的 `litenvi-node`，本单不需要新增依赖，也没有发现能力缺口。

### 实际运行

```
cd <条目工作区>
node --test scripts/tests/ui/tasks/cron-footer-bug-20261130-001.test.mjs
npx eslint scripts/tests/ui/tasks/cron-footer-bug-20261130-001.test.mjs
```

2026-11-30 分析阶段实际执行结果：4 条均红灯，失败类型都是 `ERR_ASSERTION`（实际文字是只讲全量测试的旧说明 / 旧提示，英文下空状态提示仍是中文）；lint 0 错误 0 警告。

## 具体用例

### EXPECT-01 底部说明如实写出两步

#### 正常流程

##### SC-CRONFOOT-01 空列表时底部说明写明全量测试与变异测试两步

- 对应预期：EXPECT-01。
- 前置数据：已初始化的看板，没有定时任务。
- 入口操作：顶栏「任务」→「定时任务」页签，等空状态标题「还没有定时任务」出现（表示列表已加载完）。
- 输入：无（只读页面）。
- 预期：面板底部（`.cron-panel` 的直接子元素 `p.muted.small`）有且只有一段以「任务类型固定」开头的说明，`textContent` 与 README EXPECT-01 定稿中文逐字一致。
- 独立观测：页面真实渲染的文字（经语言切换层处理后的 DOM 文本），不是接口返回值。
- 实际文件/方法：

```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-footer-bug-20261130-001.test.mjs", "method": "testCronFooterZhListsTwoSteps"}
```

#### 异常流程

本单不新增异常分支。加载中 / 读取失败时不显示底部说明属于既有护栏行为，不登记。

### EXPECT-02 英文界面同步更新

#### 正常流程

##### SC-CRONFOOT-02 切换英文后底部说明同步更新

- 对应预期：EXPECT-02。
- 前置数据：`runtime/cron/tasks.json` 里有一条启用的定时任务「夜间全量测试」。
- 入口操作：中文打开 → 顶栏「任务」→「定时任务」页签 → 确认中文说明 → 点顶栏语言按钮 `#btnLang` 切英文。
- 输入：一次语言切换点击。
- 预期：
  1. 切换前底部说明等于定稿中文（先确认基线）。
  2. 切换后同一位置出现以 `The task type is fixed` 开头的说明，`textContent` 与 README EXPECT-02 定稿英文逐字一致。
  3. 面板底部不再有以「任务类型固定」开头的中文说明段（数量为 0）。
- 独立观测：真实页面 DOM 文本；等待「英文说明段出现」只用作就绪信号，判定靠 `node:assert`。
- 实际文件/方法：

```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-footer-bug-20261130-001.test.mjs", "method": "testCronFooterEnFollowsLanguage"}
```

#### 异常流程

无新增。

### EXPECT-03 空状态提示一并补充变异测试

#### 正常流程

##### SC-CRONFOOT-03 空状态提示补充变异测试说明

- 对应预期：EXPECT-03（人工答复「要」后纳入）。
- 前置数据：已初始化的看板，没有定时任务。
- 入口操作：顶栏「任务」→「定时任务」页签，等空状态标题「还没有定时任务」出现。
- 输入：无（只读页面）。
- 预期：空状态卡片里提示段（`.cron-panel .empty-card > p`）有且只有一段，`textContent`（含行内代码 `npm test`）与 README EXPECT-03 定稿中文逐字一致。
- 独立观测：页面真实渲染的文字。
- 实际文件/方法：

```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-footer-bug-20261130-001.test.mjs", "method": "testCronEmptyHintZhMentionsMutation"}
```

##### SC-CRONFOOT-04 切换英文后空状态提示整段显示英文

- 对应预期：EXPECT-03（英文部分）。
- 前置数据：已初始化的看板，没有定时任务。
- 入口操作：中文打开 → 顶栏「任务」→「定时任务」页签 → 确认中文提示 → 点顶栏语言按钮 `#btnLang` 切英文。
- 输入：一次语言切换点击。
- 预期：
  1. 切换前提示等于定稿中文（先确认基线）。
  2. 切换后空状态标题显示「No scheduled tasks yet」（就绪信号），同一位置的提示 `textContent` 与 README EXPECT-03 定稿英文逐字一致。
  3. 整个空状态卡片里不再有任何中文字符（代码前后两截都翻译了）。
- 独立观测：真实页面 DOM 文本；等待英文标题只用作就绪信号，判定靠 `node:assert`。
- 实际文件/方法：

```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-footer-bug-20261130-001.test.mjs", "method": "testCronEmptyHintEnFollowsLanguage"}
```

#### 异常流程

无新增。
