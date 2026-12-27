# BUG-20261222-001 合回后全量测试守卫宿主拦截测试群失败：mock-agent apply_patch 报找不到补丁上下文（约 26 条）

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：BUG-20261221-011（为修复收口复验漏选 Swift Testing suite 用例，给 `scripts/lib/stack-support/swift/lintest-info.mjs` 新增了对 `../../code-scan.mjs` 的相对导入；守卫的钩子夹具拷贝清单 `scripts/tests/lib/mock-agent.mjs` 的 `MODULE_COPIES` 没有同步补拷该模块，夹具世界里的守卫副本链加载失败）
- 创建：2026-12-21T18:06:13.862Z

## 现象

dev@9075500d6 全量测试失败（npm test 退出码 1，重跑 2 轮仍失败）。守卫/宿主拦截类约 26 条用例集中失败，代表：Codex command hook 按配置执行守卫并拦截状态直写、S1 Agent Write 直写条目状态文件被拦截且文件未变、S10 Agent apply_patch 触碰状态文件被拦截（patch 目标解析）、ZCode 宿主经 lite-ai-agent 调起守卫并拦截状态直写、守卫夹具清单条目在仓库存在且副本与源码一致等（scripts/tests/bin/agent/ 下）。直接错误：apply_patch：找不到补丁上下文（node_modules/litenvi-node/scripts/lib/i-ai-agent-patch.mjs f_find）。疑因：litenvi-node 依赖（node_modules 中 litenvi-node）补丁解析行为变化导致 mock-agent 补丁上下文不匹配。跨项目关联：litenvi-node。日志：agent-team-board/runtime/dispatch/fulltest-2026-12-21T16-43-01-852Z.log

（以上是登记时的现象描述。以下为分析阶段已核实的事实。）

**根因一句话**：登记时的「疑因 litenvi-node 补丁解析行为变化」不成立——litenvi-node 1.2.0 与 1.3.0 的补丁模块逐字节一致；真正原因是本仓 BUG-20261221-011 合回（commit 0c8399909，2026-12-22 00:29）给 `lib/stack-support/swift/lintest-info.mjs` 新增 `import … from '../../code-scan.mjs'` 后，钩子夹具的拷贝清单 `MODULE_COPIES` 未同步。夹具临时插件根里没有 code-scan.mjs，守卫副本链在钩子进程内加载即失败，litenvi-node 宿主对「钩子进程失败」按放行处理（fail-open），拦截整体短路——报错只是短路后暴露的下游表象，不是病灶。

**两类短路表象**（同一根因的两种下游形态）：

- Write/Edit 类用例：钩子放行后 Write 工具真的执行，落到 litenvi 宿主的「先读后写」前置检查，报 `File has not been read yet. Read it first before writing to it.`（用例预期的是 blocked=true，实得工具层异常）。
- apply_patch 类用例：钩子放行后补丁被真实应用，litenvi 的补丁执行严格按行匹配上下文（不做模糊匹配），而拦截类用例的补丁是把多行 JSON 状态文件整段内嵌在单个 `-` 行里（拦截成功时补丁永远不会被应用，形态本就经不起真实应用），首行上下文匹配不到即抛 `apply_patch：找不到补丁上下文`。

**夹具防线用例同时点名缺失模块**：`夹具副本内的相对导入含动态import都能在插件根解析到文件` 失败信息原文「scripts/lib/stack-support/swift/lintest-info.mjs → ../../code-scan.mjs」（guard-fixture-closure-branches-bug-20261204-005.test.mjs）；`守卫夹具按拷贝清单装配后可加载并拦截状态直写` 失败信息原文「夹具拷贝清单缺少守卫依赖：scripts/lib/code-scan.mjs」（guard-fixture-closure-bug-20261204-005.test.mjs）。防线本身工作正常，只是 v2 开发只跑本单关联用例，这两条防线用例要到全量测试才跑到。

**影响面**（从夹具装配入口反查，详见 design.md 根因分析）：

- 受影响：钩子夹具世界（`i_resetHookWorld` / `i_createMockAgent` 装配）下的全部拦截类用例——scripts/tests/bin/agent/ 下 codex.test.mjs、hooks.test.mjs（S1～S10）、lite-ai-agent-req-20261126-004.test.mjs、mock-agent-init-adapter-req-20261130-002.test.mjs（SC-05～SC-13）、merged-state-guard-req-20261215-003.test.mjs（SPEC-17）、guard-fixture-closure 两文件（BUG-20261204-005 家族），合计 26 条，全量日志（16:43Z 与 19:23Z 两轮）稳定复现。
- 核查后不受影响（写明依据）：不经钩子夹具、直接对仓库源码跑守卫的世界（夹具未建时 `f_hostPluginRoot` 回退真实仓库根）里守卫闭包完整，相关用例继续通过——控制组用例 `无 apply_patch 守卫条目时补丁不受拦截` 与其余非拦截类用例在两轮日志中均为绿。业务源码（scripts/ 生产代码）与本 Bug 无关，不需要改动。

**范围边界**：同一份全量日志尾部另有 13 条失败（root-doc-delete-reverify-bug-20261221-006 的 SC-01～04、AGENTS 接口约定文案、no-undef 接线、打包 skills 无单号等）错误形态与本单不同（断言主仓未提交改动、文档文案等），不属本单根因，由各自条目排查，不在本单验收范围。

## 复现步骤

前置：条目工作区（dev 基线 `atb/BUG-20261222-001` 分支）依赖可解析（工作区布局经存放根链接使用主仓 node_modules 的 litenvi-node@1.3.0）。

1. 在条目工作区运行单文件：`node --test scripts/tests/bin/agent/codex.test.mjs`。观察：第 1 条「Codex command hook 按配置执行守卫并拦截状态直写」失败，错误 `apply_patch：找不到补丁上下文`（栈顶 `litenvi-node/scripts/lib/i-ai-agent-patch.mjs f_find`）；第 2 条控制组通过——证明不是宿主内置拦截，而是守卫没被调起。
2. 运行夹具防线用例：`node --test scripts/tests/bin/agent/guard-fixture-closure-bug-20261204-005.test.mjs`。观察：失败信息直接点名「夹具拷贝清单缺少守卫依赖：scripts/lib/code-scan.mjs」。
3. 直接探针（无需测试框架）：把 mock-agent 夹具的装配复刻一遍——临时目录里按 `MODULE_COPIES` 清单拷贝守卫模块、`node_modules` 符号链指向主仓依赖根，然后 `import <临时插件根>/scripts/state-guard.mjs`。观察：抛 `Cannot find module '…/plugin/scripts/lib/code-scan.mjs' imported from '…/plugin/scripts/lib/stack-support/swift/lintest-info.mjs'`——守卫副本在夹具世界加载失败，即本单根因的直接证据。
4. 全量确认：`npm test`。观察：scripts/tests/bin/agent/ 下上述 6 个文件共 26 条拦截类用例失败，失败形态收敛为两类（`File has not been read yet` / `apply_patch：找不到补丁上下文`）加两条闭包防线断言；日志 `agent-team-board/runtime/dispatch/fulltest-2026-12-21T19-23-00-967Z.log`（36 条失败，其中 26 条属本单，其余 13 条见「范围边界」）。

## 期望行为

按验收口径拆成两条预期行为（EXPECT 编号供用例文档与场景登记引用）。核心口径一句话：**钩子夹具的拷贝清单重新覆盖守卫的完整导入闭包，夹具世界里的守卫副本真实可加载，状态直写与补丁改写恢复「在工具层之前被拦截」的既有语义**。

- **EXPECT-01 守卫夹具副本覆盖守卫完整导入闭包且副本可真实加载**：`scripts/tests/lib/mock-agent.mjs` 的 `MODULE_COPIES` 拷贝清单补齐守卫模块的传递相对依赖——当前缺口是 `scripts/lib/code-scan.mjs`（由 swift/lintest-info.mjs 相对导入引入；该模块自身无任何导入，补一行清单即闭合）。【前置环境】条目工作区 dev 基线，依赖经存放根链接解析。【系统触发】`f_ensureHookFixture` 装配夹具（任何 mock Agent 钩子用例首次使用工具时）。【预期结果】夹具临时插件根内每个副本库模块经真实 ESM 加载成功不抛错；BUG-20261204-005 家族两条闭包防线用例转绿。【边界】拷贝只进测试夹具临时目录，不动真实插件根与仓库源码；守卫入口脚本按 CLI 运行不属「库模块加载」范畴。
- **EXPECT-02 拦截语义恢复：直写与补丁在工具层之前被拦截**：夹具世界里，Agent 对 `runtime/status/**.json` 的 Write 直写与 apply_patch 补丁改写都被守卫拦截（blocked=true、原因含「已拦截」），不再出现 `File has not been read yet`（Write 落到工具层）与 `apply_patch：找不到补丁上下文`（补丁被真实应用）两类短路表象；状态文件内容保持不变。【前置环境】重建夹具世界并播种状态文件。【系统触发】mock Agent 的 write() / applyPatch()（经 litenvi initAdapter 宿主实例，钩子按 hooks/hooks.json 与 hooks/codex.json 声明调起守卫副本）。【预期结果】拦截发生在工具施加效果之前；scripts/tests/bin/agent/ 下 26 条既有拦截类用例全部转绿。【边界】本单不改守卫拦截规则本身、不改 litenvi-node 宿主的 fail-open 语义（钩子进程失败按放行属 litenvi-node 跨项目行为，是否收紧属 litenvi-node 侧决策，本机已探明、交人工决定是否另登记）；多行 JSON 状态文件被拦截类用例的补丁按真实应用口径不可应用这一点不属缺陷（拦截成功时补丁永不落地），不要求拦截类用例改写补丁形态。

## 界面展示

不涉及界面改动：本单是测试夹具装配与拦截语义恢复，看板页面、任务卡与回执文案无任何新增或调整。

## 验收标准

- [ ] 新登记红灯用例由红转绿：`node --test scripts/tests/bin/agent/guard-fixture-load-bug-20261222-001.test.mjs`（EXPECT-01 / EXPECT-02 的 SC-01、SC-02）；`npm run lint` 0 错误 0 警告。
- [ ] 受影响既有用例回归全绿（26 条，清单与分布见 test-cases.md「用例影响」）：`node --test scripts/tests/bin/agent/codex.test.mjs scripts/tests/bin/agent/hooks.test.mjs scripts/tests/bin/agent/lite-ai-agent-req-20261126-004.test.mjs scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs scripts/tests/bin/agent/merged-state-guard-req-20261215-003.test.mjs scripts/tests/bin/agent/guard-fixture-closure-bug-20261204-005.test.mjs scripts/tests/bin/agent/guard-fixture-closure-branches-bug-20261204-005.test.mjs`。
- [ ] 直接探针复验：按复现步骤第 3 步重做夹具副本加载探针，守卫副本 import 成功（不再报 code-scan.mjs 缺失）。
- [ ] 回归保障：全量 `npm test` 中本单范围（上述 26 条 + 新增 2 条）无失败；日志尾部其余 13 条失败（root-doc-delete-reverify 等）不属本单验收范围，若仍在失败由各自条目跟进。
