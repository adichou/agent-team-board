# 用例 — BUG-20261222-001 合回后全量测试守卫宿主拦截测试群失败：mock-agent apply_patch 报找不到补丁上下文（约 26 条）

## 用例统计

- 总数：2 例，全部为本单新行为的红灯用例（修复实现开始前真实断言红灯；引用解析、lint 与红灯由 `refine done` 核验，红灯点见下方「当前结果」）。
- 按预期行为分布（EXPECT 编号见条目 README「期望行为」）：
  - EXPECT-01（夹具副本覆盖守卫完整导入闭包且副本可真实加载）：SC-01，共 1 例；SC-01 的直写拦截半场同时守护 EXPECT-02（跨组关联，统计只计 SC-01 一次，主分组 EXPECT-01）。
  - EXPECT-02（直写与补丁在工具层之前被拦截）：SC-02（apply_patch 入口）＋ SC-01 关联（Write 入口），共 1 例独立登记 + 1 例关联。
- 测试文件与方法（分区依据：bin 分区，scripts/tests/bin/agent/——两例均经 mock Agent 宿主实例（`i_createMockAgent` → litenvi-node `initAdapter`）发起真实工具调用（Write / apply_patch），由 hooksDir（hooks/hooks.json、hooks/codex.json）声明并调起 `scripts/state-guard.mjs` 守卫副本；helper 链 `i_resetHookWorld` / `i_seedStatusFile` / `i_hookPluginRoot`（mock-agent.mjs 测试夹具）+ 本文件私有 `f_moduleCopies`）：
  - `scripts/tests/bin/agent/guard-fixture-load-bug-20261222-001.test.mjs`
    - SC-01 → `testFixtureCopiesLoadAndWorldVerdictBlocksWrite`
    - SC-02 → `testStatusPatchBlockedWithoutPatchParseError`
- 与既有防线用例（BUG-20261204-005 家族）的分工：那两文件做拷贝清单与静态导入解析的对账（文件存在性），本单补「副本模块真实 ESM 加载可执行」——静态解析到文件不等于模块真能加载，本次事故正是传递导入缺失（code-scan.mjs）只有真实加载才暴露；两类短路表象（`File has not been read yet` / `apply_patch：找不到补丁上下文`）由本单用例显式断言不再出现。
- 当前结果（分析阶段，工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-001`，2026-12-22）：2 例现红（均为真实断言失败 ERR_ASSERTION，无装配问题、无等待超时），修复实现后应转绿：
  - SC-01 红灯点：预期 2「夹具副本库模块应能在夹具世界真实加载」实得两条加载错误——`scripts/lib/commit-store.mjs：Cannot find module '…/plugin/scripts/lib/code-scan.mjs' imported from …/stack-support/swift/lintest-info.mjs` 与 `scripts/lib/stack-support/swift/lintest-info.mjs：…`（后两条直写断言预期 3～5 因副本加载断言先失败未达，修复后随全例转绿）。
  - SC-02 红灯点：预期 1「补丁改写应被守卫拦截，而不是进入补丁真实应用」实得 `Error: apply_patch：找不到补丁上下文`（栈顶 litenvi-node `i-ai-agent-patch.mjs f_find`）——与全量失败日志的直接错误同形态。
- 执行与 lint 命令：
  - `node --test scripts/tests/bin/agent/guard-fixture-load-bug-20261222-001.test.mjs`（当前 2 例全红）
  - `npm run lint`（2026-12-22 全量实跑 0 错误 0 警告，含本单新文件；未改任何规则、配置或忽略项）
- 用例影响（按被改入口反查，明细见 design.md「用例影响与既有用例反查」）：
  - 受影响须转绿、均不修改（回归面）：26 条既有拦截类用例——codex.test.mjs（1）、hooks.test.mjs（9）、lite-ai-agent-req-20261126-004.test.mjs（2）、mock-agent-init-adapter-req-20261130-002.test.mjs（6）、merged-state-guard-req-20261215-003.test.mjs（2）、guard-fixture-closure-bug-20261204-005.test.mjs 与 guard-fixture-closure-branches-bug-20261204-005.test.mjs（6）。这些用例分别归属 BUG-20261204-005、REQ-20261126-004、REQ-20261130-002、REQ-20261215-003 等条目，登记在各条目名下，不随本单登记。
  - 核查后不受影响：夹具未建退回仓库根的世界与控制组用例（守卫走仓库源码闭包完整）；本单改动只新增测试文件，不触碰任何既有文件与生产源码。

## 具体用例

### EXPECT-01 守卫夹具副本覆盖守卫完整导入闭包且副本可真实加载

对应 README 预期行为：`MODULE_COPIES` 补齐守卫传递相对依赖（当前缺口 `scripts/lib/code-scan.mjs`），夹具临时插件根内每个副本库模块经真实 ESM 加载成功不抛错；BUG-20261204-005 家族闭包防线用例随之转绿。

#### 正常流程

##### SC-01 副本库模块真实加载且装配的世界按守卫裁决拦截直写

- 前置数据：重建的夹具世界（真实盘临时插件根按 `MODULE_COPIES` 拷贝守卫模块与依赖、`node_modules` 符号链指向依赖根）；按真实形态播种的多行 JSON 状态文件（两空格缩进 + 结尾换行，与 atb 落盘口径一致）。
- 真实入口操作：对清单内每个副本库模块（排除按 CLI 运行的守卫入口脚本）执行真实模块加载（`import()` 夹具插件根下的副本 URL）；随后经 mock Agent 的 Write 工具对状态文件直写新状态（宿主 Write 工具调用，钩子放行才施加效果）。
- 明确预期：加载不抛错（缺传递副本时点名哪个模块的哪条依赖断了）；直写不冒工具层异常而被拦截（blocked=true、原因含「已拦截」）；状态文件保持播种内容不变。
- 独立观测：模块加载器的真实抛错清单；宿主工具便捷返回值的 blocked / reason；`liteFs.readFileSync` 独立读回状态文件原文。
- 环境边界：V2 模式（litenvi-node 内存世界经 mock-agent 夹具装配）；副本加载用真实 Node 模块加载器（夹具临时目录在真实盘 exclude 内）；不 mock 任何自研业务步骤，守卫按 hooks 配置真实调起。
- 实际文件/方法：`scripts/tests/bin/agent/guard-fixture-load-bug-20261222-001.test.mjs` · `testFixtureCopiesLoadAndWorldVerdictBlocksWrite`

```code-ref-js
{
  "path": "scripts/tests/bin/agent/guard-fixture-load-bug-20261222-001.test.mjs",
  "method": "testFixtureCopiesLoadAndWorldVerdictBlocksWrite"
}
```

### EXPECT-02 直写与补丁改写在工具层之前被拦截

对应 README 预期行为：夹具世界里 Agent 对 `runtime/status/**.json` 的直写与补丁改写都被守卫拦截，不再出现 `File has not been read yet`（Write 落到工具层）与 `apply_patch：找不到补丁上下文`（补丁被真实应用）两类短路表象；状态文件内容保持不变。（Write 入口由 SC-01 的预期 3～5 关联守护；本组登记 apply_patch 入口。）

#### 异常流程

##### SC-02 apply_patch 改写状态文件被拦截且不冒补丁解析错误

- 前置数据：重建的夹具世界；按真实形态播种的多行 JSON 状态文件。
- 真实入口操作：经 Codex 协议 mock Agent 的 applyPatch 发起整文件替换补丁（与既有拦截类用例同一补丁形态——拦截成功时补丁永远不会被真正应用）。
- 明确预期：调用不抛补丁解析异常（守卫失效时补丁被真实应用、严格上下文匹配在多行 JSON 上报「apply_patch：找不到补丁上下文」）；改写被拦截（blocked=true、原因含「已拦截」）；状态文件保持播种内容不变。
- 独立观测：try/catch 捕获的工具层异常原文；宿主工具便捷返回值的 blocked / reason；`liteFs.readFileSync` 独立读回状态文件原文。
- 环境边界：V2 模式；Codex 宿主经 hooks/codex.json 按 apply_patch 条目（Write/Edit 别名）调起 file 模式守卫副本；补丁只应到达守卫裁决，不要求（也不应）真实可应用。
- 实际文件/方法：`scripts/tests/bin/agent/guard-fixture-load-bug-20261222-001.test.mjs` · `testStatusPatchBlockedWithoutPatchParseError`

```code-ref-js
{
  "path": "scripts/tests/bin/agent/guard-fixture-load-bug-20261222-001.test.mjs",
  "method": "testStatusPatchBlockedWithoutPatchParseError"
}
```

## 场景登记

- SCEN-01 夹具副本链因新传递依赖（lintest-info → code-scan）缺失，守卫副本在夹具世界加载失败。（对应：EXPECT-01 SC-01）
- SCEN-02 拦截短路后的 Write 直写：钩子放行、工具层「先读后写」前置检查抛错。（对应：EXPECT-01 SC-01，SC-01 的直写拦截半场即该表象的回归断言，主分组 EXPECT-01）
- SCEN-03 拦截短路后的 apply_patch：钩子放行、补丁被真实应用并报「找不到补丁上下文」。（对应：EXPECT-02 SC-02）

## 未覆盖范围

- 宿主对钩子进程失败的 fail-open 语义本身不在本单验证与修改范围（litenvi-node 跨项目行为，是否收紧由人工决定后到 litenvi-node 另行登记，见 design.md「风险与边界」）。
- 全量日志尾部与本单根因不同的 13 条失败（root-doc-delete-reverify-bug-20261221-006 SC-01～04 等）不属本单，未登记用例。
- 26 条既有拦截类用例的逐条断言内容（分别归属各自条目登记）不在本单重复登记，仅作为回归面在验收标准中点名。
