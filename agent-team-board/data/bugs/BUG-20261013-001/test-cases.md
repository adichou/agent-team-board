# 测试用例 — BUG-20261013-001 收口自动提交/补交撞 index.lock 失败时归类不区分形态

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。本单为 Bug 分析轮产物：用例按预期行为（EXPECT）分组，黑盒驱动真实页面与授权补交链路，环境边界（git 故障、进程列表、锁文件）经 litenvi 门面控制。

## 用例统计

登记新行为用例 4 例：SC-LK-01、02、03、06，均通过真实页面与生产后端执行，不使用业务函数替身。安全护栏 SC-LK-04、05 仍保留在可执行文件中，不作为新行为红灯登记。

| 预期行为 | 登记用例 | 数量 | 实际方法（均在 `scripts/tests/ui/tasks/confirm-lock-forms-bug-20261013-001.test.mjs`） |
| --- | --- | --- | --- |
| EXPECT-01 权限归类及失败反馈 | SC-LK-01 | 1 | `test_SC_LK_01_权限形态归类与如实失败` |
| EXPECT-02 残留锁归类且只读 | SC-LK-02 | 1 | `test_SC_LK_02_残留锁归类且归类只读` |
| EXPECT-03 清理后成功或继续失败都留痕 | SC-LK-03、06 | 2 | `test_SC_LK_03_确认并继续自动清理残留锁后补交成功`、`test_SC_LK_06_清理后重试权限失败仍留痕` |

### 用例影响与修订依据（先记录，再改可执行文件）

| 用例 | 文件/方法 | 行为与输入影响 | 本轮动作及原因 |
| --- | --- | --- | --- |
| SC-LK-01/02 | 上表同名方法 | 权限与残留锁归类预期未变 | 保留预期；先等归类条可见再用 node:assert 核对实际文案，替换首条 Playwright 重试断言，使回执可识别 ERR_ASSERTION 红灯而非断言超时 |
| SC-LK-03 | 上表同名方法 | 仍要求清理后提交成功及留痕 | 将归类断言移到确认操作后，保留全部断言，使当前红灯首先验证真实补交结果，避免被归类文案挡住关键操作 |
| SC-LK-06 | 上表新增方法 | EXPECT-03 已要求清理后重试仍失败时，保持挂起并保存清理事件 | 新增：初始锁真实阻断 git；仅锁被业务清理后才在 git 边界注入权限错误；页面点击确认，断言锁消失、清理事件保存、无提交且 waiting |
| SC-LK-04/05（护栏） | 同文件 `test_SC_LK_04_活动git进程持锁时不清理不误删` / `test_SC_LK_05_进程探测不可用时保守按瞬时且不清理` | 活动持锁及探测不明不清理，行为未变 | 保留执行，不在具体用例中登记为待开发红灯 |
| SC-CONFIRM-12（护栏） | `scripts/tests/ui/tasks/confirms.test.mjs` / `test_SC_CONFIRM_12_busy关闭入口与原因归类` | 锁文件不存在时仍是原有瞬时口径 | 保留，不改预期 |

入口为 ui 分区：`package.json.bin.atb` → `scripts/atb.mjs serve`；helper 链为 `i_openConfirmation` → `i_openBoard` → 实际看板首页 `http://127.0.0.1:{port}/?project=/mock/project`。环境采用既有 `litenvi-node` 0.1.0（`file:../litenvi-node`，当前本机可解析），Git、文件、进程列表和错误经公开门面控制，全部业务逻辑真实执行。`ps` 是由已有通用 `t_defineUserCommand` 装配的进程列表输入，并非绕过业务结果。

运行命令：`node --test scripts/tests/ui/tasks/confirm-lock-forms-bug-20261013-001.test.mjs`；既有护栏：`node --test --test-name-pattern=SC-CONFIRM-12 scripts/tests/ui/tasks/confirms.test.mjs`；静态扫描：`npm run lint`。本轮实际结果与日志见 design.md，不把环境错误计作业务红灯。

未覆盖：真实 Windows ACL 及 OS 进程表采集、探测到删除之间的真实跨进程竞争、各平台及 worktree 的锁位置。代码中没有真实锁探测能力，因此这些仍是实施时需核验的边界，不宣称跨平台安全已验证。没有独立取消/超时的新增产品契约，沿用现有确认任务行为。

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
- 前置数据：同 SC-LK-02（锁文件 + `ps` 无 git 进程 + 候选脏路径 `.gitignore` / `package.json` / `src/feature.js`；package.json 无测试脚本）。
- 真实入口操作：面板内点「确认并继续」，轮询任务终态。
- 明确预期（操作前基线 → 操作后事实）：
  - 基线：记录 waiting、无本单提交、锁文件存在、`.gitignore`/`package.json` 为未跟踪脏路径；
  - 操作后：任务 done 且结果 ok；记录 resolved；锁文件被清理（不存在）；产生主题含 `fix: 人工确认补交 REQ-20261008-001` 的真实提交且候选脏路径全部入库（porcelain 不再出现）；确认账本 events 新增 `stale-lock-cleared` 事件（note 含 index.lock）；人读留痕 `runtime/confirms/confirmations/REQ-20261008-001.md` 含「残留锁」字样；面板回填「已确认恢复」。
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
