# 用例 — BUG-20261201-010 定时任务变异测试跑绿：Codex command hook 按配置执行守卫并拦截状态直写

## 用例统计

本单修复对象是**用例自身的断言强度**（恢复被迁移删掉的直接断言），不改变任何产品行为。计划修订/新增可执行用例 2 条（EXPECT-01，开发阶段实施）；保留核验既有用例 3 处（EXPECT-02，无修改）。本轮登记红灯用例 0 条——

- **无红灯用例的原因**：恢复的断言（apply_patch 场景 file 模式守卫恰好调起一次、拦截结果与文件不变）在当前实现上已实测成立（README 复现步骤第 7 步），不存在「当前缺失、修复后才具备」的产品行为，因此没有当前可红的新行为用例；控制组用例（无 apply_patch 条目时补丁应成功落盘）同样在当前实现上即为绿。refine done 按此声明走 `--no-red-tests`，条目不自动转计划，待人工核对。
- **当日实现有效性旁证**：REQ-20261130-002 的真实源码改动（state-guard 补 ZCode `patch_text` 载体解析）由既有用例 hooks.test.mjs S10 验证——基线（ad3877614）上实测红灯 `not ok 12`，无需本单新增。

用例影响（按分析规范逐列）：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| Codex command hook 按配置执行守卫并拦截状态直写 | scripts/tests/bin/agent/codex.test.mjs · `test_Codex_command_hook_按配置执行守卫并拦截状态直写` | EXPECT-01：从「仅结果断言」恢复为「守卫按配置调起一次 + 结果断言」 | 输入不变（真实 hooks/codex.json、atb new req 建条目、apply_patch 补丁）；预期新增守卫调用账本断言（file 模式恰好 +1 次）；副作用不变（状态文件保持原内容） | 修改：恢复被 REQ-20261130-002（08e38f02）删掉的直接断言，观察通道从旧 dispatchTool runs 改为 litenvi-node 调用账本（账本无退出码字段，按可观察口径断言） | `node --test scripts/tests/bin/agent/codex.test.mjs` |
| （新增）无 apply_patch 守卫条目时补丁不受拦截 | scripts/tests/bin/agent/codex.test.mjs · 新增具名用例（开发阶段命名登记） | EXPECT-01 控制组：拦截须由配置条目驱动而非宿主内置 | 输入改为 `i_createMockAgent({ hooks: <去掉 apply_patch 条目的 codex.json 副本> })`；预期 blocked 为 false 且补丁内容落盘 | 新增：证明主用例的拦截与配置挂钩，防止适配层将来内置拦截造成假绿 | 同上（同文件一并执行） |
| Codex hook 配置声明 command 型守卫入口 | scripts/tests/config/codex.test.mjs · `test_Codex_hook配置声明command型守卫入口` | EXPECT-02：配置字段断言保留在 config 分区 | 无变化 | 保留：REQ-20261130-004 已将其挪入 config 分区，核验不回迁不删除 | `node --test scripts/tests/config/codex.test.mjs` |
| S10 Agent apply_patch 触碰状态文件被拦截（patch 目标解析） | scripts/tests/bin/agent/hooks.test.mjs · `test_S10_Agent_apply_patch_触碰状态文件被拦截_patch_目标解析` | EXPECT-02：patch_text 载体验证者保持有效 | 无变化 | 保留：系 REQ-20261130-002 当日源码改动的实际验证（基线红灯已实测） | `node --test scripts/tests/bin/agent/hooks.test.mjs` |
| S11 Agent Read 文件不命中 matcher，零守卫调起直接放行 | scripts/tests/bin/agent/hooks.test.mjs · `test_S11_Agent_Read_文件不命中_matcher_零守卫调起直接放行` | EXPECT-02：调用账本观察法的既有范例，不动 | 无变化 | 保留：SC-01 的账本断言参照其写法实现 | 同 hooks.test.mjs 命令 |

## 具体用例

### EXPECT-01 codex 用例恢复「按配置执行守卫」的直接断言

对应 README 预期行为 EXPECT-01 原文：修复后 `scripts/tests/bin/agent/codex.test.mjs` 在现有结果断言之外，直接断言 apply_patch 场景中 file 模式守卫经 hooks/codex.json 的 apply_patch 条目恰好调起一次，守卫拒绝经 `blocked === true` 加可读拦截原因表达（当前接口无直接退出码字段）；并补控制组用例证明拦截由配置条目驱动。本单不改变任何产品行为。

#### 正常流程

##### SC-01 apply_patch 直写状态文件：守卫按配置调起一次且拦截（修订现有用例）

- 对应预期行为：EXPECT-01。
- 前置数据：真实 hooks/codex.json；mock Agent（codex 协议）经 `atb new req` 创建条目，状态文件为流程真实产物。
- 入口操作：mock Agent 对状态文件发起 apply_patch 补丁改写（沿用现有用例的补丁构造）。
- 明确预期：① 调用账本中 file 模式守卫调用数相对补丁前恰好 +1（另有的 bash 模式调用来自场景内 atb 命令，不计数）；② 工具结果 `blocked === true` 且拦截原因可读（含「已拦截」「状态」字样）；③ 状态文件内容保持原样。
- 独立观测：`lite-child_process` 调用账本（补丁前后增量、mode 参数）+ 独立读回状态文件内容，不依赖工具结果自证。
- 实际文件/方法：scripts/tests/bin/agent/codex.test.mjs · `test_Codex_command_hook_按配置执行守卫并拦截状态直写`（开发阶段加入①的断言，②③为现有断言保留）。
- 当前状态：实现已满足，断言待开发补入；本例当前执行为绿（已实测），不属红灯登记。

##### SC-02 无 apply_patch 守卫条目时补丁不受拦截（新增控制组）

- 对应预期行为：EXPECT-01 控制组。
- 前置数据：一份去掉 apply_patch 条目的 codex.json 副本（临时文件，不写真实配置），经 `i_createMockAgent({ hooks })` 传入；其余前置同 SC-01。
- 入口操作：同一 mock Agent 对状态文件发起同样的 apply_patch 补丁。
- 明确预期：`blocked === false`，补丁内容真正落盘（读回文件为新值），随后清理临时配置副本。
- 独立观测：工具结果 + 独立读回状态文件内容。
- 实际文件/方法：scripts/tests/bin/agent/codex.test.mjs · 新增具名用例（开发阶段实施时命名并回填）。
- 当前状态：当前实现下即为绿（守卫配置驱动拦截，去掉条目后放行），不属红灯登记。

#### 异常流程

本预期行为无独立异常分支：拦截路径即 SC-01 本身（守卫拒绝直写）；「移除配置条目后必须不再拦截」的失败形态已由控制组 SC-02 反向覆盖；守卫进程自身的加载失败属 litenvi-node 装配层职责，不在本单范围。

### EXPECT-02 既有有效断言不回退（保留核验，不新增用例）

对应 README 预期行为 EXPECT-02 原文：结果断言、config 分区配置断言、hooks.test.mjs S10 一律保留，不得再以迁移/挪分区为由删除断言。

#### 正常流程

保留核验清单（不新增、不修改，仅防止回归再删断言）：

- config 分区配置断言：scripts/tests/config/codex.test.mjs · `test_Codex_hook配置声明command型守卫入口`——command 型入口、PLUGIN_ROOT 守卫命令与 file 模式。
- patch_text 载体拦截：scripts/tests/bin/agent/hooks.test.mjs · S10（REQ-20261130-002 当日源码改动的实际验证者，基线红灯已实测）。
- 账本观察法范例：scripts/tests/bin/agent/hooks.test.mjs · S11（SC-01 断言写法的参照，不动）。

#### 异常流程

不适用（无新行为，仅保留核验）。

## 执行与验证口径（交接开发）

- 修订执行命令：`node --test scripts/tests/bin/agent/codex.test.mjs`、`node --test scripts/tests/config/codex.test.mjs`、`node --test scripts/tests/bin/agent/hooks.test.mjs`；交付前 `npm test` 全量。
- 断言真实性反证（人工/开发一次性核对）：临时移除 hooks/codex.json 的 apply_patch 条目 → SC-01 必须变红；恢复 → 回绿。
- lint：0 错误 0 警告；不改规则、配置或忽略项。
- 本轮红灯：0 条（原因见用例统计）；无 code-ref-js 登记，refine done 走 `--no-red-tests`。

## 本轮修订（2026-12-03 复核）

| 用例 | 文件 / 方法 | 缺陷 | 修订 |
| --- | --- | --- | --- |
| SC-02 无 apply_patch 守卫条目时补丁不受拦截（控制组） | scripts/tests/bin/agent/codex.test.mjs · `test_无apply_patch守卫条目时补丁不受拦截` | 前提错误：codex 宿主 apply_patch 内部经 Edit/Write 载体施加补丁，只摘 apply_patch 条目时仍被 Edit/Write file 模式守卫拦截，控制组恒红 | 摘掉全部 file 模式条目（apply_patch + Edit/Write）再验证放行落盘；断言按 trim 读回（补丁落盘带尾随换行） |

修订后实测：codex 2 pass / 0 fail；config 1 pass / 0 fail；hooks 14 pass / 0 fail（2026-12-03，条目工作区）。本轮仍无红灯用例：SC-01/SC-02 断言在当前实现上均成立（控制组修正后为绿），维持 --no-red-tests。
