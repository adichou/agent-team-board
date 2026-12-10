# BUG-20261201-010 定时任务变异测试跑绿：Codex command hook 按配置执行守卫并拦截状态直写

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：REQ-20261130-002（主因，经 `atb show` 核验真实存在，状态 done）；追加跑绿记录另涉 REQ-20261130-004（同样核验存在，状态 done）
- 创建：2026-12-01T13:47:16.620Z

## 问题现象

看板定时任务「每天自动化测试」的变异测试连续两次把用例「Codex command hook 按配置执行守卫并拦截状态直写」（`scripts/tests/bin/agent/codex.test.mjs`）判为稳定跑绿，并于 2026-12-01 自动登记本 Bug、2026-12-02 再次命中后把证据追加进本单（见文末原始记录）。

「跑绿」的含义是：把昨天合入的测试文件检出到昨天 0 点的代码基线上运行，用例照样通过——说明用例对当天合入的实现没有任何区分度，实现被整个拿掉它也发现不了。

AI 分析已本地复现两次跑绿并核实结论（复现步骤见下）。真相是：触发该用例变更的两个提交都是「纯测试组织」调整，当天被验证的守卫行为本身并没有变，跑绿属于机械迁移的必然结果；但排查同时发现一个真实缺口——

- REQ-20261130-002 迁移到 lite-ai-agent 新宿主接口时，把旧版用例里「守卫按配置恰好调起一次、退出码 2」的直接断言删掉了，只保留结果断言（blocked、拦截原因、状态文件不变）。
- 现在的用例只能证明「写被拦下来了」，不能证明「是 hooks/codex.json 配置的守卫把它拦下来的」。如果宿主适配层将来绕过配置、内置拦截，或者对同一次工具调用重复调起守卫，现有断言发现不了。

影响：一是这条用例的验证力变弱，用例标题承诺的「按配置执行守卫」失去直接验证；二是只要再有纯测试组织提交碰到这个文件，同样的跑绿 Bug 会一次次重复登记（本单已被登记两次），稀释变异测试的真实信号。

## 复现步骤

以下步骤在开发机主仓（dev 分支、已 `npm install`）上验证通过，可照做：

1. 准备第一次跑绿的基线工作区（2026-12-01 运行的基线：11-30 0 点前最后一个提交）：

   ```
   git worktree add /tmp/atb-mut-010 ad3877614b559baf781fa61bed2acd836627c27a
   ln -s <主仓绝对路径>/node_modules /tmp/atb-mut-010/node_modules
   ```

2. 把合入窗口（11-30 00:00 → 12-01 00:00）内的测试变更检出到基线，等价变异测试的检出动作（含 REQ-20261130-002 的测试提交 08e38f02）：

   ```
   git -C /tmp/atb-mut-010 checkout c47c9d4d3693f475f1660dfdd8cce7e3811908b8 -- scripts/tests
   ```

3. 在基线上跑该用例：`cd /tmp/atb-mut-010 && node --test scripts/tests/bin/agent/codex.test.mjs`。实际结果：`pass 1`——用例通过，复现第一次跑绿（定时任务当轮跑了 3 次均绿）。
4. 对照实验——同目录跑 `node --test scripts/tests/bin/agent/hooks.test.mjs`：S10「Agent apply_patch 触碰状态文件被拦截（patch 目标解析）」断言失败（`not ok 12`）。说明窗口内真正的源码改动（state-guard 给 ZCode 宿主补 `patch_text` 载体解析，提交 26363e1e）是可被有效用例捕捉的，跑绿是 codex 文件特有：它只走 Codex 的 `command` 载体，该解析基线上就有。
5. 第二次跑绿（2026-12-02 运行，基线 c47c9d4d…，窗口 12-01）同法复现：基线工作区检出 `git checkout 2b524e25 -- scripts/tests`（REQ-20261130-004 把本用例的配置字段断言挪去 config 分区，也是行为不变的组织调整）后，`node --test scripts/tests/bin/agent/codex.test.mjs` 同样 `pass 1`。
6. 在当前 dev 代码上跑同一用例也通过——用例对「基线」和「最新」两个代码版本给出完全相同的结果，等于没有区分度，这就是变异测试判跑绿的原因。
7. 观察当前实现的真实行为（AI 分析用探针实测）：apply_patch 直写状态文件场景下，file 模式守卫恰好被调起 1 次（另有 2 次 bash 模式调起来自场景内的 atb 命令）、工具结果 blocked 为 true、拦截原因可读、状态文件内容保持不变。实现本身没有坏——坏的是用例不再直接断言这些事实。

## 预期行为

### EXPECT-01 codex 用例恢复「按配置执行守卫」的直接断言（本单修复目标）

修复后，`scripts/tests/bin/agent/codex.test.mjs` 在现有结果断言之外，直接断言：apply_patch 场景中 file 模式守卫经 hooks/codex.json 的 apply_patch 条目**恰好调起一次**（用 litenvi-node `lite-child_process` 的调用账本观察调用增量与 mode 参数，参照 `scripts/tests/bin/agent/hooks.test.mjs` S11 的既有用法）。守卫以退出码 2 拒绝这一点，经新宿主接口由 `blocked === true` 加可读拦截原因表达（调用账本不记录退出码，litenvi-node 当前公开接口拿不到直接的 code 字段，如实按可观察口径断言）。

说明：这些断言在当前实现上即成立（复现步骤第 7 步已实测），本单**不改变任何产品行为**，修复对象是用例自身的断言强度。开发实施时同时补一个控制组用例：把 mock Agent 指向一份去掉 apply_patch 守卫条目的 codex.json 副本（`i_createMockAgent` 支持 `hooks` 传入），此时补丁应当成功落盘、不被拦截——证明主用例的拦截确实由配置条目驱动，而不是宿主内置行为。

### EXPECT-02 既有有效断言不回退（保留核验，不新增用例）

- 本用例现有的结果断言（blocked 为 true、拦截原因可读、状态文件内容不变）全部保留；不得再以「迁移」「挪分区」为由删除断言。
- 配置字段断言保留在 config 分区 `scripts/tests/config/codex.test.mjs`（command 型入口、PLUGIN_ROOT 守卫命令与 file 模式），不回迁、不删除。
- `scripts/tests/bin/agent/hooks.test.mjs` S10（ZCode 协议 `patch_text` 载体拦截）保持有效——它是 REQ-20261130-002 当日源码改动的实际验证者（基线上红灯已实测证实）。

### 待确认建议（不在本单验收范围）

REQ-20261127-001 已经人工确认「跑绿 = 有问题」，本单不改动该口径。但机械迁移类提交会让被迁移文件在每个合入窗口必然跑绿、反复提 Bug（本单两天被登记两次）。是否让变异测试识别「纯测试组织变更」并降级处理，属于对已确认口径的修改，需人工立项单独决策。

## 验收说明

1. `node --test scripts/tests/bin/agent/codex.test.mjs` 通过，且用例代码中可见「file 模式守卫调起一次」的直接断言与控制组用例（无 apply_patch 条目时补丁成功落盘）。
2. 反向核验断言真实挂钩配置：临时把 hooks/codex.json 的 apply_patch 条目移除后，主用例必须变红；恢复后回绿。
3. `scripts/tests/config/codex.test.mjs` 与 hooks.test.mjs S10 断言无删减，`node --test scripts/tests/config/codex.test.mjs` 通过。
4. 项目 lint 0 错误 0 警告；`npm test` 全量结果不劣于修复前。

## 追加跑绿记录 2026-12-02T04:40:41.819Z

- 运行：cr-mx5mo02y-zgs0 · 触发 2026-12-02T04:30:00.000Z · 结果摘要：npm test 失败（保留 51 条失败用例 · 排除 0 条预期红灯）；输出过长已截断（保存前 120000 字符），通过/失败总数未知；第 1 轮重跑未取得结果：相关用例按仍失败处理；第 2 轮重跑未取得结果：相关用例按仍失败处理
- 用例名：Codex command hook 按配置执行守卫并拦截状态直写
- 所在测试文件：scripts/tests/bin/agent/codex.test.mjs
- 执行次数与结果：首轮及 2 次复跑均断言成功（稳定跑绿，未验证到对应实现）
- 基线提交：c47c9d4d3693f475f1660dfdd8cce7e3811908b8

## 首次登记原始记录（2026-12-01）

- 来源：定时任务变异测试自动登记（REQ-20261127-001）
- 运行：cr-mx4qk02t-deex · 触发 2026-12-01T13:31:35.140Z · 耗时 851287ms · 结果摘要：npm test 失败（保留 16 条失败用例 · 排除 0 条预期红灯）；输出过长已截断（保存前 120000 字符）
- 用例名：Codex command hook 按配置执行守卫并拦截状态直写
- 所在测试文件：scripts/tests/bin/agent/codex.test.mjs
- 执行次数与结果：首轮及 2 次复跑均断言成功（稳定跑绿，未验证到对应实现）
- 基线提交：ad3877614b559baf781fa61bed2acd836627c27a

## 复核记录（2026-12-03，AI 分析）

停放工作区现场的开发现场（SC-01 账本断言 + SC-02 控制组）已实测复核，两处用例缺陷修订：

1. **控制组口径修正（关键事实）**：探针实测发现 codex 宿主的 apply_patch 工具在内部经 Edit/Write 载体施加补丁——只摘掉 apply_patch 条目时，补丁仍被 hooks/codex.json 第一条 Edit/Write 守卫（同为 file 模式）拦截，控制组红灯是**用例前提错误**而非宿主内置拦截。控制组改为摘掉全部 file 模式条目后，补丁成功落盘（blocked=false、内容落盘）——「拦截由配置驱动、宿主无内置拦截」的结论成立，证据链更强。
2. **落盘断言尾随换行**：放行后文件内容带尾随换行，读回断言按 trim 比较。

复核实测（条目工作区）：`node --test scripts/tests/bin/agent/codex.test.mjs` → 2 pass / 0 fail（SC-01 含「apply_patch 恰好调起一次 file 模式守卫」账本断言）；`node --test scripts/tests/config/codex.test.mjs` → 1 pass / 0 fail；`node --test scripts/tests/bin/agent/hooks.test.mjs` → 14 pass / 0 fail（S10/S11 保留完好）。
