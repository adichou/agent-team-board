# 设计 — BUG-20261031-001 项目预检覆盖率测试插桩写穿真实源码

## 引入来源（源单）

- BUG-20261026-001：提交 fa4d0ea 引入项目预检覆盖率测试，其中 seed 向源码绝对路径写入插桩结果。已通过 `atb show` 核验条目存在。
- BUG-20261026-003：构建快照覆盖率测试使用相同方式写入 app.js；已通过 `atb list --type bug --json` 核验条目存在。
- 这些写法原本依赖旧环境的内存文件系统。当前工作区未提交的 lite 迁移将真实仓库根配置为 `exclude`，令相同写入变为真实磁盘写入；迁移自身的归属单号未定位，不虚构来源。

## 根因分析

`blackbox/utils.mjs` 调用的 bootAtbProcessEnvironment 已转入 lite 引擎。lite-fs 的 exclude 是整目录读写透传，并非只允许读取。seed 内的 `fs.writeFileSync(sourceFile, instrumented)` 因而直接覆盖生产源码。

旧资源复制入口也会在真实仓库路径写回静态资源；新版 lite-board 直接读取静态文件，不再需要复制。两个回归必须脱离旧装配入口。

用户提供的 `/tmp/app.mjs.instrumented-backup` 与对 HEAD 源码在内存中连续插桩两次的结果逐字节一致，差异为 +185/-2378；两条 SHA 分别对应原始源码及第一次插桩结果。

## 方案

1. 项目预检改用 blackbox/lite-board.mjs，注册表种子使用其导出的 REGISTRY_FILE；构建快照改用 lite-build-util.mjs。
2. 新增 browser-module-resources.mjs，仅用 Playwright page.route / route.fulfill 提供内存 JavaScript 响应；路径匹配忽略查询参数。
3. 使用现有 setup 钩子，在页面导航前安装响应；先向当前用例登记精确 unroute 清理，再安装路由，覆盖装配失败路径。
4. 两个业务用例删除源码写入；源文本只读、插桩只驻内存；保留原有覆盖率断言，并增加 t.after 源码 SHA 校验。
5. 新增独立回归验证目标资源、非目标资源、多资源、查询参数、正常收口、用例异常和装配失败；对新增辅助文件完整插桩并自证全部函数及分支。

开源选型：复用已安装的 Playwright 路由 API 与 Istanbul 插桩，不新增依赖，不复制库源码。新增代码仅为本仓库现有夹具的资源生命周期装配。

## 实施与验证

- 当前分支 subcutaneous-refact，按 AGENTS.md 特性分支免锁例外开始实施。用户人工接受并移入计划后认领成功，owner 为 codex-module-resources。
- 认领前仅暂存本单四个文件至临时目录并恢复其原始基线，认领后还原本单改动，使收口按认领快照归因；未改变其他任务的工作区改动。
- 新增回归首次退出 1（资源辅助模块尚未实现），实现后全部通过。
- 项目预检单跑通过，submitProjInit 实测 10/10 分支；构建快照单跑通过，监听器实际执行且无条件分支。
- 资源辅助模块 4/4 函数已执行，无条件分支；正常、失败及装配失败清理均通过，SHA 一致。
- npm test 全量执行完毕，退出 1：453 个根测试文件，失败 17；浏览器黑盒 199/199 通过。本单三个套件均通过；生产 app.mjs/app.js 无差异。失败明细见 test-report.md。
- 因全量未绿声明 hold；2026-10-31 人工在看板答复「先注明失败，然后 report 收口」并复工。本轮按此明确决定保留全部失败清单，执行 report；不扩大修复其他迁移问题，不宣称全量通过。
- 复工后以同一 owner 重新认领，系统保留 05:46 UTC 的最早归因快照。本轮三个专项再次通过，共 7/7，submitProjInit 仍为 10/10 分支；复核 app.mjs/app.js 均无差异。
- 收口前快照差集仅包含本单 4 个测试/辅助文件与 4 个工程文档，dirtyTouched 为空，暂存区为空；其他迁移改动不归入本单。

## 风险与边界

- 未修改 lite-fs 全局 exclude 语义，也未修改已有混合改动的 lite-board/web-actions 夹具。
- 资源覆盖仅作用于当前测试浏览器页面，由当前用例收口移除；不涉及生产服务行为。
- 保留当前工作区其他任务的修改，不手工 git commit、不 push、不置 done。
