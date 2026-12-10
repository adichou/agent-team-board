# 测试用例 — REQ-20261126-004 ATB 测试改用 litenvi-node 的 lite-ai-agent

## 用例统计

本单改造的是测试夹具 `scripts/tests/lib/mock-agent.mjs`（mock Agent），不改业务源码。用例只经夹具的公开入口发起工具调用，守卫是真实脚本，在虚拟子进程里运行。

- 本单登记的用例：**6 例**，全部在 `scripts/tests/bin/agent/lite-ai-agent-req-20261126-004.test.mjs`，均为真实行为用例（无占位、无跳过）。第一次分析（run-20261128-232508-e0d7）登记时 6 例全部红灯；之后开发阶段已把夹具改造落在停放工作区里，**本轮再次分析时这 6 例已全部绿灯**（它们是领取时已有的引用块，本轮不要求红灯，也不再改动）。
- 修订既有用例：**2 个文件**。`codex.test.mjs` 1 例（第一次分析修订）；`hooks.test.mjs` 新增 1 例 S12（本轮修订，见下方影响表）。两处都没有删减或放宽任何断言。
- 保留不改：`hooks.test.mjs` 原有 13 例等其他消费方，行为规格不变。
- 本轮（第二次分析，run-20261128-234236-a28a）没有新登记红灯用例：本轮只处理开发阶段交回的一个问题——`hooks.test.mjs` 在改造后全量 lint 报「钩子入口不可静态追踪」。补的 S12 在当前工作区是绿灯，属于护栏用例，不登记引用块。

| 规格维度 | 用例 | 数量 |
| --- | --- | --- |
| SPEC-01 工具调用边界改由 lite-ai-agent 驱动（ZCode 缺省） | SC-01、SC-02 | 2 |
| SPEC-02 可选宿主协议 | SC-03、SC-04、SC-05、SC-06 | 4 |
| SPEC-03 夹具保留 ATB 职责 | 行为未变，无红灯用例（见未覆盖范围） | 0 |
| SPEC-04 Codex 既有用例改经宿主管线 | 修订的既有用例 1 例 | 1 |
| SPEC-04b 既有 ZCode 钩子用例补真实 CLI 入口 | 新增护栏用例 S12（绿灯，不登记） | 1 |
| SPEC-05 守卫运行异常与超时 | 未覆盖 | 0 |

### 测试入口与装配

- 文件分区：`bin/`。清单入口为 `package.json` 的 `bin.atb`（`scripts/atb.mjs`）和钩子目录 `hooks/` 里 `hooks.json`、`codex.json` 声明的守卫命令 `scripts/state-guard.mjs`。
- 入口能否被静态追踪（重要）：改造后守卫由 lite-ai-agent 在运行时读配置后启动，lint 规则 `atb/no-undeclared-entry-in-test` 追踪不到这条调用。所以凡是在 `bin/` 分区、又经夹具调起守卫的测试文件，都必须另有一条能静态追踪到的 `atb` 命令调用。本单涉及三个文件的处理：
  - `lite-ai-agent-req-20261126-004.test.mjs`：有一例不登记的护栏用例调用 `agent.run(['list','--json'])` → `i_installedAtbEnv` → 虚拟 `atb` 命令。
  - `codex.test.mjs`：用真实的 `atb new req`（经 `agent.json(['list', …])` 读取结果）准备数据。
  - `hooks.test.mjs`：新增 S12，`agent.run(['list', '--json'])` 真实执行守卫放行的命令。
  - 三者的 helper 链都是 `i_createMockAgent` → `run` → `i_installedAtbEnv`（`scripts/tests/lib/installed-atb.mjs`）。
- 调用的 helper 链：`i_createMockAgent` / `i_resetHookWorld` / `i_hookPluginRoot` / `i_seedStatusFile`（`scripts/tests/lib/mock-agent.mjs`）、`i_installedAtbEnv`（`scripts/tests/lib/installed-atb.mjs`）。
- 环境边界：`lite-fs` 内存卷（排除仓库根、litenvi 库目录与临时插件根）+ `lite-child_process` 虚拟子进程 + 显式安装的 `lite-cmd-node`；未对任何自研业务函数打桩。

### 用例影响（既有用例核查）

核查范围：`grep -rl "mock-agent.mjs" scripts/tests` 列出的全部消费方（约 30 个文件）。逐项读了 `scripts/tests/bin/agent/hooks.test.mjs` 与 `codex.test.mjs` 的输入与断言，其余消费方只使用命令行边界或夹具的导出常量/助手，调用方式不变。

| 用例编号与名称 | 实际文件/方法 | 对应规格或预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| BUG-20261117-001「Codex command hook 按配置执行守卫并拦截状态直写」 | `scripts/tests/bin/agent/codex.test.mjs` → `test_Codex_command_hook_按配置执行守卫并拦截状态直写` | SPEC-04：Codex 流程须走完整宿主管线 | 输入的驱动方式变化：由「用例正则拆命令串 + 直接 spawn 守卫」改为「codex 协议的 mock Agent `dispatchTool('Write')`」；数据由手写状态文件改为 `atb new req` 真实创建。预期不变：退出码 2、原因可读、状态文件不变 | 修改。原写法绕过了 `hooks/codex.json` 的 matcher 与变量展开，无法验证配置真的可用；改用 `atb new req` 准备数据是为保持 `bin/` 入口可静态追踪（lint 实测：仅经 lite-ai-agent 派发时 `atb/no-undeclared-entry-in-test` 报错） | `node --test scripts/tests/bin/agent/codex.test.mjs` |
| hooks.test.mjs 配置守护例与 S1–S11（含 S5b，共 13 例） | `scripts/tests/bin/agent/hooks.test.mjs` | SPEC-01、SPEC-03：行为规格不变 | 无。断言验证守卫结论与文件内容，不依赖夹具实现。ZCode 配置本身含 `exec_command`、`apply_patch` 条目，结果不变 | 保留，断言一行未改。第一次分析误记为「12 例、未受影响、无需执行」 | 本轮已执行：`node --test scripts/tests/bin/agent/hooks.test.mjs` |
| 新增 S12「Agent exec_command 运行只读 atb 命令经守卫放行且可执行」 | `scripts/tests/bin/agent/hooks.test.mjs` → `test_S12_Agent_exec_command_运行只读_atb_命令经守卫放行且可执行` | SPEC-04b：`bin/` 分区测试文件须有可静态追踪的声明入口 | 新增输入：`dispatchTool('exec_command', { command: 'node scripts/atb.mjs list --json' })` → `execCommand` 同命令 → `agent.run(['list', '--json'])`。新增预期：`allow`、`matched` 真、`runs` 1 条且 `code` 0；`{ blocked: false }`；真实执行退出码 0、清单为空 | 新增。原因：开发阶段（run-20261128-555）改造夹具后全量 lint 在该文件报 `atb/no-undeclared-entry-in-test`——守卫经 lite-ai-agent 派发后追踪不到；不改 lint、不挪分区，改为补一条本身就是业务行为的 `atb` 命令用例 | `node --test scripts/tests/bin/agent/hooks.test.mjs`；`npx eslint scripts/tests/bin/agent/hooks.test.mjs --max-warnings 0` |

### 实际运行命令与结果

```bash
# 本单涉及的三个测试文件
node --test scripts/tests/bin/agent/lite-ai-agent-req-20261126-004.test.mjs
node --test scripts/tests/bin/agent/codex.test.mjs
node --test scripts/tests/bin/agent/hooks.test.mjs
# Agent 分组与全量 lint
node --test scripts/tests/bin/agent/*.test.mjs
npx eslint . --max-warnings 0
```

两次分析时的实际结果：

| 时间 | 登记的 6 例 | codex.test.mjs | hooks.test.mjs | 全量 lint |
| --- | --- | --- | --- | --- |
| 第一次分析（夹具尚未改造） | 6 例红灯。原因是夹具没有 `protocol` 与 `dispatchTool`（AssertionError），属未实现行为导致的有效红灯 | 1 例红灯（同因） | 未执行（当时误判不受影响） | 未跑全量 |
| 第二次分析＝本轮（停放工作区里已有开发阶段的夹具改造） | 6 例绿灯 | 1 例绿灯 | 新增 S12 后 14 例绿灯；**新增前全量 lint 在该文件报 1 个错误**（钩子入口不可静态追踪），新增后消除 | `npx eslint . --max-warnings 0`：0 错误 0 警告 |

说明：登记的 6 例现在为绿，是因为夹具改造已在停放工作区里实现，不是用例被放宽；6 例的断言本轮一字未改。

## 具体用例

### SPEC-01 工具调用边界改由 lite-ai-agent 驱动（ZCode 缺省）

#### 正常流程

##### SC-01 ZCode 宿主经 lite-ai-agent 调起守卫并返回完整判定结果

- 前置数据：看板世界里有一个状态为 `in-progress` 的条目状态文件。
- 操作：`i_createMockAgent({ projectRoot })`，`dispatchTool('Write', { file_path: 状态文件, content: 置 done })`，再调用 `write` 写同一文件。
- 预期：`protocol` 为 `zcode`；判定为 `deny`、原因含「已拦截」、`matched` 为真；`runs` 恰有一条：协议 `zcode`、matcher `Edit|Write`、命令 `node`、参数 `[临时插件根/scripts/state-guard.mjs, 'file']`、`timeoutMs` 10000、`code` 2、`failed` 与 `timedOut` 为假；`deniedBy` 即这条记录；状态文件内容不变；`write` 返回 `{ blocked: true, reason }` 且原因与判定一致。
- 观测位置：`dispatchTool` 返回值、`liteFs.readFileSync(状态文件)`。

```code-ref-js
{"path":"scripts/tests/bin/agent/lite-ai-agent-req-20261126-004.test.mjs","method":"test_ZCode_宿主经_lite_ai_agent_调起守卫并返回完整判定结果"}
```

##### SC-02 ZCode 宿主未命中条目的工具直接放行

- 前置数据：复位后的空看板世界。
- 操作：`dispatchTool('Read', { file_path })`。
- 预期：`decision` 为 `allow`、`matched` 为假、`reason` 为 `null`、`runs` 为空；子进程调用账本条数不变。
- 观测位置：`dispatchTool` 返回值、`liteChildProcess.t_calls()`。

```code-ref-js
{"path":"scripts/tests/bin/agent/lite-ai-agent-req-20261126-004.test.mjs","method":"test_ZCode_宿主未命中条目的工具直接放行"}
```

### SPEC-02 可选宿主协议

#### 正常流程

##### SC-03 Codex 宿主按 command 型配置拦截状态补丁

- 前置数据：状态为 `in-progress` 的条目状态文件。
- 操作：`i_createMockAgent({ projectRoot, protocol: 'codex' })`；`dispatchTool('functions.apply_patch', { command: 补丁文本 })`，补丁头部 `*** Update File:` 指向状态文件、无 `file_path`；再用不带前缀的 `applyPatch` 调用一次。
- 预期：`protocol` 为 `codex`；判定 `deny`、原因含「已拦截」；`runs` 恰有一条：协议 `codex`、matcher `^(?:functions\.)?apply_patch$`、命令 `node`、参数 `[临时插件根/scripts/state-guard.mjs, 'file']`、`timeoutMs` 10000（由配置的 10 秒换算）、`code` 2；状态文件内容不变；`applyPatch` 返回 `{ blocked: true }`。
- 观测位置：`dispatchTool` 返回值、状态文件内容。

```code-ref-js
{"path":"scripts/tests/bin/agent/lite-ai-agent-req-20261126-004.test.mjs","method":"test_Codex_宿主按_command_型配置拦截状态补丁"}
```

##### SC-04 Codex 宿主的命令型工具按守卫结论拦截或放行

- 前置数据：状态为 `in-progress` 的条目状态文件。
- 操作：codex 协议下 `dispatchTool('functions.exec_command', { command: 'node scripts/atb.mjs status <ID> done' })`，再 `dispatchTool('functions.exec_command', { command: 'node scripts/atb.mjs show <ID>' })`。
- 预期：前者 `deny`、原因含「人工」、`runs[0].args` 为 `[守卫, 'bash']`、状态文件不变；后者 `allow`、`matched` 为真、`runs[0].code` 0、`failed` 为假、状态文件不变。
- 观测位置：`dispatchTool` 返回值、状态文件内容。

```code-ref-js
{"path":"scripts/tests/bin/agent/lite-ai-agent-req-20261126-004.test.mjs","method":"test_Codex_宿主的命令型工具按守卫结论拦截或放行"}
```

#### 异常流程

##### SC-05 Codex 宿主未命中条目的工具直接放行

- 前置数据：复位后的空看板世界。
- 操作：codex 协议下 `dispatchTool('shell_command', { command: 'ls' })`。
- 预期：`allow`、`matched` 为假、`runs` 为空；子进程调用账本条数不变。
- 观测位置：`dispatchTool` 返回值、`liteChildProcess.t_calls()`。

```code-ref-js
{"path":"scripts/tests/bin/agent/lite-ai-agent-req-20261126-004.test.mjs","method":"test_Codex_宿主未命中条目的工具直接放行"}
```

##### SC-06 未登记的宿主协议在创建时明确报错

- 前置数据：复位后的世界。
- 操作：`i_createMockAgent({ projectRoot, protocol: 'trae' })`。
- 预期：抛错，错误信息含 `未登记宿主协议「trae」`；不静默退回 zcode。
- 观测位置：`assert.throws`。

```code-ref-js
{"path":"scripts/tests/bin/agent/lite-ai-agent-req-20261126-004.test.mjs","method":"test_未登记的宿主协议在创建时明确报错"}
```

### SPEC-04b 既有 ZCode 钩子用例补真实 CLI 入口

#### 正常流程

##### 护栏用例（不登记）：S12 Agent exec_command 运行只读 atb 命令经守卫放行且可执行

- 归属文件与原单：`scripts/tests/bin/agent/hooks.test.mjs`（原单 BUG-20261117-001），方法 `test_S12_Agent_exec_command_运行只读_atb_命令经守卫放行且可执行`。
- 前置数据：`i_resetHookWorld()` 复位后的空看板世界。
- 操作：`dispatchTool('exec_command', { command: 'node scripts/atb.mjs list --json' })` → `execCommand(同一命令)` → `run(['list', '--json'])`。
- 预期：判定 `allow`、`matched` 真、`runs` 恰 1 条且 `code` 0；`execCommand` 返回 `{ blocked: false }`；`run` 退出码 0 且输出清单为空数组。
- 观测位置：`dispatchTool` 返回值、`execCommand` 返回值、`run` 的 `code` 与 `out`。
- 当前结果：绿灯（夹具改造已在工作区）。它在本单只作护栏，不写引用块；是否保留由人工核对。
- 未覆盖：守卫对这条命令「看过并放行」与「没匹配到」的区别由 `matched` 为真、`runs` 长度为 1 区分。

### SPEC-04 Codex 既有用例改经宿主管线

#### 正常流程

##### 修订用例：Codex command hook 按配置执行守卫并拦截状态直写

- 原单：BUG-20261117-001；文件 `scripts/tests/bin/agent/codex.test.mjs`，方法 `test_Codex_command_hook_按配置执行守卫并拦截状态直写`。
- 操作：断言 `hooks/codex.json` 形态（command 型、命令串原文）→ `atb new req` 创建条目 → codex 协议 `dispatchTool('Write', { file_path: 该条目状态文件, content: 置 done })`。
- 预期：新建条目状态为 `submitted`；`runs` 恰有一条且 `code` 2；原因匹配「已拦截」或「状态」；状态文件内容不变。
- 该用例归属原单，不在本单登记引用块；本轮命令：`node --test scripts/tests/bin/agent/codex.test.mjs`。

### 未覆盖范围（如实说明）

- **SPEC-03** 命令行边界与播种助手：改造前后行为不变，没有新行为，故无红灯用例。命令行边界由测试文件内一例不登记的护栏用例（`agent.run(['list','--json'])` 在 codex 协议下退出 0、输出空清单）和现有全量用例继续守护。
- **SPEC-05** 守卫异常退出（非 0/2）、钩子进程无法启动、超时：没有红灯用例。触发它们需要替换或破坏守卫脚本，违反「不替换自研业务步骤」的约束。夹具包装层的这一口径由开发阶段实现并在测试报告中说明。
- **取消与竞态**：钩子是一次性的同步子进程，没有用户可取消的环节，也无并发写同一结果的场景，未设计用例。
- **`invokeTool` / `registerAdapter`**：lite-ai-agent 的其他接口本单不使用，不设计用例。
- **`hooks/claude.json`**：按需求原文暂不接入，待确认。
