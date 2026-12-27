# BUG-20261222-006 mock-agent 钩子夹具守卫副本清单缺 code-scan.mjs：守卫导入失败按放行处理，dev 现状 14 例拦截用例红灯

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-21T18:31:03.584Z
- 引入来源：BUG-20261221-011（其修复提交 0c8399909 给 swift/lintest-info.mjs 新增 ../../code-scan.mjs 导入，未同步夹具拷贝清单）

## 问题现象

主仓 dev 现状（本条目工作区同样复现）有 14 例测试失败：`scripts/tests/bin/agent/hooks.test.mjs` 7 例（全部为「应被拦截」用例）、`guard-fixture-closure-bug-20261204-005.test.mjs` 1 例、`guard-fixture-closure-branches-bug-20261204-005.test.mjs` 6 例（夹具闭包防线文件，含副本完整性核验与经夹具的拦截核验）。

机理：模拟 Agent（`scripts/tests/lib/mock-agent.mjs`）的钩子夹具按 `MODULE_COPIES` 清单把守卫模块副本拷进临时插件根，守卫进程从副本运行。`swift/lintest-info.mjs` 新增了相对导入 `../../code-scan.mjs`（即 `scripts/lib/code-scan.mjs`），拷贝清单没有同步：副本里解析不到该文件，守卫进程启动即抛模块加载错误；宿主把「钩子运行失败」按放行处理，于是本该被拦下的操作全部放行，「应被拦截」的断言整体失真。

其中 3 例表现为有效断言红灯（断言消息直接点名缺失副本），其余 11 例表现为守卫放行后工具调用抛错（如 Write 未先 Read 报「File has not been read yet」）。该现象在 BUG-20261221-012 开发期发现，已在主仓与工作区两种目录形态下复现。

## 复现步骤

1. 准备环境与数据：无需业务数据；在主仓 dev 或任一条目工作区（本项目 Node 依赖已安装，node_modules 在位）。
2. 从实际入口执行：`node --test scripts/tests/bin/agent/hooks.test.mjs scripts/tests/bin/agent/guard-fixture-closure-bug-20261204-005.test.mjs scripts/tests/bin/agent/guard-fixture-closure-branches-bug-20261204-005.test.mjs`。
3. 记录出现问题的位置及结果：当前共 14 例失败。闭包防线断言红灯三处——「夹具拷贝清单缺少守卫依赖：scripts/lib/code-scan.mjs」「夹具副本内有相对导入解析不到文件（拷贝清单需同步）：scripts/lib/stack-support/swift/lintest-info.mjs → ../../code-scan.mjs」「未播种的状态文件新建应被拦截」；其余失败均为守卫启动失败放行所致（抛 HOOK_BLOCKED 以外的错误或文件内容已被改写）。

## 预期行为

### EXPECT-01 钩子夹具守卫副本清单覆盖守卫完整传递导入闭包

`MODULE_COPIES` 须包含守卫入口 `scripts/state-guard.mjs` 的完整传递相对导入闭包：`swift/lintest-info.mjs` 相对导入的 `scripts/lib/code-scan.mjs`（该文件自身无更深层相对导入）也要进清单并拷贝为副本。验收：夹具闭包防线用例能定位每个缺失副本——不再报「夹具拷贝清单缺少守卫依赖：scripts/lib/code-scan.mjs」，副本内相对导入（含动态 import）都能在临时插件根解析到文件。

### EXPECT-02 守卫副本可启动并按原语义拦截，不因副本缺文件失败放行

钩子夹具世界里守卫模块副本加载成功、守卫进程正常启动：Agent 工具调用对状态文件直写、无锁改源码、流程外 git commit 等仍按原判定拦截（HOOK_BLOCKED），不得因钩子运行失败而放行。验收：当前红灯的 14 例拦截与夹具用例全部恢复通过（hooks.test.mjs 7 例、两份闭包防线用例共 7 例），放行类用例（S4、S5、S5b、S5c、S9、S11、S12）保持通过，守卫判定语义不变。

### 界面展示

不涉及界面改动。缺陷与修复都发生在 Node.js 测试夹具与守卫脚本层（`scripts/tests/lib/mock-agent.mjs` 的拷贝清单同步 `scripts/lib/code-scan.mjs`），看板网页与任何用户可见界面均不受影响。
