# 测试依赖许可 — REQ-20261007-001

| 库名 | 版本 | 引入方式 | License | 仓库地址 | 用途 |
| --- | --- | --- | --- | --- | --- |
| litenvi-node | 0.1.0 | npm devDependency（`file:../litenvi-node`，独立本地仓库） | MIT | `/Users/adichou/Documents/src/litenvi-node`（本地仓库） | 跨项目测试假环境：VM 加载完整生产源码，环境边界替身（fs / 时钟 / git / http） |
| memfs | 4.80.0 | litenvi-node 依赖（随 `file:` 依赖传入，不再直接 devDependency） | Apache-2.0 | https://github.com/streamich/memfs | 内存文件系统，复用真实数据层的文件读写与锁操作 |
| @sinonjs/fake-timers | 15.4.0 | litenvi-node 依赖（随 `file:` 依赖传入，不再直接 devDependency） | BSD-3-Clause | https://github.com/sinonjs/fake-timers | 独立时钟、定时器与清理核验 |

2026-10-08：核验本次新增的传递依赖 package.json，许可均为 Apache-2.0 / BSD-3-Clause / MIT / 0BSD，符合白名单。库通过 npm 引入，没有复制库源码。

2026-10-08：litenvi-node 抽为独立仓库后以 `file:../litenvi-node` 依赖引入（其源码不再存于本仓库）；memfs 与 @sinonjs/fake-timers 改为其依赖传递引入，License 均在白名单内。

用户已指定不依赖 Playwright：已删除本轮加入的 Playwright 项目依赖与浏览器测试配置。
