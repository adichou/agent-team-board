# BUG-20261223-003 合回前验证把 package.json 暂换成 dev 版，新增 npm 依赖的条目必报未声明依赖而无法自动合回

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-23T07:22:00.494Z

## 现象

问题现象：条目一旦新增 npm 依赖（如 BUG-20261222-014 引入 node-diff3），上报后自动合回必失败，报 atb/no-undeclared-dependencies-imports 与 atb/no-business-imports-in-lib「未声明依赖的导入」。同一提交在工作区手工跑 npm run lint 全绿，重试 autocommit 两次报错逐字一致。复现步骤：认领一个需要在 package.json dependencies 新增依赖的条目并完成开发上报，观察 loop mergeback 或 run autocommit 的合回前验证输出。根因（已实测复现）：合回前验证按 REQ-20261220-004 SPEC-06，会用 f_stageGuardConfigsForVerify 把本单改动过的守卫配置临时换成 dev 版再跑 lint，而 f_guardConfigPathOf 把 package.json 也列为守卫配置；dev 清单里没有新依赖，所以 lint 必然报未声明；验证后系统又还原文件，导致现象只在自动验证那一刻出现。预期行为：新增 npm 依赖的条目在依赖已正确写入 package.json 与锁文件、且 lint 在工作区通过的前提下，合回前验证应通过并正常合回。候选修法（三选一，开发前在分析阶段定）：并集判定（暂换期间依赖声明按工作区与 dev 清单的并集核对）；保留依赖声明节（暂换 package.json 时保留本单的 dependencies / devDependencies 段）；不暂换 package.json（把它从守卫配置清单中移除）。验收说明：用一个夹具新增依赖的条目场景，合回前验证通过；既有守卫配置暂换行为（REQ-20261220-004 SPEC-06）的其他用例不受影响，npm test 全绿。关联：BUG-20261222-014（受影响条目，其自动合回两次失败的根因，design.md「遗留」节有详细记录）。

## 复现步骤

1.

## 期望行为
