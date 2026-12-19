# BUG-20261219-007 守卫夹具拷贝清单缺 commit-store 新增依赖，夹具世界守卫装配失败致全量测试 28 例守卫用例红灯

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-18T20:30:06.845Z

## 现象

BUG-20261217-019 合回后 scripts/lib/commit-store.mjs 新增 import './stack-support/js/lintest-info.mjs' 与 './stack-support/swift/lintest-info.mjs'（统一测试目录解析改动，两文件在仓库存在），但守卫夹具用例族（guard-fixture-closure-bug-20261204-005 等）的拷贝清单未同步：夹具副本内相对导入解析不到文件（拷贝清单需同步），夹具世界守卫装配失败，Write 穿透到 litenvi 工具层被 fileState 拒绝（File has not been read yet），导致全量测试清单一致性类与各宿主拦截类守卫用例共 28 例红灯（fulltest-2026-12-18T20-26-42 被测提交 553e124b16）。

分析阶段实测（工作区 2026-12-19）：防线用例守卫依赖闭包对比给出的缺失清单为 3 个文件——除 README 原记录的两个 lintest-info 外，还有 scripts/lib/stack-support/js/package-info.mjs（js/lintest-info.mjs 内部相对导入的间接依赖，闭包追踪覆盖到它）；修复时三个都要补入。直接红灯面：scripts/tests/bin/agent/ 下守卫夹具防线用例族 7 例全红（closure 文件 1 例 + branches 文件 6 例）。

## 复现步骤

1. 检出被测提交（dev 553e124b16 或之后的 commit-store 带 stack-support 导入的提交）。
2. 跑守卫夹具防线用例：`node --test scripts/tests/bin/agent/guard-fixture-closure-bug-20261204-005.test.mjs scripts/tests/bin/agent/guard-fixture-closure-branches-bug-20261204-005.test.mjs`——7 例全部红灯。
3. 首例红灯消息直接点名缺失模块：`夹具拷贝清单缺少守卫依赖：scripts/lib/stack-support/js/lintest-info.mjs、scripts/lib/stack-support/swift/lintest-info.mjs、scripts/lib/stack-support/js/package-info.mjs`。
4. 跑全量守卫相关用例（清单一致性类与各宿主拦截类），同样因夹具世界守卫装配失败红灯，Write 报「File has not been read yet」——即 fulltest-2026-12-18T20-26-42 记录的 28 例红灯。

## 期望行为

### EXPECT-01 夹具拷贝清单覆盖守卫入口的全部传递相对依赖

scripts/tests/lib/mock-agent.mjs 的 MODULE_COPIES 必须覆盖从 scripts/state-guard.mjs 出发的全部静态相对导入传递闭包。BUG-20261217-019 给 commit-store.mjs 新增 stack-support 导入后，清单应同步补入 scripts/lib/stack-support/js/lintest-info.mjs、scripts/lib/stack-support/swift/lintest-info.mjs 及其间接依赖 scripts/lib/stack-support/js/package-info.mjs；有缺失时防线用例红灯并在断言消息里逐个点名缺失模块。

### EXPECT-02 夹具世界按清单装配后守卫可加载并按既有语义拦截

夹具世界（临时插件根）按 MODULE_COPIES 装配后：守卫副本内所有相对导入（含动态 import）都能在插件根解析到文件，守卫副本可完整加载；对 runtime/status/**.json 的 Write 直写被钩子拦截（blocked=true、原因含「已拦截」），状态文件内容不变；其余守卫用例族（清单一致性类、各宿主拦截类）全部转绿。不涉及界面改动。

## 界面展示

不涉及界面改动（缺陷与修复均在测试环境装配与守卫拦截链路，无任何界面变化）。

## 验收说明

1. 第 2 步复现命令 7 例全绿；缺失模块清单为空（防线用例「缺失模块直接点名」断言通过）。
2. `npm run lint` 0 错 0 警；守卫相关全量用例（原 28 例红灯）全部转绿，`npm test` 无本单引入的新红灯。
3. 修复只动 scripts/tests/lib/mock-agent.mjs 的 MODULE_COPIES（测试环境装配），不改守卫与业务源码；后续守卫依赖再扩大时，既有防线用例继续先行红灯提醒同步（防线不弱化）。
