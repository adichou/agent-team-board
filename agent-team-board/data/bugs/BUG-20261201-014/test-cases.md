# 测试用例 — BUG-20261201-014（变异测试跑绿误报认定）

## 用例统计

- **总用例数：3**（均为沿用既有用例，本轮新增 0、修改 0、删除 0；本轮登记红灯用例 0）。
- **红灯用例情况：本轮无新增红灯。** 原因：分析结论是本条为变异测试文件粒度误报——被点名用例验证的行为（`file_path` 载体拦截）在基线与当日实现之间无差异，三轮全绿是正确结果；当日实现真正新增的行为（state-guard.mjs 解析 ZCode 宿主 `patch_text` 载体）已由既有用例 SC-10 覆盖且在基线红灯（框架运行 cr-mx4qk02t-deex 实际观测：mock-agent-init-adapter-req-20261130-002.test.mjs 状态 failed =「没问题」）。为被点名文件补重复用例不能消除文件粒度误报（纯迁移窗口仍会整文件误判），框架改进应另立条目，故本轮不新增可执行用例。
- **用例影响说明**：核查范围为被点名文件的 6 条既有用例（逐条核对其触达的载体与窗口内实现差异）、同窗口覆盖文件 mock-agent-init-adapter-req-20261130-002.test.mjs、夹具 scripts/tests/lib/mock-agent.mjs（zcode `applyPatch` 发 `{ patch_text }`，见该文件 261-264 行）及协议校验上移情况（node_modules/litenvi-node/scripts/lite-ai-agent.mjs:250 与上游用例 scripts/tests/export/lite-ai-agent.test.mjs:99）。结论：全部用例**保留原状**——行为规格未变，不存在需要修改断言或新增用例的本单行为。
- **各预期行为与用例对应**：EXPECT-01 → SC-01；EXPECT-02 → SC-02、SC-03；EXPECT-03 → 无可执行用例（人工处置核验方式，见该组说明）。
- **执行记录（如实）**：SC-01 由本轮分析于 2026-12-02 在条目工作区实测（6 pass / 0 fail）；SC-02 引用既有用例当前状态；SC-03 的红灯引用框架既有运行记录（runtime/cron/runs.json，cr-mx4qk02t-deex），本轮未重复搭建基线环境复跑。

## 具体用例

### EXPECT-01 被点名用例保持现状且继续有效（正常流程）

#### 正常流程

##### SC-01 被点名文件 6 条用例在当前实现下全绿

- 对应预期行为：EXPECT-01。
- 前置数据：无需播种（夹具各用例自建 mock 世界）。
- 入口与操作：在 dev 或条目工作区执行 `node --test scripts/tests/bin/agent/lite-ai-agent-req-20261126-004.test.mjs`。
- 预期：6 条用例全部通过，其中「ZCode 宿主经 lite-ai-agent 调起守卫并拦截状态直写」断言：Write 直写 runtime/status 状态文件被拦截（`blocked: true`、原因含「已拦截」）、守卫经 node 以 `[插件根]/scripts/state-guard.mjs file` 调起一次、超时 10000ms、状态文件内容保持 `{"status":"in-progress"}` 不变。
- 实际文件/方法：scripts/tests/bin/agent/lite-ai-agent-req-20261126-004.test.mjs · `test_ZCode_宿主经_lite_ai_agent_调起守卫并拦截状态直写`（及同文件其余 5 例）。
- 本轮实测：2026-12-02 运行结果 6 pass / 0 fail。

#### 异常流程

无。本预期只约束「用例保持有效、语义不回归」，不引入新的异常分支；拦截类异常分支已由该文件既有用例（Codex 补丁拦截、命令拦截）覆盖。

### EXPECT-02 当日实现（patch_text 载体解析）的覆盖不被削弱

#### 正常流程

##### SC-02 ZCode 宿主 patch_text 补丁改写状态文件被拦截（当前实现）

- 对应预期行为：EXPECT-02。
- 前置数据：播种 runtime/status 状态文件（用例内 `i_seedStatusFile` 自建）。
- 入口与操作：zcode 协议 mock Agent 调用 `agent.applyPatch(<Update File 指向状态文件的补丁>)`——夹具经 litenvi-node 发 `{ patch_text }` 载体，守卫 file 模式解析 `toolInput.patch_text` 命中状态文件。
- 预期：`blocked: true`、拦截原因指向状态文件、状态文件内容不变；同用例对照：项目内普通文件新增补丁放行并真实落盘。
- 实际文件/方法：scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs · `test_SC_10_ZCode_补丁放行时真实落盘_改写状态文件时被拦截`（SC-10）。
- 当前状态：随该文件常规测试通过（属 dev 分支全量测试范围）。

#### 异常流程

##### SC-03 基线（无 patch_text 解析）上 SC-10 必须断言失败——「用例验证到实现」的判定

- 对应预期行为：EXPECT-02 的变异核验语义。
- 前置数据：基线 ad387761 工作区（守卫不含 `f_patchTargetPaths(toolInput.patch_text)`）+ 检出窗口内测试变更与夹具（手工复现步骤见 README「方式二」）。
- 入口与操作：在基线工作区运行 `node --test scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs`。
- 预期：SC-10 断言失败（基线守卫不解析 patch_text，状态补丁被放行，「补丁触碰状态文件应被拦截」断言不成立）——此红灯即「该行为被用例验证」的可观察证据；变异核验口径下该文件记「断言失败 = 没问题」。
- 实际文件/方法：同 SC-10；红灯观测来源：框架运行 cr-mx4qk02t-deex 变异记录（2026-12-01 实际执行，状态 failed、1 轮判定）。

### EXPECT-03 误报处置留痕，框架粒度问题另立条目

无可执行用例（人工处置与另立条目动作，非代码行为）。核验方式：

- 本条处置：人工复核 README「分析补充」与 design.md 根因分析后，在看板按误报收口（确认完成或删除），处置说明引用本分析结论。
- 框架改进条目立项后，其验收方式见 design.md「方案」第 2 条（纯迁移窗口预演运行不批量误报 + 真覆盖缺口对照场景仍能提出 Bug）。
