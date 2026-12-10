# 测试用例 — REQ-20261130-002 迁移 ATB Agent 测试至 lite-ai-agent 新宿主接口

> 本文记录本单的用例、受影响的既有用例、修订依据和分析确认结论。用例都经真实入口驱动：模拟 Agent 的公开入口（`i_createMockAgent` 的各工具方法与命令行边界、`i_createHumanTerminal`）、真实钩子配置（`hooks/hooks.json`、`hooks/codex.json`）和真实守卫 `scripts/state-guard.mjs`，不替换业务函数。
>
> **本轮（2026-11-30 第二轮分析，开发交回后）的结论**：开发交回的既有用例修订（14 个文件 42 例，数量说明见「用例影响与变更」）和 1 处守卫改动，经逐条对照规格、迁移前后差异和上游源码核实，全部成立，予以确认。本轮没有新增或改写用例，只把文档整理成「先统计、再按规格维度分组」的结构，并写明每例的输入、预期和观测位置。条目工作区里已经留着开发的实现，所以本单用例现在是绿的。

## 用例统计

**总用例 20 例：19 例行为用例，加 1 例加载护栏（ATB-AGENT-01）。** 护栏只确认装配能加载，不计入任何规格维度的用例数，也不要求红灯。

| 规格维度 | 正常流程 | 异常流程 | 数量 | 测试文件 |
| --- | --- | --- | --- | --- |
| SPEC-01 装配迁移到 initAdapter，不再引用已移除接口 | — | SC-18 | 1 | `scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs` |
| SPEC-02 Agent 命令经宿主终端工具执行，自动经过钩子 | SC-02、SC-03、SC-04 | SC-05、SC-12、SC-15 | 6 | 同上 |
| SPEC-03 保留宿主差异 | SC-11、SC-19 | SC-16 | 3 | 同上 |
| SPEC-04 只跑守卫的用例迁为完整工具调用，守卫覆盖不丢失 | SC-09、SC-20 | SC-10、SC-13 | 4 | 同上 |
| SPEC-05 读取状态检查，区分各类失败 | SC-08、SC-17 | SC-06、SC-07、SC-14 | 5 | 同上 |
| SPEC-06 盘点消费方、记录受影响用例与修订依据 | 见下方「用例影响与变更」 | — | — | 14 个既有文件 |
| 护栏（不计入维度） | — | — | 1 | `scripts/tests/bin/agent/host-loading-req-20261130-002.test.mjs` |

SC-20 同时关联 SPEC-03（两种宿主的调用方式不同），统计时只计在 SPEC-04 一次。

**红灯与执行状态**：这 20 个引用块在本轮领取时就已经写在本文里，按项目规则不再要求红灯，也不对它们所在文件单独跑 lint。本轮实际执行结果是 20 例全部通过，原因是工作区里已有开发留下的实现，不代表「分析阶段的红灯」；迁移前该文件因 `createHost` 不存在而整体加载失败，那才是当时的红灯（见文末「运行命令与结果」）。

**测试入口分区与 helper 链**（项目启用 `atb/no-undeclared-entry-in-test`）：

- 本单两个测试文件都在 `bin/agent/`，入口是 `package.json` 声明的 bin 命令 `atb`。
- Agent 命令的调用链：用例 → `i_createMockAgent`（`scripts/tests/lib/mock-agent.mjs`）→ 宿主终端工具 `initAdapter(...).Bash`（ZCode）或 `exec_command`（Codex）→ `atb …`。钩子按 `hooks/hooks.json`、`hooks/codex.json` 调起 `scripts/state-guard.mjs`。
- 人工操作的调用链：用例 → `i_createHumanTerminal` → 直接启动 `atb …`，不经宿主工具与钩子。安装环境由 `i_installedAtbEnv`（`scripts/tests/lib/installed-atb.mjs`）提供。
- 既有消费方中 `ui/` 的测试：`i_openBoard`（`scripts/tests/lib/lite-board.mjs`）经 `atb serve` 启动看板并进入首页，再用 `i_createMockAgent` 驱动命令。
- 入口规则识别宿主终端工具，依赖本机 `atb-eslint-plugin` 里尚未提交的规则增强（见 README「待人工确认」第 1 点）。装配侧配合两点：命令串以 `atb` 字面量开头，宿主终端调用直接写在 `run` 函数体里。

**litenvi 装配**：文件、子进程走 lite 门面（`lite-fs`、`lite-child_process`、`lite-cmd-node`）；`litenvi-node` 复用项目已有依赖（本机经软链接指向本地仓库，含尚未提交的 `initAdapter` 改动），本单没有新增依赖，也没有发现 litenvi 能力缺口。

### 用例影响与变更（SPEC-06）

#### 消费方盘点

导入 `scripts/tests/lib/mock-agent.mjs` 的测试文件：迁移前 56 个，加上本单新增的 1 个共 57 个。README 里写的「匹配 mock-agent 导入或工厂使用的文件 57 个」是检索范围，两者数量接近但含义不同。

| 使用方式 | 文件数（约） | 迁移后的处理 |
| --- | --- | --- |
| 只用命令行边界（`run` / `call` / `json`） | 49 | 无需改动。返回形状 `{ code, signal, out, err }` 不变；内部改为经宿主终端工具执行，每条命令执行前多经过一次守卫 |
| 用工具调用边界并断言宿主判定对象的内部字段 | 2（`hooks.test.mjs`、`lite-ai-agent-req-20261126-004.test.mjs`） | 判定对象在新接口里不存在，改为断言可观察结果 |
| 用 Agent 执行人工专属操作（接受、置计划、确认完成、答复待决策并复工） | 9 | 改走人工终端 `i_createHumanTerminal`，近 30 处 |
| 对已有文件写入或编辑但此前没有读取 | 3（`hooks.test.mjs`、`ui/setting/litenvi-bug-doc-req-20261031-001.test.mjs`、`ui/setting/litenvi-test-scope-req-20261031-001.test.mjs`） | 按宿主读取状态检查补上读取步骤 |

#### 既有用例的修订（14 个文件 42 例）与分析确认结论

**数量说明**：开发阶段记录的是「38 例」。本轮按迁移前后的差异逐文件清点，改动落在 14 个文件的 42 个用例上：断言方式修订 9 例、exec_command 改由 Codex 宿主发起 2 例、写入前补读取 5 例、人工专属操作改走人工终端 26 例。其中 2 例（deleted-case-file、refine-existing-refs）只改了它们共用的辅助函数，用例正文没动。两个数字为什么不同待确认（可能是统计口径不同），不影响下面的成立结论。

修订都没有放宽断言。每一条都是因为被断言的对象在新宿主接口里不存在或形态变了，改为断言同样事实的可观察结果；涉及的规格不变。下表最后一列是本轮分析的核实结论。

| 文件 | 用例 | 原来的断言对象 | 现在的行为与原因 | 修订动作与依据 | 分析核实结论 |
| --- | --- | --- | --- | --- | --- |
| `scripts/tests/bin/agent/lite-ai-agent-req-20261126-004.test.mjs` | 6 例（ZCode 调起守卫、ZCode 未命中放行、Codex 拦截状态补丁、Codex 命令型工具、Codex 未命中放行、未登记协议） | `dispatchTool` 返回的判定对象：`decision`、`matched`、`runs[].code`、`runs[].args`、`runs[].timeoutMs`、`deniedBy` | 新接口只有工具方法，钩子拒绝时工具抛 `HOOK_BLOCKED`，没有判定对象。守卫的命令、参数、超时改从 lite-child_process 的调用账本观察。Codex 放行的命令会真实执行，改用 `atb list --json` 并断言真实输出。「shell_command」在新接口里不是工具，空配置对照替代。报错文案随宿主实现变为「未支持宿主协议「trae」，可用：zcode、codex」 | 逐例改为断言拦截与否、拦截原因、文件是否变化、守卫调用记录。依据：规格 3「工具真实返回值与便捷返回值应明确区分」、规格 4「迁为完整工具调用」。用例标题相应调整 1 例（「返回完整判定结果」改为「拦截状态直写」） | 成立。对照上游源码：`initAdapter` 的返回实例只有工具方法；拒绝统一抛 `HOOK_BLOCKED`；未登记协议的报错文案与用例一致。原先断言的命令、参数、超时三项在调用账本里仍逐一断言，没有丢失 |
| `scripts/tests/bin/agent/hooks.test.mjs` | S4、S5、S5b（放行的写入与编辑） | 直接对已有文件 Write / Edit | 新接口要求覆盖或编辑已有文件前，先经同一实例读取 | 在写入前补 `agent.read(...)`。依据：规格 5 | 成立。上游工具实现里未读取就写会报「has not been read yet」，与 SC-08 一致 |
| 同上 | S7、S8（exec_command 等价拦截） | ZCode 宿主上调用 `exec_command`；S8 运行 `node <临时夹具>/scripts/atb.mjs status … accepted` | 新接口里 `exec_command` 只属于 Codex 宿主，ZCode 只有 Bash。S8 原来指向的脚本在临时夹具里并不存在（守卫拦截在前所以从未执行），入口规则现在会如实指出它不是声明入口 | 改用 Codex 宿主发起；S8 的命令改用 bin 命令名 `atb status … accepted`，守卫照样拦截。依据：规格 1、规格 3 | 成立。上游源码确认 `exec_command` 只在 Codex 实例上。拦截断言原样保留 |
| 同上 | S11（Read 不命中条目） | 便捷返回的 `content` 带末尾换行；由装配内部断言「没有守卫调用」 | 宿主读取工具按行返回，不带末尾换行；装配不再替用例做断言 | 期望内容去掉末尾换行；守卫调用次数改由用例经调用账本断言。依据：规格 3 | 成立。「没有守卫调用」这一事实现在由用例自己断言，比原来藏在装配里更直接 |
| 同上 | S12（只读 atb 命令经守卫放行且可执行） | `dispatchTool` 判定对象；`exec_command` 只跑守卫不执行 | 放行后命令真实执行，守卫退出码不可观察 | 改为经 Bash 执行 `atb list --json`，断言退出码 0、真实输出、守卫调用一次。标题由 exec_command 改为 Bash。依据：规格 4 | 成立。原来断言「守卫退出码 0」，现在改为断言「命令真实执行成功且守卫被调起一次」，证明的是同一件事 |
| `scripts/tests/bin/agent/codex.test.mjs` | 1 例（Codex command hook 拦截状态直写） | `dispatchTool('Write', …)` 的判定对象与守卫退出码 | Codex 宿主没有 Write 工具，文件改动经补丁下发，钩子按 Write / Edit 别名命中同一条 file 守卫 | 改为经补丁改写状态文件，断言被拦截、原因可读、文件不变。依据：规格 3、规格 4 | 成立。上游源码确认 Codex 实例只有 `exec_command`、`write_stdin`、`apply_patch`，且 `apply_patch` 匹配 Edit/Write 别名 |
| `scripts/tests/ui/setting/litenvi-bug-doc-req-20261031-001.test.mjs` | SC-LITENVI-BUGDOC-01 | 直接覆盖已有的 README | 同 S4：需要先读取 | 补读取步骤。依据：规格 5 | 成立 |
| `scripts/tests/ui/setting/litenvi-test-scope-req-20261031-001.test.mjs` | SC-LITENVI-SCOPE-06 | 同上 | 同上 | 补读取步骤。依据：规格 5 | 成立 |
| `scripts/tests/ui/tasks/confirm-close-on-plan-bug-20261128-004.test.mjs` | 6 例（涉及置已计划、答复待决策并复工，共 9 处调用） | 经模拟 Agent 执行 `atb status … planned`、`atb hold answer`、`atb hold resume` | 这些是人工专属操作。Agent 经宿主终端执行会被守卫拦截（这正是新行为，见 SC-05） | 改走人工终端。依据：规格 2「Agent 命令经宿主终端工具执行，内部自动触发 hooks」 | 成立。只换了发起方，命令与后续断言都没动 |
| `scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` | 7 例（共 8 处调用，含置已计划、置完成、答复待决策并复工） | 同上 | 同上 | 改走人工终端（收进世界装配函数 `f_world` 返回的 `human`）。依据同上 | 成立。同上 |
| `scripts/tests/bin/agent/requeue-baseline-bug-20261128-007.test.mjs` | 3 例 | 同上（置已计划） | 该文件的世界把 `node` 命令换成了替身，守卫实际没有运行，原先不报错只是侥幸 | 改走人工终端，不再依赖守卫失效。依据同上 | 成立。同上 |
| `scripts/tests/bin/agent/baseline-stale-entries-bug-20261129-001.test.mjs` | 4 例 | 同上 | 同上 | 同上 | 成立。同上 |
| `scripts/tests/bin/agent/worktree-reverify-bug-20261129-008.test.mjs` | 2 例 | 同上 | 同上 | 同上 | 成立。同上 |
| `scripts/tests/bin/agent/deleted-case-file-bug-20261129-003.test.mjs` | 1 例 | 同上 | 同上 | 同上 | 成立。同上 |
| `scripts/tests/bin/agent/delete-worktree-req-20261126-005.test.mjs` | 1 例（人工依次回退状态的循环） | 同上 | 同上 | 同上 | 成立。同上 |
| `scripts/tests/bin/agent/report-confirmed-cases-req-20261125-001.test.mjs` | 1 例 | 同上 | 同上 | 同上 | 成立。同上 |
| `scripts/tests/bin/tasks/refine-existing-refs-bug-20261128-008.test.mjs` | 1 例（人工移回已接受） | 同上 | 同上 | 同上；辅助函数 `f_backToAccepted` 去掉不再使用的 Agent 参数 | 成立。同上 |

本轮执行命令（在条目工作区根目录）：

```bash
# 上表涉及的 9 个「人工专属操作改走人工终端」文件与 5 个「断言方式修订」文件
node --test $(grep -rl "mock-agent" scripts/tests --include='*.test.mjs')
```

#### 生产代码的一处改动与分析确认结论

`scripts/state-guard.mjs`（守卫，file 模式）新增识别补丁文本的载体 `patch_text`。原因：ZCode 的补丁工具在新接口里以 `{ patch_text }` 传入补丁，守卫原先只认 `{ command }` 和 `{ patch }`，读不到补丁内容就会放行——实测改写状态文件的补丁没有被拦截（迁移中途 SC-10 失败）。

**分析结论：成立，属于本单范围。** 规格 4 明确要求「不得通过更换工具入口减少原有守卫覆盖」。不补这一处，ZCode 补丁入口的守卫覆盖就比迁移前少。覆盖它的用例是 SC-10 与 `hooks.test.mjs` 的 S10。

## 具体用例

每例写明：对应规格、输入（准备什么数据、从哪里操作）、预期（能看到什么结果）、独立观测（从哪里确认，不只看返回值）、实际文件与方法。文件未注明时均为 `scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs`。

### 加载护栏（不计入规格维度）

#### ATB-AGENT-01 已安装的宿主可以加载 ATB Agent 测试装配

输入为项目实际解析到的 litenvi-node 及 ATB Agent 工厂。先确认同一安装环境的终端帮助正常，再加载工厂，通过 Codex Agent 查询空看板并验证空条目列表。

- 独立观测：`atb list --json` 的退出码与输出。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/bin/agent/host-loading-req-20261130-002.test.mjs",
  "method": "testAgentFixtureLoads"
}
```

### SPEC-01 装配迁移到 initAdapter，不再引用已移除接口

#### 正常流程

装配加载与两种宿主的正常调用分别由加载护栏和 SPEC-02 的用例覆盖，本维度没有单独的正常流程用例。

#### 异常流程

##### SC-18 未登记的宿主协议在创建时明确报错

- 对应规格：SPEC-01（装配迁移后，协议校验随新接口）。
- 输入：以 `claude` 作为协议调用 `i_createMockAgent`。
- 预期：创建时报错，错误信息列出可用协议 zcode、codex；不静默退回某个缺省宿主。
- 独立观测：创建时抛出的错误。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs","method":"test_SC_18_未登记的宿主协议在创建时明确报错"}
```

### SPEC-02 Agent 命令经宿主终端工具执行，自动经过钩子

#### 正常流程

##### SC-02 Agent 命令经 ZCode Bash 工具执行并自动经过守卫

- 对应规格：SPEC-02。
- 输入：空看板世界，ZCode 宿主的 mock Agent 经命令行边界执行 `atb list --json`。
- 预期：退出码 0，输出为空看板的条目清单；命令执行前守卫以 bash 模式被调起一次。
- 独立观测：命令返回的退出码与输出；lite-child_process 调用账本里守卫的命令与参数。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs","method":"test_SC_02_Agent_命令经_ZCode_Bash_工具执行并自动经过守卫"}
```

##### SC-03 Agent 命令经 Codex exec_command 工具执行并轮询会话

- 对应规格：SPEC-02、SPEC-03。
- 输入：空看板世界，Codex 宿主的 mock Agent 执行同一命令。
- 预期：命令未结束时按会话号轮询到结束；退出码 0、输出空清单，守卫以 bash 模式调起一次。
- 独立观测：命令返回的退出码与输出；调用账本。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs","method":"test_SC_03_Agent_命令经_Codex_exec_command_工具执行并轮询会话"}
```

##### SC-04 Agent 认领与上报经终端工具真实执行并改变业务状态

- 对应规格：SPEC-02。
- 输入：人工终端创建条目、接受、移入计划后，Agent 执行 `atb claim` 与 `atb report`。
- 预期：两条命令都成功；条目进入「待人工确认完成」（状态为开发中、完成时间已写入）；两条命令都调起过守卫。
- 独立观测：`atb show --json` 返回的状态与完成时间；调用账本。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs","method":"test_SC_04_Agent_认领与上报经终端工具真实执行并改变业务状态"}
```

#### 异常流程

##### SC-05 人工专属状态命令对 Agent 终端被拦截、对人工终端放行

- 对应规格：SPEC-02（拦截）、SPEC-04（执行前拦截时无业务副作用）。
- 输入：已创建的需求条目；Agent 执行 `atb status <编号> done`；人工终端按合法路径推进后执行同一命令。
- 预期：Agent 的命令被守卫拦截，返回拦截原因，退出码为空，条目状态不变；人工终端执行成功，条目变为已完成。
- 独立观测：命令返回的拦截标记与原因；`atb show --json` 的状态。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs","method":"test_SC_05_人工专属状态命令对_Agent_终端被拦截_对人工终端放行"}
```

##### SC-12 执行后拒绝保留已发生的副作用

- 对应规格：SPEC-04（执行后拒绝保留已发生的副作用）。
- 输入：自定义钩子在 PostToolUse 对 Bash 一律拒绝；Agent 用 Bash 新建一个需求条目。
- 预期：工具调用报告被拦截，但条目已经创建，清单里能查到。
- 独立观测：工具返回的拦截标记；人工终端 `atb list` 的条目数。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs","method":"test_SC_12_执行后拒绝保留已发生的副作用"}
```

##### SC-15 命令超时在工具返回值中标明

- 对应规格：SPEC-02（会话与超时按宿主契约处理）、SPEC-05（超时不是拦截）。
- 输入：Bash 执行一条 5 秒后才结束的命令，超时设 50 毫秒。
- 预期：不报拦截，工具返回值标明超时与超时状态。
- 独立观测：工具真实返回值的 `timedOut` 与 `status`。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs","method":"test_SC_15_命令超时在工具返回值中标明"}
```

### SPEC-03 保留宿主差异

#### 正常流程

##### SC-11 Codex 补丁改写状态文件被拦截，普通补丁放行落盘

- 对应规格：SPEC-03（Codex 补丁接收字符串）、SPEC-04。
- 输入：Codex 宿主的 mock Agent 先提交改写状态文件的补丁，再提交项目内新增文件的补丁。
- 预期：改写状态文件的补丁被拦截且文件不变；新增文件的补丁放行、真实写入，返回值列出新增文件。
- 独立观测：工具返回的拦截标记；卷内文件内容；工具真实返回值。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs","method":"test_SC_11_Codex_补丁改写状态文件被拦截_普通补丁放行落盘"}
```

##### SC-19 Codex 终端工具在钩子中的规范名是 Bash

- 对应规格：SPEC-03（hooks 中规范名为 Bash）。
- 输入：只匹配 Bash 的拒绝钩子下调用 `exec_command`；只匹配 `exec_command` 的拒绝钩子下调用同一命令。
- 预期：前者被拦截；后者不被拦截（钩子按规范名匹配，不按工具原名）。
- 独立观测：工具返回的拦截标记。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs","method":"test_SC_19_Codex_终端工具在钩子中的规范名是_Bash"}
```

#### 异常流程

##### SC-16 Codex 执行会话可轮询并取消

- 对应规格：SPEC-01（Codex 使用 write_stdin）、SPEC-06 保留的「取消」分支。
- 输入：`exec_command` 启动长时间命令并很快返回会话号；`write_stdin` 发送中断字符。
- 预期：首次返回带会话号；中断后会话结束，退出码为空。
- 独立观测：`exec_command` 与 `write_stdin` 的真实返回值。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs","method":"test_SC_16_Codex_执行会话可轮询并取消"}
```

### SPEC-04 只跑守卫的用例迁为完整工具调用，守卫覆盖不丢失

#### 正常流程

##### SC-09 Edit 读取后替换成功，旧文本不匹配时工具失败

- 对应规格：SPEC-04（放行时实际执行）、SPEC-05（区分文件工具自身失败）。
- 输入：读取文件后做一次匹配的替换，再做一次旧文本不存在的替换。
- 预期：匹配的替换成功并写入文件；旧文本不存在时报「找不到旧文本」，文件保持上一次内容。
- 独立观测：卷内文件内容；工具抛出的错误。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs","method":"test_SC_09_Edit_读取后替换成功_旧文本不匹配时工具失败"}
```

##### SC-20 Bash、exec_command 与补丁入口都保留守卫覆盖

- 对应规格：SPEC-04（主）、SPEC-03。关联 `hooks.test.mjs` 的 S6、S7、S10。
- 输入：ZCode 的 Bash 与补丁、Codex 的 exec_command 与补丁各调用一次。
- 预期：四次调用都成功并真实执行；ZCode 的守卫按 bash、bash、file 模式调起，Codex 的补丁同时命中别名条目，守卫按 bash、file、file 模式调起。
- 独立观测：工具真实返回值里的退出码与输出；卷内文件；调用账本。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs","method":"test_SC_20_Bash_exec_command_与补丁入口都保留守卫覆盖"}
```

#### 异常流程

##### SC-10 ZCode 补丁放行时真实落盘，改写状态文件时被拦截

- 对应规格：SPEC-04（不得通过更换工具入口减少守卫覆盖）、SPEC-03（ZCode 补丁接收补丁文本对象）。
- 输入：ZCode 宿主的 mock Agent 先后提交「项目内新增文件」和「改写状态文件」两个补丁。
- 预期：新增文件的补丁放行并真实写入；改写状态文件的补丁被拦截，状态文件不变。
- 独立观测：卷内文件内容；工具返回的拦截标记与原因。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs","method":"test_SC_10_ZCode_补丁放行时真实落盘_改写状态文件时被拦截"}
```

##### SC-13 守卫拒绝、工具失败、命令非零退出与钩子装配故障可区分

- 对应规格：SPEC-05。
- 输入：Write 直写状态文件；未读取就覆盖已有文件；Bash 执行一条会失败退出的命令；钩子命令不存在时发起 Write。
- 预期：守卫拒绝报拦截；未读取就覆盖报「先读取」；命令非零退出不报拦截、返回值带非零退出码与失败状态；钩子命令不存在时报带 lite-ai-agent 前缀的装配错误，工具不执行。
- 独立观测：工具返回的拦截标记、真实返回值、抛出的错误；卷内文件。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs","method":"test_SC_13_守卫拒绝_工具失败_命令非零退出与钩子装配故障可区分"}
```

### SPEC-05 读取状态检查，区分各类失败

#### 正常流程

##### SC-08 Write 覆盖已有文件前须经同一实例读取，外部改写后须重读

- 对应规格：SPEC-05。
- 输入：未读取就覆盖、读取后覆盖、文件被外部改写后再覆盖、重读后覆盖；另新建一份文件。
- 预期：未读取的覆盖失败、文件不变；读取后覆盖成功；外部改写后的覆盖失败；重读后成功；新建文件不需要先读取。
- 独立观测：卷内文件内容；工具真实返回值里的新建 / 覆盖标记。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs","method":"test_SC_08_Write_覆盖已有文件前须经同一实例读取_外部改写后须重读"}
```

##### SC-17 读取状态与钩子配置按实例隔离

- 对应规格：SPEC-05、SPEC-06 保留的「会话隔离」分支。
- 输入：两个 Agent 实例，甲读取文件、乙未读取；另有两个使用不同钩子配置的实例。
- 预期：乙不能编辑甲读过的文件，甲可以；拒绝写入的钩子只影响使用该配置的实例。
- 独立观测：工具抛出的错误与返回的拦截标记；卷内文件内容。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs","method":"test_SC_17_读取状态与钩子配置按实例隔离"}
```

#### 异常流程

##### SC-06 Agent Write 直写条目状态文件被拦截且文件未变

- 对应规格：SPEC-04（执行前拦截时无业务副作用）、SPEC-05。
- 输入：播种状态文件，mock Agent 对它发起 Write。
- 预期：返回拦截与可读原因，原因含人工通道指引；状态文件内容未被改动。
- 独立观测：工具返回的拦截标记与原因；卷内文件内容。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs","method":"test_SC_06_Agent_Write_直写条目状态文件被拦截且文件未变"}
```

##### SC-07 Agent Edit 直写条目状态文件等价拦截

- 对应规格：SPEC-04、SPEC-05。
- 输入：mock Agent 先读取状态文件，再对它发起 Edit。
- 预期：拦截且文件未变。
- 独立观测：工具返回的拦截标记与原因；卷内文件内容。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs","method":"test_SC_07_Agent_Edit_直写条目状态文件等价拦截"}
```

##### SC-14 守卫异常退出时宿主继续执行工具

- 对应规格：SPEC-05（区分权限拒绝与其他情况）。
- 输入：钩子以退出码 7 结束（既非 0 也非 2）；Agent 新建一份文件。
- 预期：宿主不视为拦截，文件写入成功。
- 独立观测：卷内文件内容；工具返回的拦截标记。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs","method":"test_SC_14_守卫异常退出时宿主继续执行工具"}
```

## 未覆盖范围（如实列出，未写成通过）

- SPEC-02 里 Codex 终端的「标准输出与错误输出分开」：Codex 宿主按契约把两路输出合并在一个字段里，便捷返回值对 Codex 只能给出合并后的 `out`、`err` 为空字符串。没有用例断言 Codex 的错误输出单独可见，因为宿主接口本身不提供。
- SPEC-03 里 ZCode 的后台 Bash、Codex 的 PTY 与按 token 截断：宿主明确不支持，本单没有用例。
- SPEC-05 里 ZCode 的 PostToolUseFailure 钩子：没有写用例。
- 命令行边界的「被信号终止」在 ZCode 下只有便捷返回值的转接，没有单独用例。
- 导入该装配的 57 个测试文件之外，其余测试没有逐一重跑；只补跑了 1 个引用守卫的文件（`ui/batch/batch-commit-retire.test.mjs`）。全量 `npm test` 没有运行。
- 规则仓库 `atb-eslint-plugin` 的增强由它自己的测试覆盖（新增 7 例），本单不重复登记那些用例。

## 运行命令与结果

在条目工作区根目录执行：

```bash
# 本单新增用例与加载护栏
node --test scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs scripts/tests/bin/agent/host-loading-req-20261130-002.test.mjs
# 全部消费方（导入 mock-agent 的测试文件）加 1 个引用守卫的文件
node --test $(grep -rl "mock-agent" scripts/tests --include='*.test.mjs') scripts/tests/ui/batch/batch-commit-retire.test.mjs
# 全仓 lint
npm run lint
```

- **迁移前的红灯**：新增用例文件因 `litenvi-node/lite-ai-agent.mjs` 不再导出 `createHost` 而加载失败，整文件失败。
- **本单用例（本轮分析实测）**：20 例全部通过（`# pass 20  # fail 0`）。
- **lint（本轮分析实测）**：全仓 `npm run lint` 退出码 0，0 错误 0 警告。前提是本机的 `atb-eslint-plugin` 含规则增强。
- **相关测试（本轮分析实测）**：57 个消费方文件加 1 个引用守卫的文件，共 434 例，通过 399，失败 35。失败的 35 例判断为与本单无关的既有失败：
  - `refine-verification-req-20261124-002.test.mjs` 等文件里 27 例：卡在样本测试文件「lint 未通过」或「必须说明工具无法核验」，原因是那些用例自己的样本文件不符合 lint 规则。与本单无关。
  - `test-change-details-req-20261125-002.test.mjs` 6 例：`atb report` 被用例保护检查拦下（该用例修改并删除了已登记的用例）。开发阶段做过对照实验：把该用例里的认领和上报换回迁移前的直连方式，仍被拦，确认与迁移无关。
  - `worktree-records-req-20261125-005.test.mjs` 2 例（SC-40、SC-42）：界面显示「已合回并删除」而用例期望「已合回，清理待处理」。与本单无关。
- **为什么没有迁移前的基线**：迁移前这些文件全部加载失败，无法得到迁移前的通过数，所以上面 35 例只能按错误原因判断与本单无关，已列入 README「待人工确认」第 2 点。
