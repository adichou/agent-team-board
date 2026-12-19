# 设计 — BUG-20261219-007 守卫夹具拷贝清单缺 commit-store 新增依赖，夹具世界守卫装配失败致全量测试 28 例守卫用例红灯

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：BUG-20261217-019（经 `git show 06cf8e239` 核验：该提交给 scripts/lib/commit-store.mjs 新增
  `import { i_lintConfigTestDirs } from './stack-support/js/lintest-info.mjs'` 与
  `import { i_manifestTestTargets } from './stack-support/swift/lintest-info.mjs'`，守卫闭包随之扩大，
  mock-agent.mjs 的 MODULE_COPIES 未同步）

## 根因分析

守卫钩子夹具（scripts/tests/lib/mock-agent.mjs）按 MODULE_COPIES 把守卫模块拷贝到临时插件根执行，
夹具世界里的守卫要能加载，清单必须覆盖 scripts/state-guard.mjs 的全部传递相对依赖。这条防线已有
专门用例守护（BUG-20261204-005 家族：guard-fixture-closure-bug-20261204-005 及 branches 补测，
从守卫入口静态追闭包并与清单对比）。BUG-20261217-019 为统一测试目录解析，把 commit-store.mjs 的
测试目录解析改走 stack-support 单一事实源，新增两条 stack-support 相对导入；其中
stack-support/js/lintest-info.mjs 自身又相对导入 ./package-info.mjs。守卫依赖闭包因此扩大 3 个文件，
MODULE_COPIES（仍停在 state-guard、commit-store、task-settings、core-base、publish-flow 5 项）未同步：

1. 夹具副本内 `./stack-support/...` 导入解析不到文件，守卫副本在夹具世界加载失败；
2. 钩子按放行处理，Write 穿透到 litenvi 工具层被 fileState 拒绝（File has not been read yet），
   拦截语义被整体短路；
3. 依赖夹具世界守卫装配的用例族（清单一致性类与各宿主拦截类）共 28 例红灯，另有防线用例族 7 例
   红灯点名缺失清单（防线按设计先行红灯，属预期行为而非缺陷扩散）。

与上一次同类事故（REQ-20261203-001，commit-store 新增 task-settings/core-base 后夹具未同步）同一
模式：守卫依赖闭包扩大 → 夹具清单漏同步。防线用例本轮按设计先红，说明防线有效；缺的是把「改
commit-store 导入」与「同步 MODULE_COPIES」纳入同一单的检查动作。

## 方案

修复（开发阶段执行，只动测试环境装配，不改守卫与业务源码）：scripts/tests/lib/mock-agent.mjs 的
MODULE_COPIES 补入三项——scripts/lib/stack-support/js/lintest-info.mjs、
scripts/lib/stack-support/swift/lintest-info.mjs、scripts/lib/stack-support/js/package-info.mjs
（第三个是 js/lintest-info.mjs 的间接依赖，闭包对比已点名，两个 lintest-info 只补前两个仍会红）。

验证：重跑 scripts/tests/bin/agent/ 守卫夹具防线用例族（closure 1 例 + branches 6 例）转绿；守卫相关
全量用例（原 28 例红灯）转绿；`npm run lint` 0 错 0 警。不需要新增测试文件：既有防线用例从守卫入口
动态追闭包并与清单对比，本单行为（清单覆盖 stack-support 闭包）已被其红灯直接覆盖，后续守卫依赖再
扩大时它继续先行红灯。

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。本单不引入任何新依赖（纯夹具清单补项），不创建 licenses.md。

## 风险与边界

- 本单只补夹具拷贝清单，不改守卫拦截语义、不改 commit-store 及 stack-support 任何业务代码。
- MODULE_COPIES 位于 scripts/tests/lib/mock-agent.mjs（测试环境装配），修改属分析/开发授权范围；
  生产侧不受影响。
- 夹具世界通过符号链接共享仓库 node_modules，stack-support 模块的裸说明符导入（litenvi-node、espree）
  经该链接解析，无需拷贝；拷贝范围仍只限项目相对模块。
- 若后续守卫闭包再扩大（新增相对导入），防线用例会再次红灯点名——那时按同一模式同步清单，不要弱化
  防线用例或豁免 lint 来消除红灯。
