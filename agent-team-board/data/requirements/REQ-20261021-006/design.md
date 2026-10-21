# 设计 — REQ-20261021-006

environment.mjs 增加具名重导出 openBrowserEnvironment，具体实现继续位于 playwright.mjs；依赖方向为 environment → playwright，无循环依赖。该实现只使用 Node 内置模块，Playwright 仍由调用方传入 browserType。

files.mjs 已在前一轮移除，本轮确认文件不存在，不删除资源复制回归测试。复制与路由函数保持内部可见。所有当前调用方与文档示例迁移为统一入口，历史测试报告保留当时接口描述。

原有环境方法、资源时序、浏览器生命周期和业务断言不变。本轮没有新增或修改生产函数体；新增导出语句不引入分支。回归通过统一入口覆盖现有浏览器适配器完整实现。

## 实施复核记录（2026-10-21，zcode-batch-110-10）

前轮会话在条目仍处 submitted 时完成了实施与文档，未走状态机；本轮认领后对 TDD 证据逐项复核：

- 跑红复核：`git show HEAD:environment.mjs` 临时载入库上一提交版本，`openBrowserEnvironment` 为 undefined（SC-ENV-01 必失败）；临时文件即删，未触碰用户工作区。
- 跑绿复核：`node --test scripts/tests/subcutaneous-environment-req-20261021-006.test.mjs` 1/1 通过。
- 库回归：node@24 下 litenvi-node 全量 6 个测试文件全部通过；本机 node v22.12.0 下 playwright.test.mjs 首用例失败（VM 内存路由行为版本差异），与本条目重导出改动无关，项目约定以 node@24 为准。
- 项目全量：node@24 `ATB_BROWSER_CHANNEL=chrome npm test` 共 439 个测试文件，首跑唯一失败 blackbox-utils-req-20261021-010.test.mjs 为瞬时偶发（重试通过）；前轮报告中的 subcutaneous.test.mjs 失败对应 BUG-20261021-001/002，已在本批次先行修复，本轮不再出现。
- 覆盖率归档复核：`coverage/environment-entry-20261021/coverage.json` 实测分支 47/47、函数 88/88、行 284/284、语句 349/351（99.43%），与报告一致；探针映射 mapsVerified。
