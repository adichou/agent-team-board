# 测试依赖许可 — REQ-20261007-001

| 库名 | 版本 | 引入方式 | License | 仓库地址 | 用途 |
| --- | --- | --- | --- | --- | --- |
| litenvi-node | 0.1.0 | npm devDependency（`file:../litenvi-node`，独立本地仓库） | MIT | `/Users/adichou/Documents/src/litenvi-node`（本地仓库） | 跨项目测试假环境：VM 加载完整生产源码，环境边界替身（fs / 时钟 / git / http） |
| memfs | 4.80.0 | litenvi-node 依赖（随 `file:` 依赖传入，不再直接 devDependency） | Apache-2.0 | https://github.com/streamich/memfs | 内存文件系统，复用真实数据层的文件读写与锁操作 |
| @sinonjs/fake-timers | 15.4.0 | litenvi-node 依赖（随 `file:` 依赖传入，不再直接 devDependency） | BSD-3-Clause | https://github.com/sinonjs/fake-timers | 独立时钟、定时器与清理核验 |

2026-10-08：核验本次新增的传递依赖 package.json，许可均为 Apache-2.0 / BSD-3-Clause / MIT / 0BSD，符合白名单。库通过 npm 引入，没有复制库源码。

2026-10-08：litenvi-node 抽为独立仓库后以 `file:../litenvi-node` 依赖引入（其源码不再存于本仓库）；memfs 与 @sinonjs/fake-timers 改为其依赖传递引入，License 均在白名单内。

用户已指定不依赖 Playwright：已删除本轮加入的 Playwright 项目依赖与浏览器测试配置。

## 2026-10-13 覆盖率准备阶段

以下精确版本已通过 npm devDependency 引入；许可及来源从已安装包的 package.json 核验。

| 库名 | 版本 | 引入方式 | License | 仓库地址 | 用途 |
| --- | --- | --- | --- | --- | --- |
| @babel/parser | 7.28.5 | npm devDependency | MIT | https://github.com/babel/babel | 完整函数内容基线与范围识别 |
| @babel/core | 7.11.6 | npm devDependency（精确固定兼容的工具依赖） | MIT | https://github.com/babel/babel | 与 Istanbul 4.0.3 的声明依赖范围兼容，避免新增非白名单数据许可 |
| istanbul-lib-instrument | 4.0.3 | npm devDependency | BSD-3-Clause | https://github.com/istanbuljs/istanbuljs | 完整 ESM / VM / 子进程源码探针 |
| istanbul-lib-coverage | 3.2.2 | npm devDependency | BSD-3-Clause | https://github.com/istanbuljs/istanbuljs | 官方覆盖映射及计数合并 |
| istanbul-lib-report | 3.0.1 | npm devDependency | BSD-3-Clause | https://github.com/istanbuljs/istanbuljs | 后续官方报告上下文（尚未接入产品） |
| istanbul-reports | 3.2.0 | npm devDependency | BSD-3-Clause | https://github.com/istanbuljs/istanbuljs | 后续 HTML / JSON 报告（尚未接入产品） |

未复制第三方库源码，未修改相邻 litenvi-node 仓库。V8 转换方案不能直接代替本轮 Istanbul 分支映射，试验依赖已移除。源码探针通过公开加载边界装配；当前验证环境为 Node.js 24.19.0，不把旧 Node 的缺能力显示为成功。

传递许可复核发现 Istanbul 6.0.3 的依赖链会新增 caniuse-lite（CC-BY-4.0），不在本项目白名单内，因此移除了该组合。最终改用 Istanbul 4.0.3 + @babel/core 7.11.6，后者满足前者声明的 ^7.7.5 范围。最终新增的 39 个包从磁盘 package.json 逐一核验，许可仅为 MIT / ISC / BSD-3-Clause；完整清单在本 run 下 dependency-licenses.json。不得把试验时安装过的非白名单版本写成最终采用版本。
