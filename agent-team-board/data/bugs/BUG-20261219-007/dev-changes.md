## 概览

- 关联提交：2 条（其中纯报告留痕 0 条不计入本报告）
- 开发变更文件：3 个
- 变更行数：无变更

## 配置变更

- 本轮无

## 测试用例变更

- 用例总数：3（test-cases.md 登记引用解析到的现存用例）
- 48e4184 test: 守卫夹具拷贝清单缺 commit-store 新增依赖，夹具世界守卫装配失败致全量测试 28 例守卫用例红灯 BUG-20261219-007
  - `scripts/tests/lib/mock-agent.mjs`（修改文件）：行 +5 −0
    - +     // commit-store 的 stack-support 单一事实源导入（BUG-20261217-019）及其间接依赖：
    - +     // js/lintest-info 内部再相对导入 ./package-info.mjs，三项都要拷贝。
    - +     'scripts/lib/stack-support/js/lintest-info.mjs',
    - +     'scripts/lib/stack-support/swift/lintest-info.mjs',
    - +     'scripts/lib/stack-support/js/package-info.mjs',

## 公开接口变更

- 本轮无

## 需求说明文档变更

- 4b27c32 doc: 守卫夹具拷贝清单缺 commit-store 新增依赖，夹具世界守卫装配失败致全量测试 28 例守卫用例红灯 BUG-20261219-007
  - `agent-team-board/data/bugs/BUG-20261219-007/README.md`（修改文件）：行 +25 −2
    - + BUG-20261217-019 合回后 scripts/lib/commit-store.mjs 新增 import './stack-support/js/lintest-info.mjs' 与 './stack-support/swift/lintest-info.mjs'（统一测试目录解析改动，两文件在仓库存在），但守卫夹具用例族（guard-fixture-closure-bug-20261204-005 等）的拷贝清单未同步：夹具副本内相对导入解析不到文件（拷贝清单需同步），夹具世界守卫装配失败，Write 穿透到 litenvi 工具层被 fileState 拒绝（File has not been read yet），导致全量测试清单一致性类与各宿主拦截类守卫用例共 28 例红灯（fulltest-2026-12-18T20-26-42 被测提交 553e124b16）。
    - + 分析阶段实测（工作区 2026-12-19）：防线用例守卫依赖闭包对比给出的缺失清单为 3 个文件——除 README 原记录的两个 lintest-info 外，还有 scripts/lib/stack-support/js/package-info.mjs（js/lintest-info.mjs 内部相对导入的间接依赖，闭包追踪覆盖到它）；修复时三个都要补入。直接红灯面：scripts/tests/bin/agent/ 下守卫夹具防线用例族 7 例全红（closure 文件 1 例 + branches 文件 6 例）。
    - + 
    - + 1. 检出被测提交（dev 553e124b16 或之后的 commit-store 带 stack-support 导入的提交）。
    - + 2. 跑守卫夹具防线用例：`node --test scripts/tests/bin/agent/guard-fixture-closure-bug-20261204-005.test.mjs scripts/tests/bin/agent/guard-fixture-closure-branches-bug-20261204-005.test.mjs`——7 例全部红灯。
    - + 3. 首例红灯消息直接点名缺失模块：`夹具拷贝清单缺少守卫依赖：scripts/lib/stack-support/js/lintest-info.mjs、scripts/lib/stack-support/swift/lintest-info.mjs、scripts/lib/stack-support/js/package-info.mjs`。
    - + 4. 跑全量守卫相关用例（清单一致性类与各宿主拦截类），同样因夹具世界守卫装配失败红灯，Write 报「File has not been read yet」——即 fulltest-2026-12-18T20-26-42 记录的 28 例红灯。
    - + 
    - + ### EXPECT-01 夹具拷贝清单覆盖守卫入口的全部传递相对依赖
    - + 
    - + scripts/tests/lib/mock-agent.mjs 的 MODULE_COPIES 必须覆盖从 scripts/state-guard.mjs 出发的全部静态相对导入传递闭包。BUG-20261217-019 给 commit-store.mjs 新增 stack-support 导入后，清单应同步补入 scripts/lib/stack-support/js/lintest-info.mjs、scripts/lib/stack-support/swift/lintest-info.mjs 及其间接依赖 scripts/lib/stack-support/js/package-info.mjs；有缺失时防线用例红灯并在断言消息里逐个点名缺失模块。
    - + 
    - + ### EXPECT-02 夹具世界按清单装配后守卫可加载并按既有语义拦截
    - + 
    - + 夹具世界（临时插件根）按 MODULE_COPIES 装配后：守卫副本内所有相对导入（含动态 import）都能在插件根解析到文件，守卫副本可完整加载；对 runtime/status/**.json 的 Write 直写被钩子拦截（blocked=true、原因含「已拦截」），状态文件内容不变；其余守卫用例族（清单一致性类、各宿主拦截类）全部转绿。不涉及界面改动。
    - + 
    - + ## 界面展示
    - + 
    - + 不涉及界面改动（缺陷与修复均在测试环境装配与守卫拦截链路，无任何界面变化）。
    - + 
    - + ## 验收说明
    - + 
    - + 1. 第 2 步复现命令 7 例全绿；缺失模块清单为空（防线用例「缺失模块直接点名」断言通过）。
    - + 2. `npm run lint` 0 错 0 警；守卫相关全量用例（原 28 例红灯）全部转绿，`npm test` 无本单引入的新红灯。
    - + 3. 修复只动 scripts/tests/lib/mock-agent.mjs 的 MODULE_COPIES（测试环境装配），不改守卫与业务源码；后续守卫依赖再扩大时，既有防线用例继续先行红灯提醒同步（防线不弱化）。
    - − BUG-20261217-019 合回后 scripts/lib/commit-store.mjs 新增 import './stack-support/js/lintest-info.mjs' 与 './stack-support/swift/lintest-info.mjs'（统一测试目录解析改动，两文件在仓库存在），但守卫夹具用例族（guard-fixture-closure-bug-20261204-005 等）的拷贝清单未同步：夹具副本内相对导入解析不到文件（拷贝清单需同步），夹具世界守卫装配失败，Write 穿透到 litenvi 工具层被 fileState 拒绝（File has not been read yet），导致全量测试清单一致性类与各宿主拦截类守卫用例共 28 例红灯（fulltest-2026-12-18T20-26-42 被测提交 553e124b16）。修复方向：守卫夹具拷贝清单补入 scripts/lib/stack-support/js/lintest-info.mjs 与 scripts/lib/stack-support/swift/lintest-info.mjs，重跑守卫夹具族验证。
    - − 1.
  - `agent-team-board/data/bugs/BUG-20261219-007/design.md`（修改文件）：行 +41 −6
    - + - 引入来源：BUG-20261217-019（经 `git show 06cf8e239` 核验：该提交给 scripts/lib/commit-store.mjs 新增
    - +   `import { i_lintConfigTestDirs } from './stack-support/js/lintest-info.mjs'` 与
    - +   `import { i_manifestTestTargets } from './stack-support/swift/lintest-info.mjs'`，守卫闭包随之扩大，
    - +   mock-agent.mjs 的 MODULE_COPIES 未同步）
    - + 守卫钩子夹具（scripts/tests/lib/mock-agent.mjs）按 MODULE_COPIES 把守卫模块拷贝到临时插件根执行，
    - + 夹具世界里的守卫要能加载，清单必须覆盖 scripts/state-guard.mjs 的全部传递相对依赖。这条防线已有
    - + 专门用例守护（BUG-20261204-005 家族：guard-fixture-closure-bug-20261204-005 及 branches 补测，
    - + 从守卫入口静态追闭包并与清单对比）。BUG-20261217-019 为统一测试目录解析，把 commit-store.mjs 的
    - + 测试目录解析改走 stack-support 单一事实源，新增两条 stack-support 相对导入；其中
    - + stack-support/js/lintest-info.mjs 自身又相对导入 ./package-info.mjs。守卫依赖闭包因此扩大 3 个文件，
    - + MODULE_COPIES（仍停在 state-guard、commit-store、task-settings、core-base、publish-flow 5 项）未同步：
    - + 
    - + 1. 夹具副本内 `./stack-support/...` 导入解析不到文件，守卫副本在夹具世界加载失败；
    - + 2. 钩子按放行处理，Write 穿透到 litenvi 工具层被 fileState 拒绝（File has not been read yet），
    - +    拦截语义被整体短路；
    - + 3. 依赖夹具世界守卫装配的用例族（清单一致性类与各宿主拦截类）共 28 例红灯，另有防线用例族 7 例
    - +    红灯点名缺失清单（防线按设计先行红灯，属预期行为而非缺陷扩散）。
    - + 
    - + 与上一次同类事故（REQ-20261203-001，commit-store 新增 task-settings/core-base 后夹具未同步）同一
    - + 模式：守卫依赖闭包扩大 → 夹具清单漏同步。防线用例本轮按设计先红，说明防线有效；缺的是把「改
    - + commit-store 导入」与「同步 MODULE_COPIES」纳入同一单的检查动作。
    - + 
    - + 修复（开发阶段执行，只动测试环境装配，不改守卫与业务源码）：scripts/tests/lib/mock-agent.mjs 的
    - + MODULE_COPIES 补入三项——scripts/lib/stack-support/js/lintest-info.mjs、
    - + scripts/lib/stack-support/swift/lintest-info.mjs、scripts/lib/stack-support/js/package-info.mjs
    - + （第三个是 js/lintest-info.mjs 的间接依赖，闭包对比已点名，两个 lintest-info 只补前两个仍会红）。
    - + 
    - + 验证：重跑 scripts/tests/bin/agent/ 守卫夹具防线用例族（closure 1 例 + branches 6 例）转绿；守卫相关
    - + 全量用例（原 28 例红灯）转绿；`npm run lint` 0 错 0 警。不需要新增测试文件：既有防线用例从守卫入口
    - + 动态追闭包并与清单对比，本单行为（清单覆盖 stack-support 闭包）已被其红灯直接覆盖，后续守卫依赖再
    - + 扩大时它继续先行红灯。
    - + 
    - + 未使用开源库的条目不创建该文件。本单不引入任何新依赖（纯夹具清单补项），不创建 licenses.md。
    - + 
    - + - 本单只补夹具拷贝清单，不改守卫拦截语义、不改 commit-store 及 stack-support 任何业务代码。
    - + - MODULE_COPIES 位于 scripts/tests/lib/mock-agent.mjs（测试环境装配），修改属分析/开发授权范围；
    - +   生产侧不受影响。
    - + - 夹具世界通过符号链接共享仓库 node_modules，stack-support 模块的裸说明符导入（litenvi-node、espree）
    - +   经该链接解析，无需拷贝；拷贝范围仍只限项目相对模块。
    - + - 若后续守卫闭包再扩大（新增相对导入），防线用例会再次红灯点名——那时按同一模式同步清单，不要弱化
    - +   防线用例或豁免 lint 来消除红灯。
    - − 本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：
    - − - 引入来源：REQ-… / BUG-…（编号需经 `atb list` 核验真实存在）
    - − - 引入来源：未定位（排查过程：…）
    - − - （登记时暂空：尚未排查）
    - − 
    - − 未使用开源库的条目不创建该文件。
## 产品文档变更

- 本轮无

## 本次合回的文件

- `scripts/tests/lib/mock-agent.mjs`
- `agent-team-board/data/bugs/BUG-20261219-007/README.md`
- `agent-team-board/data/bugs/BUG-20261219-007/design.md`

## 界面数据

```dev-changes-json
{"itemId":"BUG-20261219-007","commits":2,"excluded":0,"unreadable":[],"lineStats":{"added":0,"modified":0,"deleted":0},"timeline":[{"short":"4b27c32","subject":"doc: 守卫夹具拷贝清单缺 commit-store 新增依赖，夹具世界守卫装配失败致全量测试 28 例守卫用例红灯 BUG-20261219-007","config":[],"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261219-007/README.md","status":"M","lines":{"added":["BUG-20261217-019 合回后 scripts/lib/commit-store.mjs 新增 import './stack-support/js/lintest-info.mjs' 与 './stack-support/swift/lintest-info.mjs'（统一测试目录解析改动，两文件在仓库存在），但守卫夹具用例族（guard-fixture-closure-bug-20261204-005 等）的拷贝清单未同步：夹具副本内相对导入解析不到文件（拷贝清单需同步），夹具世界守卫装配失败，Write 穿透到 litenvi 工具层被 fileState 拒绝（File has not been read yet），导致全量测试清单一致性类与各宿主拦截类守卫用例共 28 例红灯（fulltest-2026-12-18T20-26-42 被测提交 553e124b16）。","分析阶段实测（工作区 2026-12-19）：防线用例守卫依赖闭包对比给出的缺失清单为 3 个文件——除 README 原记录的两个 lintest-info 外，还有 scripts/lib/stack-support/js/package-info.mjs（js/lintest-info.mjs 内部相对导入的间接依赖，闭包追踪覆盖到它）；修复时三个都要补入。直接红灯面：scripts/tests/bin/agent/ 下守卫夹具防线用例族 7 例全红（closure 文件 1 例 + branches 文件 6 例）。","","1. 检出被测提交（dev 553e124b16 或之后的 commit-store 带 stack-support 导入的提交）。","2. 跑守卫夹具防线用例：\u0060node --test scripts/tests/bin/agent/guard-fixture-closure-bug-20261204-005.test.mjs scripts/tests/bin/agent/guard-fixture-closure-branches-bug-20261204-005.test.mjs\u0060——7 例全部红灯。","3. 首例红灯消息直接点名缺失模块：\u0060夹具拷贝清单缺少守卫依赖：scripts/lib/stack-support/js/lintest-info.mjs、scripts/lib/stack-support/swift/lintest-info.mjs、scripts/lib/stack-support/js/package-info.mjs\u0060。","4. 跑全量守卫相关用例（清单一致性类与各宿主拦截类），同样因夹具世界守卫装配失败红灯，Write 报「File has not been read yet」——即 fulltest-2026-12-18T20-26-42 记录的 28 例红灯。","","### EXPECT-01 夹具拷贝清单覆盖守卫入口的全部传递相对依赖","","scripts/tests/lib/mock-agent.mjs 的 MODULE_COPIES 必须覆盖从 scripts/state-guard.mjs 出发的全部静态相对导入传递闭包。BUG-20261217-019 给 commit-store.mjs 新增 stack-support 导入后，清单应同步补入 scripts/lib/stack-support/js/lintest-info.mjs、scripts/lib/stack-support/swift/lintest-info.mjs 及其间接依赖 scripts/lib/stack-support/js/package-info.mjs；有缺失时防线用例红灯并在断言消息里逐个点名缺失模块。","","### EXPECT-02 夹具世界按清单装配后守卫可加载并按既有语义拦截","","夹具世界（临时插件根）按 MODULE_COPIES 装配后：守卫副本内所有相对导入（含动态 import）都能在插件根解析到文件，守卫副本可完整加载；对 runtime/status/**.json 的 Write 直写被钩子拦截（blocked=true、原因含「已拦截」），状态文件内容不变；其余守卫用例族（清单一致性类、各宿主拦截类）全部转绿。不涉及界面改动。","","## 界面展示","","不涉及界面改动（缺陷与修复均在测试环境装配与守卫拦截链路，无任何界面变化）。","","## 验收说明","","1. 第 2 步复现命令 7 例全绿；缺失模块清单为空（防线用例「缺失模块直接点名」断言通过）。","2. \u0060npm run lint\u0060 0 错 0 警；守卫相关全量用例（原 28 例红灯）全部转绿，\u0060npm test\u0060 无本单引入的新红灯。","3. 修复只动 scripts/tests/lib/mock-agent.mjs 的 MODULE_COPIES（测试环境装配），不改守卫与业务源码；后续守卫依赖再扩大时，既有防线用例继续先行红灯提醒同步（防线不弱化）。"],"removed":["BUG-20261217-019 合回后 scripts/lib/commit-store.mjs 新增 import './stack-support/js/lintest-info.mjs' 与 './stack-support/swift/lintest-info.mjs'（统一测试目录解析改动，两文件在仓库存在），但守卫夹具用例族（guard-fixture-closure-bug-20261204-005 等）的拷贝清单未同步：夹具副本内相对导入解析不到文件（拷贝清单需同步），夹具世界守卫装配失败，Write 穿透到 litenvi 工具层被 fileState 拒绝（File has not been read yet），导致全量测试清单一致性类与各宿主拦截类守卫用例共 28 例红灯（fulltest-2026-12-18T20-26-42 被测提交 553e124b16）。修复方向：守卫夹具拷贝清单补入 scripts/lib/stack-support/js/lintest-info.mjs 与 scripts/lib/stack-support/swift/lintest-info.mjs，重跑守卫夹具族验证。","1."],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":6,"rows":[{"k":"ctx","t":""},{"k":"ctx","t":"## 现象"},{"k":"ctx","t":""},{"k":"del","t":"BUG-20261217-019 合回后 scripts/lib/commit-store.mjs 新增 import './stack-support/js/lintest-info.mjs' 与 './stack-support/swift/lintest-info.mjs'（统一测试目录解析改动，两文件在仓库存在），但守卫夹具用例族（guard-fixture-closure-bug-20261204-005 等）的拷贝清单未同步：夹具副本内相对导入解析不到文件（拷贝清单需同步），夹具世界守卫装配失败，Write 穿透到 litenvi 工具层被 fileState 拒绝（File has not been read yet），导致全量测试清单一致性类与各宿主拦截类守卫用例共 28 例红灯（fulltest-2026-12-18T20-26-42 被测提交 553e124b16）。修复方向：守卫夹具拷贝清单补入 scripts/lib/stack-support/js/lintest-info.mjs 与 scripts/lib/stack-support/swift/lintest-info.mjs，重跑守卫夹具族验证。"},{"k":"add","t":"BUG-20261217-019 合回后 scripts/lib/commit-store.mjs 新增 import './stack-support/js/lintest-info.mjs' 与 './stack-support/swift/lintest-info.mjs'（统一测试目录解析改动，两文件在仓库存在），但守卫夹具用例族（guard-fixture-closure-bug-20261204-005 等）的拷贝清单未同步：夹具副本内相对导入解析不到文件（拷贝清单需同步），夹具世界守卫装配失败，Write 穿透到 litenvi 工具层被 fileState 拒绝（File has not been read yet），导致全量测试清单一致性类与各宿主拦截类守卫用例共 28 例红灯（fulltest-2026-12-18T20-26-42 被测提交 553e124b16）。"},{"k":"ctx","t":""},{"k":"add","t":"分析阶段实测（工作区 2026-12-19）：防线用例守卫依赖闭包对比给出的缺失清单为 3 个文件——除 README 原记录的两个 lintest-info 外，还有 scripts/lib/stack-support/js/package-info.mjs（js/lintest-info.mjs 内部相对导入的间接依赖，闭包追踪覆盖到它）；修复时三个都要补入。直接红灯面：scripts/tests/bin/agent/ 下守卫夹具防线用例族 7 例全红（closure 文件 1 例 + branches 文件 6 例）。"},{"k":"add","t":""},{"k":"ctx","t":"## 复现步骤"},{"k":"ctx","t":""},{"k":"del","t":"1."},{"k":"add","t":"1. 检出被测提交（dev 553e124b16 或之后的 commit-store 带 stack-support 导入的提交）。"},{"k":"add","t":"2. 跑守卫夹具防线用例：\u0060node --test scripts/tests/bin/agent/guard-fixture-closure-bug-20261204-005.test.mjs scripts/tests/bin/agent/guard-fixture-closure-branches-bug-20261204-005.test.mjs\u0060——7 例全部红灯。"},{"k":"add","t":"3. 首例红灯消息直接点名缺失模块：\u0060夹具拷贝清单缺少守卫依赖：scripts/lib/stack-support/js/lintest-info.mjs、scripts/lib/stack-support/swift/lintest-info.mjs、scripts/lib/stack-support/js/package-info.mjs\u0060。"},{"k":"add","t":"4. 跑全量守卫相关用例（清单一致性类与各宿主拦截类），同样因夹具世界守卫装配失败红灯，Write 报「File has not been read yet」——即 fulltest-2026-12-18T20-26-42 记录的 28 例红灯。"},{"k":"ctx","t":""},{"k":"ctx","t":"## 期望行为"},{"k":"add","t":""},{"k":"add","t":"### EXPECT-01 夹具拷贝清单覆盖守卫入口的全部传递相对依赖"},{"k":"add","t":""},{"k":"add","t":"scripts/tests/lib/mock-agent.mjs 的 MODULE_COPIES 必须覆盖从 scripts/state-guard.mjs 出发的全部静态相对导入传递闭包。BUG-20261217-019 给 commit-store.mjs 新增 stack-support 导入后，清单应同步补入 scripts/lib/stack-support/js/lintest-info.mjs、scripts/lib/stack-support/swift/lintest-info.mjs 及其间接依赖 scripts/lib/stack-support/js/package-info.mjs；有缺失时防线用例红灯并在断言消息里逐个点名缺失模块。"},{"k":"add","t":""},{"k":"add","t":"### EXPECT-02 夹具世界按清单装配后守卫可加载并按既有语义拦截"},{"k":"add","t":""},{"k":"add","t":"夹具世界（临时插件根）按 MODULE_COPIES 装配后：守卫副本内所有相对导入（含动态 import）都能在插件根解析到文件，守卫副本可完整加载；对 runtime/status/**.json 的 Write 直写被钩子拦截（blocked=true、原因含「已拦截」），状态文件内容不变；其余守卫用例族（清单一致性类、各宿主拦截类）全部转绿。不涉及界面改动。"},{"k":"add","t":""},{"k":"add","t":"## 界面展示"},{"k":"add","t":""},{"k":"add","t":"不涉及界面改动（缺陷与修复均在测试环境装配与守卫拦截链路，无任何界面变化）。"},{"k":"add","t":""},{"k":"add","t":"## 验收说明"},{"k":"add","t":""},{"k":"add","t":"1. 第 2 步复现命令 7 例全绿；缺失模块清单为空（防线用例「缺失模块直接点名」断言通过）。"},{"k":"add","t":"2. \u0060npm run lint\u0060 0 错 0 警；守卫相关全量用例（原 28 例红灯）全部转绿，\u0060npm test\u0060 无本单引入的新红灯。"},{"k":"add","t":"3. 修复只动 scripts/tests/lib/mock-agent.mjs 的 MODULE_COPIES（测试环境装配），不改守卫与业务源码；后续守卫依赖再扩大时，既有防线用例继续先行红灯提醒同步（防线不弱化）。"}]}]}},{"path":"agent-team-board/data/bugs/BUG-20261219-007/design.md","status":"M","lines":{"added":["- 引入来源：BUG-20261217-019（经 \u0060git show 06cf8e239\u0060 核验：该提交给 scripts/lib/commit-store.mjs 新增","  \u0060import { i_lintConfigTestDirs } from './stack-support/js/lintest-info.mjs'\u0060 与","  \u0060import { i_manifestTestTargets } from './stack-support/swift/lintest-info.mjs'\u0060，守卫闭包随之扩大，","  mock-agent.mjs 的 MODULE_COPIES 未同步）","守卫钩子夹具（scripts/tests/lib/mock-agent.mjs）按 MODULE_COPIES 把守卫模块拷贝到临时插件根执行，","夹具世界里的守卫要能加载，清单必须覆盖 scripts/state-guard.mjs 的全部传递相对依赖。这条防线已有","专门用例守护（BUG-20261204-005 家族：guard-fixture-closure-bug-20261204-005 及 branches 补测，","从守卫入口静态追闭包并与清单对比）。BUG-20261217-019 为统一测试目录解析，把 commit-store.mjs 的","测试目录解析改走 stack-support 单一事实源，新增两条 stack-support 相对导入；其中","stack-support/js/lintest-info.mjs 自身又相对导入 ./package-info.mjs。守卫依赖闭包因此扩大 3 个文件，","MODULE_COPIES（仍停在 state-guard、commit-store、task-settings、core-base、publish-flow 5 项）未同步：","","1. 夹具副本内 \u0060./stack-support/...\u0060 导入解析不到文件，守卫副本在夹具世界加载失败；","2. 钩子按放行处理，Write 穿透到 litenvi 工具层被 fileState 拒绝（File has not been read yet），","   拦截语义被整体短路；","3. 依赖夹具世界守卫装配的用例族（清单一致性类与各宿主拦截类）共 28 例红灯，另有防线用例族 7 例","   红灯点名缺失清单（防线按设计先行红灯，属预期行为而非缺陷扩散）。","","与上一次同类事故（REQ-20261203-001，commit-store 新增 task-settings/core-base 后夹具未同步）同一","模式：守卫依赖闭包扩大 → 夹具清单漏同步。防线用例本轮按设计先红，说明防线有效；缺的是把「改","commit-store 导入」与「同步 MODULE_COPIES」纳入同一单的检查动作。","","修复（开发阶段执行，只动测试环境装配，不改守卫与业务源码）：scripts/tests/lib/mock-agent.mjs 的","MODULE_COPIES 补入三项——scripts/lib/stack-support/js/lintest-info.mjs、","scripts/lib/stack-support/swift/lintest-info.mjs、scripts/lib/stack-support/js/package-info.mjs","（第三个是 js/lintest-info.mjs 的间接依赖，闭包对比已点名，两个 lintest-info 只补前两个仍会红）。","","验证：重跑 scripts/tests/bin/agent/ 守卫夹具防线用例族（closure 1 例 + branches 6 例）转绿；守卫相关","全量用例（原 28 例红灯）转绿；\u0060npm run lint\u0060 0 错 0 警。不需要新增测试文件：既有防线用例从守卫入口","动态追闭包并与清单对比，本单行为（清单覆盖 stack-support 闭包）已被其红灯直接覆盖，后续守卫依赖再","扩大时它继续先行红灯。","","未使用开源库的条目不创建该文件。本单不引入任何新依赖（纯夹具清单补项），不创建 licenses.md。","","- 本单只补夹具拷贝清单，不改守卫拦截语义、不改 commit-store 及 stack-support 任何业务代码。","- MODULE_COPIES 位于 scripts/tests/lib/mock-agent.mjs（测试环境装配），修改属分析/开发授权范围；","  生产侧不受影响。","- 夹具世界通过符号链接共享仓库 node_modules，stack-support 模块的裸说明符导入（litenvi-node、espree）","  经该链接解析，无需拷贝；拷贝范围仍只限项目相对模块。","- 若后续守卫闭包再扩大（新增相对导入），防线用例会再次红灯点名——那时按同一模式同步清单，不要弱化","  防线用例或豁免 lint 来消除红灯。"],"removed":["本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：","- 引入来源：REQ-… / BUG-…（编号需经 \u0060atb list\u0060 核验真实存在）","- 引入来源：未定位（排查过程：…）","- （登记时暂空：尚未排查）","","未使用开源库的条目不创建该文件。"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":4,"rows":[{"k":"ctx","t":""},{"k":"ctx","t":"## 引入来源（源单）"},{"k":"ctx","t":""},{"k":"del","t":"本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）："},{"k":"add","t":"- 引入来源：BUG-20261217-019（经 \u0060git show 06cf8e239\u0060 核验：该提交给 scripts/lib/commit-store.mjs 新增"},{"k":"add","t":"  \u0060import { i_lintConfigTestDirs } from './stack-support/js/lintest-info.mjs'\u0060 与"},{"k":"add","t":"  \u0060import { i_manifestTestTargets } from './stack-support/swift/lintest-info.mjs'\u0060，守卫闭包随之扩大，"},{"k":"add","t":"  mock-agent.mjs 的 MODULE_COPIES 未同步）"},{"k":"ctx","t":""},{"k":"del","t":"- 引入来源：REQ-… / BUG-…（编号需经 \u0060atb list\u0060 核验真实存在）"},{"k":"del","t":"- 引入来源：未定位（排查过程：…）"},{"k":"del","t":"- （登记时暂空：尚未排查）"},{"k":"del","t":""},{"k":"ctx","t":"## 根因分析"},{"k":"ctx","t":""},{"k":"add","t":"守卫钩子夹具（scripts/tests/lib/mock-agent.mjs）按 MODULE_COPIES 把守卫模块拷贝到临时插件根执行，"},{"k":"add","t":"夹具世界里的守卫要能加载，清单必须覆盖 scripts/state-guard.mjs 的全部传递相对依赖。这条防线已有"},{"k":"add","t":"专门用例守护（BUG-20261204-005 家族：guard-fixture-closure-bug-20261204-005 及 branches 补测，"},{"k":"add","t":"从守卫入口静态追闭包并与清单对比）。BUG-20261217-019 为统一测试目录解析，把 commit-store.mjs 的"},{"k":"add","t":"测试目录解析改走 stack-support 单一事实源，新增两条 stack-support 相对导入；其中"},{"k":"add","t":"stack-support/js/lintest-info.mjs 自身又相对导入 ./package-info.mjs。守卫依赖闭包因此扩大 3 个文件，"},{"k":"add","t":"MODULE_COPIES（仍停在 state-guard、commit-store、task-settings、core-base、publish-flow 5 项）未同步："},{"k":"add","t":""},{"k":"add","t":"1. 夹具副本内 \u0060./stack-support/...\u0060 导入解析不到文件，守卫副本在夹具世界加载失败；"},{"k":"add","t":"2. 钩子按放行处理，Write 穿透到 litenvi 工具层被 fileState 拒绝（File has not been read yet），"},{"k":"add","t":"   拦截语义被整体短路；"},{"k":"add","t":"3. 依赖夹具世界守卫装配的用例族（清单一致性类与各宿主拦截类）共 28 例红灯，另有防线用例族 7 例"},{"k":"add","t":"   红灯点名缺失清单（防线按设计先行红灯，属预期行为而非缺陷扩散）。"},{"k":"add","t":""},{"k":"add","t":"与上一次同类事故（REQ-20261203-001，commit-store 新增 task-settings/core-base 后夹具未同步）同一"},{"k":"add","t":"模式：守卫依赖闭包扩大 → 夹具清单漏同步。防线用例本轮按设计先红，说明防线有效；缺的是把「改"},{"k":"add","t":"commit-store 导入」与「同步 MODULE_COPIES」纳入同一单的检查动作。"},{"k":"add","t":""},{"k":"ctx","t":"## 方案"},{"k":"ctx","t":""},{"k":"add","t":"修复（开发阶段执行，只动测试环境装配，不改守卫与业务源码）：scripts/tests/lib/mock-agent.mjs 的"},{"k":"add","t":"MODULE_COPIES 补入三项——scripts/lib/stack-support/js/lintest-info.mjs、"},{"k":"add","t":"scripts/lib/stack-support/swift/lintest-info.mjs、scripts/lib/stack-support/js/package-info.mjs"},{"k":"add","t":"（第三个是 js/lintest-info.mjs 的间接依赖，闭包对比已点名，两个 lintest-info 只补前两个仍会红）。"},{"k":"add","t":""},{"k":"add","t":"验证：重跑 scripts/tests/bin/agent/ 守卫夹具防线用例族（closure 1 例 + branches 6 例）转绿；守卫相关"},{"k":"add","t":"全量用例（原 28 例红灯）转绿；\u0060npm run lint\u0060 0 错 0 警。不需要新增测试文件：既有防线用例从守卫入口"},{"k":"add","t":"动态追闭包并与清单对比，本单行为（清单覆盖 stack-support 闭包）已被其红灯直接覆盖，后续守卫依赖再"},{"k":"add","t":"扩大时它继续先行红灯。"},{"k":"add","t":""},{"k":"ctx","t":"**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入"},{"k":"ctx","t":"（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道"},{"k":"ctx","t":"且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单："},{"k":"ctx","t":"MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等"},{"k":"ctx","t":"强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /"},{"k":"ctx","t":"引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），"},{"k":"del","t":"未使用开源库的条目不创建该文件。"},{"k":"add","t":"未使用开源库的条目不创建该文件。本单不引入任何新依赖（纯夹具清单补项），不创建 licenses.md。"},{"k":"ctx","t":""},{"k":"ctx","t":"## 风险与边界"},{"k":"add","t":""},{"k":"add","t":"- 本单只补夹具拷贝清单，不改守卫拦截语义、不改 commit-store 及 stack-support 任何业务代码。"},{"k":"add","t":"- MODULE_COPIES 位于 scripts/tests/lib/mock-agent.mjs（测试环境装配），修改属分析/开发授权范围；"},{"k":"add","t":"  生产侧不受影响。"},{"k":"add","t":"- 夹具世界通过符号链接共享仓库 node_modules，stack-support 模块的裸说明符导入（litenvi-node、espree）"},{"k":"add","t":"  经该链接解析，无需拷贝；拷贝范围仍只限项目相对模块。"},{"k":"add","t":"- 若后续守卫闭包再扩大（新增相对导入），防线用例会再次红灯点名——那时按同一模式同步清单，不要弱化"},{"k":"add","t":"  防线用例或豁免 lint 来消除红灯。"}]}]}}],"productDocs":[],"entryFields":[]},{"short":"48e4184","subject":"test: 守卫夹具拷贝清单缺 commit-store 新增依赖，夹具世界守卫装配失败致全量测试 28 例守卫用例红灯 BUG-20261219-007","config":[],"tests":[{"path":"scripts/tests/lib/mock-agent.mjs","status":"M","added":[],"removed":[],"modified":[],"unchanged":[],"harness":true,"unknown":false,"lines":{"added":["    // commit-store 的 stack-support 单一事实源导入（BUG-20261217-019）及其间接依赖：","    // js/lintest-info 内部再相对导入 ./package-info.mjs，三项都要拷贝。","    'scripts/lib/stack-support/js/lintest-info.mjs',","    'scripts/lib/stack-support/swift/lintest-info.mjs',","    'scripts/lib/stack-support/js/package-info.mjs',"],"removed":[],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":60,"rows":[{"k":"ctx","t":"    'scripts/lib/task-settings.mjs',"},{"k":"ctx","t":"    'scripts/lib/core-base.mjs',"},{"k":"ctx","t":"    'scripts/lib/publish-flow.mjs',"},{"k":"add","t":"    // commit-store 的 stack-support 单一事实源导入（BUG-20261217-019）及其间接依赖："},{"k":"add","t":"    // js/lintest-info 内部再相对导入 ./package-info.mjs，三项都要拷贝。"},{"k":"add","t":"    'scripts/lib/stack-support/js/lintest-info.mjs',"},{"k":"add","t":"    'scripts/lib/stack-support/swift/lintest-info.mjs',"},{"k":"add","t":"    'scripts/lib/stack-support/js/package-info.mjs',"},{"k":"ctx","t":"  ];"},{"k":"ctx","t":"  for (const rel of MODULE_COPIES) {"},{"k":"ctx","t":"    const dest = path.join(pluginRoot, rel);"}]}]}}],"api":[],"docs":[],"productDocs":[],"entryFields":[]}],"config":[],"deps":{"files":[],"added":[],"changed":[],"removed":[]},"tests":[{"path":"scripts/tests/lib/mock-agent.mjs","status":"M","added":[],"removed":[],"lines":{"added":["    // commit-store 的 stack-support 单一事实源导入（BUG-20261217-019）及其间接依赖：","    // js/lintest-info 内部再相对导入 ./package-info.mjs，三项都要拷贝。","    'scripts/lib/stack-support/js/lintest-info.mjs',","    'scripts/lib/stack-support/swift/lintest-info.mjs',","    'scripts/lib/stack-support/js/package-info.mjs',"],"removed":[],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":60,"rows":[{"k":"ctx","t":"    'scripts/lib/task-settings.mjs',"},{"k":"ctx","t":"    'scripts/lib/core-base.mjs',"},{"k":"ctx","t":"    'scripts/lib/publish-flow.mjs',"},{"k":"add","t":"    // commit-store 的 stack-support 单一事实源导入（BUG-20261217-019）及其间接依赖："},{"k":"add","t":"    // js/lintest-info 内部再相对导入 ./package-info.mjs，三项都要拷贝。"},{"k":"add","t":"    'scripts/lib/stack-support/js/lintest-info.mjs',"},{"k":"add","t":"    'scripts/lib/stack-support/swift/lintest-info.mjs',"},{"k":"add","t":"    'scripts/lib/stack-support/js/package-info.mjs',"},{"k":"ctx","t":"  ];"},{"k":"ctx","t":"  for (const rel of MODULE_COPIES) {"},{"k":"ctx","t":"    const dest = path.join(pluginRoot, rel);"}]}]}}],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261219-007/README.md","status":"M"},{"path":"agent-team-board/data/bugs/BUG-20261219-007/design.md","status":"M"}],"productDocs":[],"entryFields":[],"testCases":{"total":3,"invalidRefs":[]}}
```
