# BUG-20261031-001 项目预检覆盖率测试插桩写穿真实源码

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-10-31T05:41:55.659Z

## 现象

现象：project-preview-bug-20261026-001.test.mjs 在 seed 中将 Istanbul 插桩结果写入真实 scripts/web/actions/app.mjs；lite-fs 对排除目录透传写入且无还原，运行测试留下 +185/-2378 源码差异。复现：在采用 lite 环境的工作区执行该测试，seed 写向真实仓库绝对路径。期望：迁移至最新 lite 夹具，以内存资源响应提供插桩副本，成功及失败路径均不修改生产源码，保留 submitProjInit 全分支覆盖率与 SHA 自证。

## 复现步骤

1.

## 期望行为
