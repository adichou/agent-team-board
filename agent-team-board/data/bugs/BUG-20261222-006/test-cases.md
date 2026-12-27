# BUG-20261222-006 测试用例

## 用例统计

- 登记红灯 3 例：EXPECT-01 两例（SC-01、SC-02）、EXPECT-02 一例（SC-03）。三例都是既有夹具闭包防线用例在本单现状下的真实断言红灯（断言失败码 ERR_ASSERTION，失败消息直接点名缺失副本或拦截失效），不是新写护栏。
- 受本缺陷影响的红灯共 14 例（hooks.test.mjs 7 例、guard-fixture-closure-bug-20261204-005.test.mjs 1 例、guard-fixture-closure-branches-bug-20261204-005.test.mjs 6 例）。其余 11 例的失败形态是守卫启动失败后工具调用抛错（ERR_TEST_FAILURE，如 Write 未先 Read 报「File has not been read yet」），不是有效断言红灯，按核验合同不登记引用；它们与登记用例同一根因，修复后随文件复跑应一并转绿，由开发上报复验。
- 用例影响：全部为新增登记（本单此前无用例文档）；既有用例的输入与业务预期不调整，仅随共享夹具修复恢复原判定，不删不改任何断言。
- 执行命令（条目独立工作区内）：
  - `node --test scripts/tests/bin/agent/guard-fixture-closure-bug-20261204-005.test.mjs`
  - `node --test scripts/tests/bin/agent/guard-fixture-closure-branches-bug-20261204-005.test.mjs`
- 开发前现状（2026-12-22 在本单工作区实测）：SC-01 报「夹具拷贝清单缺少守卫依赖：scripts/lib/code-scan.mjs」、SC-02 报「夹具副本内有相对导入解析不到文件（拷贝清单需同步）：scripts/lib/stack-support/swift/lintest-info.mjs → ../../code-scan.mjs」、SC-03 报「未播种的状态文件新建应被拦截」，均为断言红灯；修复 `scripts/tests/lib/mock-agent.mjs` 拷贝清单后应全部转绿。
- 测试分区为 bin/agent，经模拟 Agent 钩子夹具与守卫副本执行，复用项目已有 litenvi-node。

## 具体用例

### EXPECT-01 钩子夹具守卫副本清单覆盖守卫完整传递导入闭包

`MODULE_COPIES` 须包含守卫入口 `scripts/state-guard.mjs` 的完整传递相对导入闭包：`swift/lintest-info.mjs` 相对导入的 `scripts/lib/code-scan.mjs`（该文件自身无更深层相对导入）也要进清单并拷贝为副本。验收：夹具闭包防线用例能定位每个缺失副本——不再报「夹具拷贝清单缺少守卫依赖：scripts/lib/code-scan.mjs」，副本内相对导入（含动态 import）都能在临时插件根解析到文件。

##### SC-01 夹具按拷贝清单装配后守卫闭包完整、守卫可加载

- 前置条件：仓库 `scripts/` 源码在位；文件卷未 mock（夹具用真实盘临时源码装配）。
- 操作：从 `scripts/tests/lib/mock-agent.mjs` 提取 `MODULE_COPIES` 清单，收集守卫入口的传递相对导入闭包并逐项比对清单。
- 预期：闭包内每个文件都在清单中；当前缺失 `scripts/lib/code-scan.mjs`，断言报「夹具拷贝清单缺少守卫依赖：scripts/lib/code-scan.mjs——请同步 scripts/tests/lib/mock-agent.mjs 的 MODULE_COPIES」。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/guard-fixture-closure-bug-20261204-005.test.mjs",
  "method": "testGuardFixtureCopiesLoadAndBlockStatusWrite"
}
```

##### SC-02 副本内相对导入含动态 import 都能在插件根解析到文件

- 前置条件：夹具按清单把守卫模块副本拷进真实盘临时插件根。
- 操作：逐份扫描副本源码里的静态与动态相对导入，在临时插件根内解析目标文件。
- 预期：每个相对导入都解析到已拷贝副本；当前 swift/lintest-info.mjs 的 `../../code-scan.mjs` 解析不到，断言报「夹具副本内有相对导入解析不到文件（拷贝清单需同步）：scripts/lib/stack-support/swift/lintest-info.mjs → ../../code-scan.mjs」。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/guard-fixture-closure-branches-bug-20261204-005.test.mjs",
  "method": "testGuardFixtureCopiesResolveEveryRelativeImport"
}
```

### EXPECT-02 守卫副本可启动并按原语义拦截，不因副本缺文件失败放行

钩子夹具世界里守卫模块副本加载成功、守卫进程正常启动：Agent 工具调用对状态文件直写、无锁改源码、流程外 git commit 等仍按原判定拦截（HOOK_BLOCKED），不得因钩子运行失败而放行。验收：当前红灯的 14 例拦截与夹具用例全部恢复通过（hooks.test.mjs 7 例、两份闭包防线用例共 7 例），放行类用例（S4、S5、S5b、S5c、S9、S11、S12）保持通过，守卫判定语义不变。

##### SC-03 未播种的状态文件新建被拦截且不落盘

- 前置条件：`i_resetHookWorld` 播种夹具世界骨架（`runtime/status` 目录在位、状态文件未播种）。
- 操作：经模拟 Agent 的 Write 工具在项目 `agent-team-board/runtime/status/` 下新建条目状态文件。
- 预期：工具调用抛 HOOK_BLOCKED、磁盘不产生该文件；当前守卫副本导入失败、钩子按失败放行，写入得手，断言报「未播种的状态文件新建应被拦截」（false !== true）。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/guard-fixture-closure-branches-bug-20261204-005.test.mjs",
  "method": "testGuardBlocksCreatingStatusFileWithoutSeed"
}
```
