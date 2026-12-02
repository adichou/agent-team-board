# 测试用例 — BUG-20261202-006 独立工作区收口漏掉改名的旧路径：改名只提交新路径，旧文件留在 dev 导致 lint 失败，工作区卡在清理待处理

> 用例按「预期行为」分组，编号与 README「预期行为」节逐项对应。每条规格的文字直接复制自 README。

## 用例统计

- 总数：3 条，都是真实执行的黑盒用例；当前全部红灯（断言失败，ERR_ASSERTION），修复后应转绿。没有占位用例，也没有未覆盖的登记用例。
- 测试文件：`scripts/tests/bin/agent/worktree-rename-closeout-bug-20261202-006.test.mjs`

| 预期行为 | 用例编号 | 当前结果 |
| --- | --- | --- |
| EXPECT-01 改名的新旧两个路径一起进收口提交 | SC-BUG-20261202-006-01（正常上报，改名随「保存现场」提交）、SC-BUG-20261202-006-02（现场保存失败，改名留在暂存区） | 红灯：业务组提交只有新路径 `src/renamed.js`，缺旧路径 `src/legacy.js` |
| EXPECT-02 旧路径的冲突检查与普通路径一致 | SC-BUG-20261202-006-03 | 红灯：主仓对旧路径的未提交改动没有被查出来，合回照常进行，输出里是「已合回，清理待处理：工作区存在未交付的改动」而不是冲突提示 |
| 不变的行为（普通增删改、普通路径冲突检查） | 不新增用例，由既有用例守护 | 既有用例 `worktree-lifecycle-req-20261125-005.test.mjs` 的 SC-06「手工收口：合回为标准分组提交并删除工作区」、SC-13「看板目录有会冲突的未提交改动时合回失败，不覆盖」继续覆盖 |

红灯为什么是真实的：三条用例的失败信息与 2026-12-02 真实事故的输出一致——业务提交缺旧路径、工作区卡在「清理待处理」。

### 入口与装配（按项目测试入口规则）

- 分区：`bin/agent/`。Agent 经模拟宿主的终端工具完整执行 `atb claim`、`atb report`、`atb show`，helper 链为 `scripts/tests/lib/mock-agent.mjs`（经 `litenvi-node/lite-ai-agent.mjs` 创建宿主实例）；Git 面用 `scripts/tests/lib/atb-git-proxy.mjs` 读 dev 上的提交作为独立事实源。
- 环境边界：文件走 `litenvi-node/lite-fs.mjs` 内存卷；Git 走 `litenvi-node/lite-cmd-git.mjs`；子进程走 `litenvi-node/lite-child_process.mjs`。项目数据（条目文档、状态文件、基线文件 `src/legacy.js`、dev 基线提交）一律在装配期写入，不 Mock 任何自研业务函数，不预置收口结果。
- **测试环境与真实 git 的差异及处理**：lite 版 git 不做改名识别，`status` 把改名显示成「已暂存删除 + 已暂存新增」两行、`log --name-only` 把改名提交列成新旧两个路径；真实 git 分别是一行 `R  旧 -> 新`、日志里只列新路径。用例在 git 命令边界（`mgr.command('git').t_onRun`）把这两种输出改写成真实 git 的格式，其余命令原样交回内置实现；每条用例先用状态输出自检「改名确已暂存」。被测的取路径、分组、提交逻辑照常真实执行。

### 用例影响

核查范围：`scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` 及其他驱动 `atb report`、`atb worktree-cleanup` 的用例。本单不改变接口回显与分组规则，只让改名的旧路径进入改动路径集合，所以：

- 没有既有用例需要修改、删除或放宽断言。
- 修复后需回归：`worktree-lifecycle-req-20261125-005.test.mjs`（49 例，覆盖认领、合回、停放、交回分析、复验重试等全部工作区流程）。

### 运行命令

```bash
node --test scripts/tests/bin/agent/worktree-rename-closeout-bug-20261202-006.test.mjs
npx eslint scripts/tests/bin/agent/worktree-rename-closeout-bug-20261202-006.test.mjs
```

分析阶段实际执行结果（2026-12-02）：3 例均红灯（ERR_ASSERTION）；lint 0 错误 0 警告。

## 具体用例

### EXPECT-01 改名的新旧两个路径一起进收口提交

规格文字（与 README 逐字一致）：

> 前置：工作区里把一个已跟踪的文件改名并修改新文件，git 把它识别成改名。操作：`atb report`。预期：业务组提交同时包含新路径（新增）和旧路径（删除）；dev 上旧路径不存在，新路径的内容是在工作区里写的；dev 只快进、提交是单亲；工作区目录被删除，`atb show` 不再有工作区记录，不出现「清理待处理」；条目进入待测试。两种情况都要成立：改名随「保存现场」提交进了工作分支（正常上报）；「保存现场」的提交被 git 拒绝、改名仍留在暂存区时（系统文档写明此时由分组提交兜底）。分组规则不变：条目文档、测试文件、业务代码仍按 doc / test / 业务各组提交。

#### 正常流程

##### SC-BUG-20261202-006-01 改名随保存现场提交后收口同时提交新旧两个路径

- 对应预期：EXPECT-01（正常上报；本次事故实际走的路径）。
- 前置数据：dev 基线含 `src/legacy.js`；认领后在工作区把它改名为 `src/renamed.js`、追加一行并暂存。
- 入口操作：`atb report`。git 命令边界按真实 git 的格式列提交文件——对改名只列新路径，除非命令带 `--no-renames`。
- 预期：上报成功；dev 上的业务组提交同时包含 `src/renamed.js` 与 `src/legacy.js`；dev 上旧文件不存在、新文件内容是工作区里写的；dev 只快进且业务组提交为单亲；工作区目录与工作分支删除，`atb show` 的工作区字段为 null；条目为 in-progress 且写入 `agentCompletedAt`。
- 独立观测：提交路径来自看板目录 Git 面的提交清单；文件存在性与内容用 `git show HEAD:路径` 直接读 dev；工作区目录用文件系统检查。
- 当前实际：业务组提交只有 `src/renamed.js`，红灯。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-rename-closeout-bug-20261202-006.test.mjs","method":"testRenamedPathsSurviveSceneCommitCloseout"}
```

##### SC-BUG-20261202-006-02 现场保存失败改名留在暂存区时收口仍提交新旧两个路径

- 对应预期：EXPECT-01（「保存现场」提交失败的情况）。
- 前置数据：同上；另外让工作区里的「上报前保存现场」提交被 Git 拒绝一次、紧随其后的退暂存也失败一次，改名原样留在暂存区。
- 入口操作：`atb report`。git 命令边界按真实 git 的格式输出状态——已暂存的改名是一行 `R  src/legacy.js -> src/renamed.js`。
- 预期：上报成功；业务组提交同时包含两个路径；dev 上旧文件不存在、新文件内容正确；dev 只快进；工作区目录删除、`atb show` 的工作区字段为 null；条目待测试。
- 当前实际：业务组提交只有 `src/renamed.js`，红灯。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-rename-closeout-bug-20261202-006.test.mjs","method":"testRenamedPathsSurviveWhenSceneSaveFails"}
```

### EXPECT-02 旧路径的冲突检查与普通路径一致

规格文字（与 README 逐字一致）：

> 前置：同 EXPECT-01（正常上报），并且主仓（dev 的检出目录）里对旧路径有未提交的改动。操作：`atb report`。预期：上报命令本身正常结束，但合回失败，输出说明「看板目录或目标分支检出目录里有会冲突的未提交改动」并点名旧路径；主仓里的改动原样保留、不被覆盖；dev 不变；工作区保留并标注为合回失败。修复前旧路径不参与这项检查。

#### 异常流程

##### SC-BUG-20261202-006-03 主仓对被改名的旧路径有未提交改动时合回失败并点名旧路径

- 对应预期：EXPECT-02。
- 前置数据：工作区里改名并暂存（同 SC-01）；主仓里把 `src/legacy.js` 改写后不提交。
- 入口操作：`atb report`。git 命令边界按真实 git 的格式列提交文件（同 SC-01）。
- 预期：上报命令退出码 0；输出含「会冲突的未提交改动」并点名 `src/legacy.js`；主仓里 `src/legacy.js` 的内容仍是改写后的文字；dev 的 HEAD 不变；工作区目录保留，`atb show` 的工作区状态为 `merge-failed`。
- 当前实际：冲突没被查出来，合回照常进行，输出是「已合回，清理待处理：工作区存在未交付的改动：src/legacy.js」，红灯。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-rename-closeout-bug-20261202-006.test.mjs","method":"testRenameOldPathConflictIsDetectedBeforeMerge"}
```

## 未覆盖范围

- 主仓里有已暂存改名时冲突检查对新旧两个路径的判定（与本单修复的解析函数相同，但没有单独的用例）。
- 真实 git 下的端到端复现：自动化用例在 lite 版 git 上通过命令边界改写输出复现，没有在真实 git 仓库里跑；真实事故的现场提交 `f6316543` 已用真实 git 命令人工核对过（`--name-only` 不列旧路径，`--no-renames` 才列）。
- 「保存现场」提交失败后退暂存成功的情况：此时改名变成未暂存删除加未跟踪文件，两条都是普通路径，本来就不会丢旧路径，不需要修复也没有登记用例。
