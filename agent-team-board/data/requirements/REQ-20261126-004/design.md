# 设计 — REQ-20261126-004 ATB 测试改用 litenvi-node 的 lite-ai-agent

> 由 Agent 在 /dev 开发前补充，人可随时批注。本文件在 AI 分析阶段给出方案草案，具体实现由开发阶段落实。

## 背景

ATB 的测试夹具 `scripts/tests/lib/mock-agent.mjs`（mock Agent）里的「工具调用边界」自己实现了宿主钩子调度：读 `hooks/hooks.json`、用正则匹配工具名、把 `${ZCODE_PLUGIN_ROOT}` 换成临时插件根、`spawn` 守卫、按退出码 2 判定拦截。这部分和 ATB 业务无关，而且只支持 ZCode 的配置写法。规格见 [README](./README.md)。

## 方案

### 结论

把「读配置 → 匹配 → 派发 → 汇总」整段交给 `litenvi-node/lite-ai-agent.mjs`，夹具只做两件事：把 ATB 特有的环境交给它，再把它的结果包装成既有工具方法的返回值。

### 依赖

- 复用已声明的 `litenvi-node`（`package.json` 的 `dependencies.litenvi-node`，当前为开发态 `file:../litenvi-node`），不新增依赖、不改版本号、不改锁文件。
- lite-ai-agent 的公开接口（以当前本地版本 `scripts/lite-ai-agent.mjs` 头注释为准）：
  - `createHost({ protocol, config, pluginRoot, cwd, env })` → `{ protocol, runHooks, dispatchToolCall, invokeTool }`
  - `dispatchToolCall(toolName, toolInput, options)`：一次性分发的快捷方式。
  - `registerAdapter` / `getAdapter`：登记其他宿主协议（本单不用）。
- 它内部只经 `lite-fs`（读配置）和 `lite-child_process`（启动钩子）两道门面访问环境，所以夹具现有的装配（`liteFs.t_mock` + `liteChildProcess.t_mock` + `t_installNodeCommands()`）原样可用，不需要新的环境能力。

### 夹具改动点（开发阶段实施）

1. **删掉自研调度**：`f_hooksEntries`、`f_matcherMatches`、`f_dispatchPreToolUse` 三处不再保留。
2. **选择配置**：`i_createMockAgent` 增加可选 `protocol`（缺省 `zcode`）；`zcode` 用 `hooks/hooks.json`，`codex` 用 `hooks/codex.json`。协议名直接交给 `createHost`，未登记协议由 lite-ai-agent 报错（满足 SPEC-02 的异常分支，夹具不再自己校验）。
3. **创建宿主**：在首次工具调用时懒装配（保持「纯命令行边界的消费方零额外副作用」），调用
   `createHost({ protocol, config: <真实配置文件路径>, pluginRoot: i_hookPluginRoot(), cwd: projectRoot })`。
   - `pluginRoot` 同时提供 `ZCODE_PLUGIN_ROOT` 与 `PLUGIN_ROOT` 两个变量，两种配置的占位符都能展开到同一个临时插件根。
   - `cwd` 用 mock 项目根：守卫的工作目录和载荷里的 `cwd` 同值，与改造前一致。
   - 配置文件路径取真实仓库的 `hooks/` 目录（已在文件卷的 exclude 清单里，读真盘）。
4. **公开 `dispatchTool`**：返回 lite-ai-agent 的判定对象，供用例断言运行记录（SPEC-01 / SPEC-02）。
5. **工具方法包装**：`write` / `edit` / `bash` / `execCommand` / `applyPatch` / `read` 改为调用 `dispatchTool`，返回值保持原形。`dispatchTool` 返回 `failed: true` 的运行（守卫异常退出或超时）时，夹具按 SPEC-05 报错——延续改造前 `assert.equal(closed.code, 0, …)` 的口径，不吞成放行。
6. **命令行边界不动**：`run` / `call` / `json`、`i_installedAtbEnv`、世界播种与复位全部保留（SPEC-03）。

### 用例改动

- 新增 `scripts/tests/bin/agent/lite-ai-agent-req-20261126-004.test.mjs`（7 例，分析阶段已跑红）。
- 修订 `scripts/tests/bin/agent/codex.test.mjs`：改为经 mock Agent 驱动，并用 `atb new req` 准备数据（见 test-cases.md 的用例影响表）。
- 修订 `scripts/tests/bin/agent/hooks.test.mjs`（SPEC-04b，第二次分析补充）：原有 13 例的断言不动，新增 1 例 S12——Agent 用 `exec_command` 运行只读的 `atb list --json`，守卫放行（退出码 0）后经夹具的命令行边界真实执行成功。原因是守卫改由 lite-ai-agent 派发后，lint 规则 `atb/no-undeclared-entry-in-test` 无法再静态追踪到钩子命令，而该文件位于要求「必须调用声明入口」的 `bin/` 分区；S12 让文件带上真实的 `atb` 命令入口，且这条入口本身就是被验证的行为，不是为了过检查硬加的命令。
- 其他消费方不改：它们只用命令行边界或夹具导出的常量/助手，断言不依赖夹具实现。

## 为什么这样选

- **直接用 lite-ai-agent 而不是在夹具里再包一层通用调度**：宿主协议的差异（process 型 / command 型、matcher 语义、超时单位）都由它的适配器处理，ATB 不再需要知道 Codex 命令串怎么拆。
- **保留临时插件根**：守卫用 `realpath` 推导插件根，虚拟 `node` 也只能加载真实磁盘上的脚本，所以「把守卫脚本复制到临时目录」这个 ATB 特有的装配还得留着；lite-ai-agent 不负责这部分。
- **懒装配不变**：很多消费方只用命令行边界，不应因为引入 lite-ai-agent 就多建临时目录。

## 风险与边界

- **依赖尚未发布**：`lite-ai-agent.mjs` 目前只在 litenvi-node 的本地工作区里（未提交、未发布，版本仍是 0.1.0）。开发态 `file:` 链接下可以正常用；切到发布态前必须等 litenvi-node 发布含该模块的版本（README「待确认」）。
- **静态入口检查**：`atb/no-undeclared-entry-in-test` 要求 `bin/` 分区的测试文件能静态追踪到 `atb` 命令或钩子命令。改为经 lite-ai-agent 派发后，守卫的启动追踪不到，所以 `codex.test.mjs` 改用真实的 `atb new req` 准备数据，既满足入口要求，也让数据来自真实流程。
  第一次分析只处理了 `codex.test.mjs`，漏了同样经夹具调起守卫的 `hooks.test.mjs`（开发阶段全量 lint 才暴露）。本轮已补上，并用 `npx eslint . --max-warnings 0` 全量实测确认没有第三个文件受影响。
- **未覆盖范围**：守卫异常退出、钩子无法启动、超时三条没有红灯用例（SPEC-05），开发阶段如需验证，应在不替换守卫脚本的前提下补充，或如实记为未覆盖。
- 不改业务源码（`scripts/state-guard.mjs`、`hooks/*.json` 都不动）；不改 lint 规则与配置。
