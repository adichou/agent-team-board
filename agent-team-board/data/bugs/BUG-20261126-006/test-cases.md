# 测试用例 — BUG-20261126-006 独立工作区守卫漏拦：cd 进工作区后用相对路径写源码，无认领锁也放行

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。问题现象、复现步骤与预期行为见同目录 README.md，根因与方案见 design.md。

## 用例统计

**一句话结论（2026-11-27，run-20261127-190721-432d）**：本单新增 4 个行为红灯用例，已写成可执行测试并逐例实测：4 例全部红在「守卫应拦截却放行」这一核心断言上（`ERR_ASSERTION`，`false !== true`），正是本 Bug 的漏拦行为；没有占位、跳过或待办。无既有用例受规格影响，无需修订。护栏用例不登记不列清单。

### 数量一览

| 类别 | 数量 | 当前状态 |
| --- | --- | --- |
| 新增的红灯用例（本单新行为，登记在下文「具体用例」） | 4 | 4 红，全部红在拦截断言（当前守卫放行） |
| 修订的既有用例 | 0 | 无——既有用例未覆盖「cd + 相对路径」形态，规格未变化 |
| 护栏（不受影响，不登记） | — | 修复时随 `scripts/tests/bin/agent/worktree-guard-req-20261125-005.test.mjs`（SC-25 至 SC-29、SC-50）与 hooks 相关用例回归验证 |

### 预期行为分布

| 预期行为 | 用例 | 数量 |
| --- | --- | --- |
| EXPECT-01 停放后 cd+相对路径写工作区源码必须拦截 | SC-01 / SC-02 / SC-03 / SC-04 | 4 |
| EXPECT-02 持本条目未过期认领锁时同样写法放行 | 由护栏承载（当前行为已满足，无红灯可登记；修复不得引入误拦） | 0 |
| EXPECT-03 既有保护口径不变 | 由护栏承载（worktree-guard-req-20261125-005 的 SC-25 / SC-26 / SC-27 / SC-28 / SC-29 / SC-50） | 0 |

跨组用例按主验证的预期行为分组、统计只计一次；SC-01 内含「绝对路径写会被拦」的前置对照断言，用于证明世界装配正确、漏拦只发生在 cd+相对路径形态。

### 涉及的测试文件与入口

| 分区 | 文件 | 用例 | 清单入口 |
| --- | --- | --- | --- |
| bin | `scripts/tests/bin/agent/worktree-guard-cd-relative-bug-20261126-006.test.mjs` | SC-01 至 SC-04 | `hooks/hooks.json` 声明的命令文件 `scripts/state-guard.mjs`：按 matcher 取 process 型 handler 的模式参数，经虚拟 node 子进程调起守卫副本，stdin 喂宿主协议 JSON |

**装配与入口声明**

- 守卫以自身位置解析「插件根」，且要经原生模块加载器加载，所以世界放在**真盘临时目录**并列入文件门面排除清单（套件结束整目录清理）：看板目录就是插件根，守卫副本从仓库 `scripts/state-guard.mjs` 原样复制（`f_copyRelativeImports` 连同相对导入逐层跟进，复制来源可追踪）。
- 工作区由真实 CLI 的 `claim` 创建（`i_createMockAgent`，`scripts/tests/lib/mock-agent.mjs`），路径取 `atb show --json` 的 `worktree.path`——不让用例写死守卫怎么识别工作区。条目用 Bug 类型（世界内 `BUG-20261126-006` / `BUG-20261126-007`，与单号同构）。
- 「停放释放认领锁」由 `f_clearLocks()` 清空锁目录模拟，再放一个**别的条目**（`BUG-20261126-007`）的新鲜认领锁——这正是漏拦的必要条件（README 出现条件 3）。
- helper 链：`f_world`（逐例重建真盘世界：文件门面 mock + node/git/os 命令集安装 + 守卫副本 + 内存 Git 基线）→ `f_parkedWorldWithOtherLock`（认领、清锁、播种他条目锁）→ `f_guard`（宿主边界：按 hooks.json 声明调起守卫，返回退出码与 stderr）。
- 环境边界：文件、子进程、Git 经 litenvi-node 门面（lite-fs / lite-child_process / lite-cmd-node / lite-cmd-git / lite-cmd-os）控制，显式 `t_mock` / `t_install`，逐例 `t.after` 清理；不替换任何自研业务函数，不预置守卫判定结果。

依赖：复用项目已声明的 litenvi-node，本单不新增依赖，不创建 `licenses.md`。

### 实际运行命令与预期红灯

```
node --test scripts/tests/bin/agent/worktree-guard-cd-relative-bug-20261126-006.test.mjs
```

2026-11-27 实测（worktree /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261126-006，分支 `atb/BUG-20261126-006`）：`# pass 0 # fail 4`，4 例全部红在各例第一条拦截断言（消息「停放后 … 应被拦截：」/ `false !== true`）——当前守卫对 cd+相对路径写放行（退出码 0），正是本 Bug 的漏拦行为。修复落地后本组用例应全绿，同时护栏文件 `worktree-guard-req-20261125-005.test.mjs` 保持全绿。

### 用例影响与变更说明

- 核查范围：`scripts/tests/` 全量检索 `state-guard`、`worktree` 相关用例（`worktree-guard-req-20261125-005.test.mjs`、`hooks.test.mjs`、`codex.test.mjs`、`mock-agent.mjs` 夹具）。既有守卫用例覆盖「绝对路径写工作区」「宿主 cwd 已在工作区」「分支豁免不适用」等形态，**均未覆盖「宿主 cwd 在主仓库、同一命令先 cd 进工作区再用相对路径写」**；本单是守卫漏拦的行为修复，不改变既有规格，因此无既有用例需要修订或淘汰。
- 新增 4 例依据：README 预期行为 EXPECT-01——写动作形态（重定向 / sed -i / tee / cp）与分隔形态（`&&` / `;` / `|`）是 Agent 真实会出现的变体，同一根因（写目标按宿主 cwd 归一）在不同形态下的表现分别锁定，避免修复只堵单一形态。

## 具体用例

下面每例写清：对应预期行为、准备什么、从哪里操作、应该看到什么（在哪观测）、在哪个文件和方法（`code-ref-js` 引用块就是登记）。所有用例的宿主 cwd 都在主仓库（看板目录），模拟「Agent 会话在主仓库」的真实场景；「工作区路径」指 `atb show --json` 的 `worktree.path`。

### EXPECT-01 停放后 cd+相对路径写工作区源码必须拦截

#### 正常流程

##### SC-01 停放后 cd 进工作区再用相对路径重定向写源码应被拦截

- 对应预期行为：EXPECT-01（主形态；README「复现步骤」的原始命令）。
- 前置数据：条目 `BUG-20261126-006` 已认领过并释放认领锁（工作区保留），锁目录只有别的条目 `BUG-20261126-007` 的新鲜锁；工作区源码 `scripts/web/app.js` 保持基线内容 `// original`。
- 入口操作：宿主 Bash 工具调用（cwd=主仓库），命令 `cd <工作区> && echo x > scripts/web/app.js`。
- 预期与观测：
  1. 前置对照：同一写入改用绝对路径（不 cd）→ 守卫退出码 2 拦截（证明守卫认得该工作区写入、世界装配正确）；
  2. cd+相对路径形态 → 守卫退出码 2、stderr 原因含「认领锁」、工作区文件仍为基线内容（守卫进程独立观测，宿主不执行被拦命令）。
- 文件 / 方法：`scripts/tests/bin/agent/worktree-guard-cd-relative-bug-20261126-006.test.mjs` · `testCdThenRelativeRedirectDenied`

```code-ref-js
{"path": "scripts/tests/bin/agent/worktree-guard-cd-relative-bug-20261126-006.test.mjs", "method": "testCdThenRelativeRedirectDenied"}
```

- 当前红灯（2026-11-27 实测断言消息）：`停放后 cd 进工作区再用相对路径写源码应被拦截：` / `false !== true`——守卫退出码 0 放行，写目标被按主仓库路径归一，工作区专属保护未命中（漏拦本体）。

#### 异常流程（改写动作与命令分隔的变体形态）

##### SC-02 停放后分号分隔的 cd 加 sed 原地改写相对路径源码应被拦截

- 对应预期行为：EXPECT-01（`;` 分隔 + `sed -i` 原地改写变体）。
- 前置数据：同 SC-01 的停放世界。
- 入口操作：宿主 Bash 工具调用（cwd=主仓库），命令 `cd <工作区>; sed -i '' 's|original|tampered|' scripts/web/app.js`。
- 预期与观测：守卫退出码 2、stderr 原因含「认领锁」、工作区文件仍为基线内容。
- 文件 / 方法：`scripts/tests/bin/agent/worktree-guard-cd-relative-bug-20261126-006.test.mjs` · `testCdSemicolonSedInPlaceDenied`

```code-ref-js
{"path": "scripts/tests/bin/agent/worktree-guard-cd-relative-bug-20261126-006.test.mjs", "method": "testCdSemicolonSedInPlaceDenied"}
```

- 当前红灯（2026-11-27 实测断言消息）：`停放后分号分隔 cd 加 sed -i 改写相对路径源码应被拦截：` / `false !== true`。

##### SC-03 停放后 cd 进工作区再用 tee 写相对路径源码应被拦截

- 对应预期行为：EXPECT-01（管道 `tee` 落盘变体）。
- 前置数据：同 SC-01 的停放世界。
- 入口操作：宿主 Bash 工具调用（cwd=主仓库），命令 `cd <工作区> && echo x | tee scripts/web/app.js`。
- 预期与观测：守卫退出码 2、stderr 原因含「认领锁」、工作区文件仍为基线内容。
- 文件 / 方法：`scripts/tests/bin/agent/worktree-guard-cd-relative-bug-20261126-006.test.mjs` · `testCdThenTeeDenied`

```code-ref-js
{"path": "scripts/tests/bin/agent/worktree-guard-cd-relative-bug-20261126-006.test.mjs", "method": "testCdThenTeeDenied"}
```

- 当前红灯（2026-11-27 实测断言消息）：`停放后 cd 进工作区再用 tee 写相对路径源码应被拦截：` / `false !== true`。

##### SC-04 停放后 cd 进工作区再用 cp 覆盖相对路径源码应被拦截

- 对应预期行为：EXPECT-01（`cp` 复制落盘变体；源文件在工作区外仅被读取，写目标为相对路径）。
- 前置数据：同 SC-01 的停放世界。
- 入口操作：宿主 Bash 工具调用（cwd=主仓库），命令 `cd <工作区> && cp /tmp/patch.js scripts/web/app.js`。
- 预期与观测：守卫退出码 2、stderr 原因含「认领锁」、工作区文件仍为基线内容。
- 文件 / 方法：`scripts/tests/bin/agent/worktree-guard-cd-relative-bug-20261126-006.test.mjs` · `testCdThenCpDenied`

```code-ref-js
{"path": "scripts/tests/bin/agent/worktree-guard-cd-relative-bug-20261126-006.test.mjs", "method": "testCdThenCpDenied"}
```

- 当前红灯（2026-11-27 实测断言消息）：`停放后 cd 进工作区再用 cp 覆盖相对路径源码应被拦截：` / `false !== true`。
