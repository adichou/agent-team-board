# REQ-20261126-004 ATB 测试改用 litenvi-node 的 lite-ai-agent

- 状态：submitted（待人工接受）
- 创建：2026-11-26T12:28:58.143Z

## 背景

ATB（agent-team-board，本看板工具）发布两类给 AI Agent 宿主用的「工具调用前钩子」配置：ZCode 用 `hooks/hooks.json`，Codex 用 `hooks/codex.json`。两种宿主声明钩子的写法不同——ZCode 把命令和参数分开写，Codex 写成一整条命令串。钩子启动的都是真实脚本 `scripts/state-guard.mjs`（下称「守卫」），它决定一次工具调用是放行还是拦截。

为了验证这些钩子真的能拦住越权操作，ATB 的测试共用一个夹具 `scripts/tests/lib/mock-agent.mjs`（下称「mock Agent」）。它同时做三件事：

1. **命令行边界**：模拟 Agent 在终端执行完整的 `atb` 命令（在内存环境里跑真实的 `scripts/atb.mjs`）。
2. **数据装配**：准备临时的「插件根」（把守卫用到的几个脚本复制到临时目录）和看板世界（状态文件、认领锁、分支等），并在每个用例后复位。
3. **工具调用边界**：模拟宿主读 `hooks/hooks.json`、按工具名匹配条目、启动守卫、汇总结果。

第 3 件事是「模拟 AI Agent 宿主」的通用能力，和 ATB 本身业务无关，却手写在了 ATB 的夹具里。而且夹具只认 ZCode 那一种写法，Codex 的用例（`scripts/tests/bin/agent/codex.test.mjs`）只能自己解析命令串、再手工启动守卫，没有走完整的「读配置 → 匹配 → 派发」流程。

## 痛点

- **重复造轮子**：宿主的钩子调度逻辑（匹配、占位符展开、退出码判定、超时）由 ATB 自己维护，其他项目要用同样的测试方式也得再写一遍。
- **Codex 流程没有被真实覆盖**：Codex 用例绕过了宿主调度，`hooks/codex.json` 里的 matcher 是否真的能命中工具名，用例并没有验证。
- **两种宿主入口不一致**：新增一个宿主（如 Claude Code）时，ATB 夹具要再改一轮。

希望的结果：宿主调度统一交给 `litenvi-node` 提供的 `litenvi-node/lite-ai-agent.mjs`（下称 lite-ai-agent）；ATB 只保留和自己有关的夹具职责（命令行边界、数据装配、复位）；现有用例的断言口径不变，仍然经虚拟子进程运行真实的 CLI 和守卫脚本。

## 规格

以下规格编号供用例和设计文档回指。

### 正常流程

**SPEC-01 工具调用边界改由 lite-ai-agent 驱动（ZCode，缺省）**

- 对应痛点：重复造轮子。
- 前置条件：内存文件卷与虚拟子进程已由夹具复位（`i_resetHookWorld`），守卫所需的临时插件根已在真实磁盘上准备好。
- 操作：用例调用 `i_createMockAgent({ projectRoot })`（不指定协议），再调用 mock Agent 的工具方法（`write` / `edit` / `bash` / `execCommand` / `applyPatch` / `read`），或调用新增的 `dispatchTool(toolName, toolInput)`。
- 结果：夹具把真实的 `hooks/hooks.json` 交给 lite-ai-agent，由它匹配条目、展开 `${ZCODE_PLUGIN_ROOT}`、经虚拟 `node` 子进程运行真实守卫，并返回判定。
  - `dispatchTool` 返回 lite-ai-agent 的原始判定对象：`decision`（`allow` / `deny`）、`reason`（拦截原因，放行时为 `null`）、`matched`（是否有条目命中）、`runs`（每次守卫运行的记录：`protocol`、`matcher`、`command`、`args`、`timeoutMs`、`code`、`signal`、`stdout`、`stderr`、`timedOut`、`failed`）、`deniedBy`。
  - 命中条目时 `runs` 里有一条记录：命令 `node`，参数为「临时插件根下的 `scripts/state-guard.mjs`」和模式（`file` / `bash`），`timeoutMs` 为配置里的 10000；拦截时 `code` 为 2、`failed` 为 `false`、`deniedBy` 指向这条记录。
  - 没有条目命中时（如 `Read`）：`decision` 为 `allow`、`matched` 为 `false`、`runs` 为空，子进程调用账本不变。
- 既有工具方法的返回值不变：拦截返回 `{ blocked: true, reason }`，放行返回 `{ blocked: false }`（`edit` 另带 `replaced`，`read` 另带 `content`）；拦截时目标文件内容不变。
- 副作用：与改造前一致——只在内存世界里施加工具效果，不产生真实磁盘写入（临时插件根除外）。

**SPEC-02 可选宿主协议**

- 对应痛点：两种宿主入口不一致、Codex 流程没有真实覆盖。
- 操作：`i_createMockAgent({ projectRoot, protocol: 'codex' })`。
- 结果：
  - mock Agent 的 `protocol` 屔回所用的协议名；不传时为 `zcode`。
  - 夹具按协议选择真实配置文件：`zcode` → `hooks/hooks.json`，`codex` → `hooks/codex.json`，其余流程同 SPEC-01。
  - Codex 下由 lite-ai-agent 把命令串 `node "$PLUGIN_ROOT/scripts/state-guard.mjs" file` 拆成命令与参数，`$PLUGIN_ROOT` 展开为临时插件根，`timeout: 10`（秒）换算为 `timeoutMs: 10000`。
  - Codex 配置的 matcher 带可选前缀，`functions.apply_patch`、`functions.exec_command` 与不带前缀的 `apply_patch`、`exec_command` 同样命中。
  - 工具方法（如 `applyPatch`）在 Codex 协议下走 `hooks/codex.json`。
- 未登记的协议（如 `trae`）：创建 mock Agent 时即报错，错误信息点名该协议（`未登记宿主协议「trae」`），不静默退回 zcode。

**SPEC-03 夹具保留 ATB 自己的职责**

- 对应痛点：改造后 ATB 侧的边界要说清楚。
- 夹具继续负责，且行为不变：
  - 命令行边界 `run` / `call` / `json`：在内存环境里执行完整 `atb.mjs`，自动追加 `--dir <projectRoot>`，并带上测试专用的安装环境；与协议无关，`protocol: 'codex'` 时照常可用。
  - 临时插件根、看板世界骨架、播种助手（`i_seedLock` / `i_seedGitBranch` / `i_seedRootDoc` / `i_seedStatusFile`）与 `i_resetHookWorld`、`i_MOCK_PROJECT_ROOT`、`i_hookPluginRoot` 的导出名和语义不变，现有消费方无需改动调用方式。

**SPEC-04 Codex 既有用例改经宿主管线**

- 对应文件：`scripts/tests/bin/agent/codex.test.mjs`（原单 BUG-20261117-001）。
- 修订内容：用例不再自己用正则拆命令串、不再直接 `spawn` 守卫，改为经 `protocol: 'codex'` 的 mock Agent 调用 `dispatchTool('Write', …)`；条目数据改由真实的 `atb new req` 创建（不再手写状态文件），这样该文件仍然从 `atb` 命令入口驱动。
- 不变的部分：对 `hooks/codex.json` 形态的断言（command 型、命令串原文）、守卫退出码为 2、拦截原因可读、状态文件内容不变。

**SPEC-04b 既有 ZCode 钩子用例补一个真实 CLI 入口（`hooks.test.mjs`）**

- 对应痛点：两种宿主入口不一致（改造的连带影响）。
- 起因：改造前，`scripts/tests/bin/agent/hooks.test.mjs` 的守卫由夹具里可直接看到的 `spawn('node', [...state-guard.mjs, 'file'])` 启动，项目的 lint 规则 `atb/no-undeclared-entry-in-test` 能顺着这条调用确认「`bin/` 分区的测试确实走了声明的钩子命令」。改造后守卫由 lite-ai-agent 在运行时读配置再启动，静态检查看不到这条线，全量 lint 在该文件报错（开发阶段实测，run-20261128-555）。
- 约束：不改 lint 规则、配置或忽略项；不把文件挪到别的分区；不为过检查而加与断言无关的命令。
- 修订：`hooks.test.mjs` 保留原有 13 例不变，新增 1 例「S12 Agent exec_command 运行只读 atb 命令经守卫放行且可执行」：
  - 输入：空看板世界；`dispatchTool('exec_command', { command: 'node scripts/atb.mjs list --json' })`，再 `execCommand` 同一命令，最后经夹具的命令行边界 `run(['list', '--json'])` 真实执行。
  - 预期：判定 `allow`、`matched` 为真、`runs` 恰有一条且 `code` 为 0（是「守卫看过后放行」，不是没匹配到）；`execCommand` 返回 `{ blocked: false }`；真实执行退出码 0，输出清单为空。
  - 这条用例既验证「守卫放行的命令确实能跑通」，也让文件具备可静态追踪的 `atb` 命令入口（`package.json` 的 `bin.atb`）。
- 该用例属于原单 BUG-20261117-001 的文件，在本单只作护栏、不登记引用块。
- 待确认建议（不计入本单验收）：若希望钩子用例文件不必附带 CLI 入口，需要 `atb-eslint-plugin` 的 `no-undeclared-entry-in-test` 识别「经 lite-ai-agent 按某份钩子配置派发」这一形态。那属于另一个仓库的规则能力，是否提出：**待确认**。

### 异常流程

**SPEC-05 守卫运行异常与超时**

- 守卫以 0 或 2 以外的退出码结束、被信号终止或超时（`runs[].failed` 为 `true`，超时另记 `timedOut: true`）：lite-ai-agent 把它当作「非阻断错误」不拦截。夹具沿用改造前的口径——这属于测试环境或守卫自身的问题，夹具向用例报错，不当作放行。错误信息带上退出码、信号和 stderr。
- 钩子进程无法启动（虚拟 `node` 命令集未安装、工作目录不在世界里等）：属于装配问题，直接抛错，不吞成放行。
- 说明：这两条在分析阶段没有可执行红灯用例（见 test-cases.md「未覆盖范围」），因为不替换守卫脚本就无法稳定触发。

**SPEC-06 清理与复位**

- 每个用例结束后须由用例自己 `t_unmock` 子进程与文件门面（既有用例已如此写法）；夹具在测试进程退出前删除临时插件根，这一行为不变。
- 未命中条目的工具调用不产生子进程调用、不留下任何守卫运行记录。

### 待确认（不计入本单验收范围）

- **发布态依赖**：当前 `litenvi-node` 以开发态 `file:../litenvi-node` 链接，版本号仍是 0.1.0；`scripts/lite-ai-agent.mjs` 目前只存在于 litenvi-node 的本地工作区（未提交）。ATB 切到发布态前，需要 litenvi-node 先提交并发布含 lite-ai-agent 的版本，再按 `package.json` 登记的切换步骤更新版本号。何时发布、发布为哪个版本：**待确认**。
- **Claude Code 等其他宿主**：仓库里已有 `hooks/claude.json`（command 型、`${CLAUDE_PLUGIN_ROOT}` 变量）。按需求原文「有具体用例后再扩展」，本单不接入；是否顺带纳入：**待确认**。
- **lite-ai-agent 自身的能力缺口**：本次需要的「读配置、按协议匹配、派发虚拟子进程、返回运行记录」在当前本地版本都已提供，未发现缺口，无需向上游提需求。

### 界面展示

不涉及界面改动。本单只改测试夹具 `scripts/tests/lib/mock-agent.mjs` 和相关测试文件，看板页面、样式与文案都不变，因此不提供 ui-demo.html。

### 验收条件

- [ ] SPEC-01：ZCode 缺省协议下，`dispatchTool` 返回的判定与运行记录符合上文，未命中时不调起守卫；工具方法返回值与改造前一致。
- [ ] SPEC-02：`protocol: 'codex'` 时按 `hooks/codex.json` 派发，带 `functions.` 前缀的工具名同样命中，超时按秒换算为毫秒；未登记协议在创建时报错。
- [ ] SPEC-03：`protocol: 'codex'` 下命令行边界照常执行 `atb` 命令。
- [ ] SPEC-04：`codex.test.mjs` 改经 mock Agent 驱动后，原有断言全部保留并通过。
- [ ] SPEC-04b：`hooks.test.mjs` 新增 S12 后，`npx eslint . --max-warnings 0` 全量 0 错误 0 警告，该文件 14 例全部通过。
- [ ] `scripts/tests/lib/mock-agent.mjs` 不再自己实现 matcher 匹配与钩子派发，改为调用 `litenvi-node/lite-ai-agent.mjs`；现有消费方（`grep -rl "mock-agent.mjs" scripts/tests` 列出的文件）无需改动调用方式，全量测试通过。
