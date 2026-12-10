# 测试用例 — BUG-20261013-001 收口自动提交/补交撞 index.lock 失败时归类不区分形态

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。本单为 Bug 分析轮产物：用例按预期行为（EXPECT）分组，黑盒驱动真实页面与授权补交链路，环境边界（git 故障、进程列表、锁文件）经 litenvi 门面控制。

## 用例统计

登记新行为用例 6 例：SC-LK-01、02、03、06、07、08，均通过真实页面与生产后端执行，不使用业务函数替身。安全护栏 SC-LK-04、05、09 保留在可执行文件中，修复前后都应通过，不作为新行为红灯登记。

| 预期行为 | 登记用例 | 数量 | 实际方法（均在 `scripts/tests/ui/tasks/confirm-lock-forms-bug-20261013-001.test.mjs`） |
| --- | --- | --- | --- |
| EXPECT-01 权限/身份类（Permission denied）归「重试无效」，指引换执行身份或修权限 | SC-LK-01、07 | 2 | `test_SC_LK_01_权限形态归类与如实失败`、`test_SC_LK_07_权限报错叠加锁文件仍归权限类` |
| EXPECT-02 残留锁（File exists + 锁仍在 + 无活动 git 进程）归类并给出处置指引 | SC-LK-02 | 1 | `test_SC_LK_02_残留锁归类且归类只读` |
| EXPECT-03 授权补交自动处置残留锁：清理 → 重试 → 留痕 | SC-LK-03、06、08 | 3 | `test_SC_LK_03_确认并继续自动清理残留锁后补交成功`、`test_SC_LK_06_清理后重试权限失败仍留痕`、`test_SC_LK_08_查看后出现活动git进程时不清理` |

护栏不登记为红灯，只在这里列出它们守住的条款：

| 护栏用例 | 实际方法 | 守住的条款 |
| --- | --- | --- |
| SC-LK-04 活动git进程持锁时不清理不误删 | 同文件 `test_SC_LK_04_活动git进程持锁时不清理不误删` | EXPECT-04 第一条 + EXPECT-05：从头到尾都有活动 git 进程时不清理 |
| SC-LK-05 进程探测不可用时保守按瞬时且不清理 | 同文件 `test_SC_LK_05_进程探测不可用时保守按瞬时且不清理` | EXPECT-02 异常流程（探测不可判定时按瞬时呈现）+ EXPECT-04 第二条 |
| SC-LK-09 重新核验不清理残留锁 | 同文件 `test_SC_LK_09_重新核验不清理残留锁` | EXPECT-03 不改变的行为：未授权的「重新核验」不自动清理 |
| SC-CONFIRM-12 busy关闭入口与原因归类（既有） | `scripts/tests/ui/tasks/confirms.test.mjs` → `test_SC_CONFIRM_12_busy关闭入口与原因归类` | EXPECT-02 异常流程 + EXPECT-05：报错含 File exists 但锁文件已不存在时仍归瞬时 |

### 用例影响与修订依据（先记录，再改可执行文件）

| 用例 | 文件/方法 | 行为与输入影响 | 本轮动作及原因 |
| --- | --- | --- | --- |
| SC-LK-01 至 06 | 上表同名方法 | 预期行为与输入未变 | 保留：未改断言与装配；2026-11-27 重跑确认 01、02、03、06 仍是 `ERR_ASSERTION` 红灯，04、05 通过 |
| SC-LK-07 | `test_SC_LK_07_权限报错叠加锁文件仍归权限类` | EXPECT-01 写明权限形态「无论当前锁文件是否存在」都归权限类，此前只测了没有锁文件的情况 | 新增：权限报错 + 锁文件存在 + 无活动 git 进程，逐处核对任务页卡片与确认面板两处归类条都是权限类，防止实现先看锁状态而误归残留锁 |
| SC-LK-08 | `test_SC_LK_08_查看后出现活动git进程时不清理` | EXPECT-03 异常流程写明「清理前一刻探测到有活动 git 进程则不清理」，此前只有从头到尾都有活动进程的 SC-LK-04 | 新增：查看时无活动进程（页面呈现残留锁），点击确认前改写进程列表出现活动 git 进程，核对不清理、如实失败、无清理留痕 |
| SC-LK-09 | `test_SC_LK_09_重新核验不清理残留锁` | EXPECT-03 写明「重新核验」不自动清理，此前没有用例 | 新增护栏：有残留锁时点「重新核验」，核对锁原样保留、无提交、仍挂起；不登记为红灯 |
| SC-CONFIRM-12（护栏） | `scripts/tests/ui/tasks/confirms.test.mjs` / `test_SC_CONFIRM_12_busy关闭入口与原因归类` | 锁文件不存在时仍是原有瞬时口径 | 保留，不改预期；2026-11-27 重跑通过 |

入口为 ui 分区：`package.json.bin.atb` → `scripts/atb.mjs serve`；helper 链为 `i_openConfirmation` → `i_openBoard` → 实际看板首页 `http://127.0.0.1:{port}/?project=/mock/project`。环境采用既有 `litenvi-node` 0.1.0（`file:../litenvi-node`，本机可解析），Git、文件、进程列表和错误经公开门面控制，全部业务逻辑真实执行。`ps` 是由通用 `t_defineUserCommand` 装配的进程列表输入，并非绕过业务结果。

运行命令：`node --test scripts/tests/ui/tasks/confirm-lock-forms-bug-20261013-001.test.mjs`；既有护栏：`node --test --test-name-pattern=SC-CONFIRM-12 scripts/tests/ui/tasks/confirms.test.mjs`；静态扫描：`npm run lint`。

2026-11-27 在停放的分析工作区里的实际结果：整份文件 9 例中 3 通过（04、05、09）、6 失败（01、02、03、06、07、08），取消、跳过、待办均为 0；6 个失败都是断言失败（`ERR_ASSERTION`），不是加载失败或环境失败。`npm run lint` 退出码 0。逐例失败原因见 design.md 的本轮交接段。不把环境错误计作业务红灯。

未覆盖：

- 独立 worktree 开发时的「确认并继续」（合回重试）路径，以及 worktree 的锁文件位置——是否纳入本单待人工确认，见 README「范围与待确认」；确认前不写用例。
- 设计文档里「补交账本 summaryNote 附注清理事实」没有单独断言。README 的预期行为只要求确认记录事件与人读留痕两处留痕，已由 SC-LK-03 覆盖。
- 真实 Windows ACL 及操作系统进程表采集、探测到删除之间的真实跨进程竞争、各平台及 worktree 的锁位置。代码中目前没有真实锁探测能力，这些是实施时需要人工核验的边界，不宣称跨平台安全已验证。
- 没有独立取消、超时方面的新增产品约定，沿用现有确认任务的行为。

## 具体用例

### EXPECT-01 权限/身份类（Permission denied）归「重试无效」，指引换执行身份或修权限

#### 正常流程

##### SC-LK-01 权限形态归类与如实失败

- 对应预期行为：EXPECT-01（正常 + 异常流程）。
- 前置数据：开发确认种子（waiting / develop），确认记录 error.full 携带现场同款 `Unable to create '…/.git/index.lock': Permission denied`；工作区有本单候选脏路径。
- 真实入口操作：打开任务页待确认卡片与面板；随后注入一次 `git add` 的 Permission denied 故障并点「确认并继续」。
- 明确预期：归类条（`.confirm-classify`）结论为 `git 身份无写入权限（权限/身份类，重试无效）`、指引含「有权限身份」与「ACL」；整条不出现「可重试」承诺；继续后补交如实失败，面板出现「确认未通过，保持挂起」与「补交失败」，记录保持 waiting、无新提交。
- 独立观测：页面文本（用户可见结论/指引）、确认账本 state、Git 提交历史（i_log 为空）。
- 实际文件/方法：`scripts/tests/ui/tasks/confirm-lock-forms-bug-20261013-001.test.mjs` → `test_SC_LK_01_权限形态归类与如实失败`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/confirm-lock-forms-bug-20261013-001.test.mjs","method":"test_SC_LK_01_权限形态归类与如实失败"}
```

##### SC-LK-07 权限报错叠加锁文件仍归权限类

- 对应预期行为：EXPECT-01 正常流程（「无论当前锁文件是否存在」都归权限/身份类）。
- 前置数据：开发确认种子，error.full 为现场同款 Permission denied 报错；仓库内同时存在锁文件 `/mock/project/.git/index.lock`；进程列表替身（`ps`）不含 git 进程——单看锁状态像残留锁，但报错文本里的权限拒绝才是根因。
- 真实入口操作：打开任务页待确认卡片与确认面板，读取全部归类条。
- 明确预期：任务页卡片与确认面板两处归类条结论均为 `git 身份无写入权限（权限/身份类，重试无效）`、指引含「ACL」，不出现「残留锁」与「可重试」；查看后锁文件存在且内容不变（权限形态只归类、不处置）。
- 独立观测：页面两处归类条文本（`.confirm-classify` 全部实例）、内存卷锁文件存在性与内容。
- 实际文件/方法：同文件 → `test_SC_LK_07_权限报错叠加锁文件仍归权限类`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/confirm-lock-forms-bug-20261013-001.test.mjs","method":"test_SC_LK_07_权限报错叠加锁文件仍归权限类"}
```

### EXPECT-02 残留锁（File exists + 锁仍在 + 无活动 git 进程）归类并给出处置指引

#### 正常流程

##### SC-LK-02 残留锁归类且归类只读

- 对应预期行为：EXPECT-02 正常流程。
- 前置数据：开发确认种子，error.full 携带 `index.lock` + `File exists`；仓库内存在残留锁文件 `/mock/project/.git/index.lock`；进程列表替身（`ps`）返回不含 git 进程的输出。
- 真实入口操作：打开任务页与确认面板，读取归类条。
- 明确预期：结论为 `git 残留锁（上次 git 进程异常退出遗留，重试无效）`，指引含「自动清理」与「处置留痕」字样；整条不出现「可重试」；查看过程不删除锁文件（锁仍在，处置只发生在授权补交内）。
- 独立观测：页面文本、内存卷锁文件存在性。
- 实际文件/方法：同文件 → `test_SC_LK_02_残留锁归类且归类只读`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/confirm-lock-forms-bug-20261013-001.test.mjs","method":"test_SC_LK_02_残留锁归类且归类只读"}
```

### EXPECT-03 授权补交自动处置残留锁：清理 → 重试 → 留痕

#### 正常流程

##### SC-LK-03 确认并继续自动清理残留锁后补交成功

- 对应预期行为：EXPECT-03 正常流程。
- 前置数据：同 SC-LK-02（锁文件 + `ps` 无 git 进程 + 预留前已脏且之后未变的 `.gitignore`、预留后有变化的 `package.json`、预留后新增的 `src/feature.js`；package.json 无测试脚本）。
- 真实入口操作：面板内点「确认并继续」，轮询任务终态。
- 明确预期（操作前基线 → 操作后事实）：
  - 基线：记录 waiting、无本单提交、锁文件存在、三个路径均未跟踪，确认面板仅列 `package.json` 与 `src/feature.js`；
  - 操作后：任务 done 且结果 ok；记录 resolved；锁文件被清理（不存在）；产生主题含 `fix: 人工确认补交 REQ-20261008-001` 的真实提交且补交只纳入 `package.json` 与 `src/feature.js`；补交后 `.gitignore` 仍未跟踪，文件内容保持原样；确认账本 events 新增 `stale-lock-cleared` 事件（note 含 index.lock）；人读留痕 `runtime/confirms/confirmations/REQ-20261008-001.md` 含「残留锁」字样；面板回填「已确认恢复」。
- 独立观测：Git 历史（i_log / porcelain）、锁文件、confirms.json events、confirmations md、页面消息。
- 实际文件/方法：同文件 → `test_SC_LK_03_确认并继续自动清理残留锁后补交成功`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/confirm-lock-forms-bug-20261013-001.test.mjs","method":"test_SC_LK_03_确认并继续自动清理残留锁后补交成功"}
```

#### 异常流程

##### SC-LK-06 清理后重试权限失败仍留痕

- 对应 EXPECT-03 异常流程及 EXPECT-01 失败反馈。
- 输入：已有开发确认记录、残留锁及无活动 Git 进程；Git 写命令在锁存在时运行内置实现；锁被业务清理后，Git 边界返回 Permission denied。
- 操作：从确认面板点击「确认并继续」，等任务结束。
- 预期：锁已经清理，但补交失败，页面保留失败原因；确认保持 waiting，无提交；账本与人读文件保存恰一条清理事件，不得把清理成功当成补交成功。
- 独立观测：锁内容、确认账本、Git 历史、页面失败信息及人读留痕。

```code-ref-js
{"path":"scripts/tests/ui/tasks/confirm-lock-forms-bug-20261013-001.test.mjs","method":"test_SC_LK_06_清理后重试权限失败仍留痕"}
```

##### SC-LK-08 查看后出现活动git进程时不清理

- 对应预期行为：EXPECT-03 异常流程（清理前一刻探测到有活动 git 进程 → 不清理）与 EXPECT-04 第一条。
- 前置数据：同 SC-LK-02（File exists 报错 + 锁文件 + `ps` 无 git 进程）。
- 真实入口操作：打开任务页与确认面板读取归类条；随后把 `ps` 替身改为返回一条活动的 `git add` 进程（模拟查看之后、确认之前出现并发 git），再点「确认并继续」。
- 明确预期：查看时归类条为残留锁；确认后任务结果 ok 为 false、记录保持 waiting；锁文件存在且内容不变；无新提交；未发生清理，不产生 `stale-lock-cleared` 事件。
- 独立观测：页面归类条文本、任务端点结果、内存卷锁文件、confirms.json events、Git 历史（i_log 为空）。
- 实际文件/方法：同文件 → `test_SC_LK_08_查看后出现活动git进程时不清理`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/confirm-lock-forms-bug-20261013-001.test.mjs","method":"test_SC_LK_08_查看后出现活动git进程时不清理"}
```
