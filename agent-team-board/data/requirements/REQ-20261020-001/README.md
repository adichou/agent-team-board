# REQ-20261020-001 Playwright 无头浏览器结合 litenvi-node 验证官网仓库设置

- 状态：submitted（待人工接受）
- 创建：2026-10-20T08:34:16.414Z

## 描述

在 scripts/tests/subcutaneous.test.mjs 新增聚合入口，scripts/tests/subcutaneous/ 内编写官网仓库设置初始化查看、修改保存两个用例；从真实浏览器界面进入，HTTP 请求桥接 litenvi-node 真实服务端，初始数据及文件/Git 使用内存环境，禁止替换业务方法或手写成功回包。按场景、输入、预期、稳定 ID、单号和生产方法路径记录；执行测试和覆盖率核验。

## 验收标准

- [x] `node scripts/tests/subcutaneous.test.mjs` 自动发现并执行子目录测试；`npm test` 包含该入口。
- [x] SC-HOMEPAGE-01：从真实页面点击设置，读取预置配置并核对展示、可用状态和零写入。
- [x] SC-HOMEPAGE-02：通过真实表单修改保存，核对请求、归一、修订、其他配置保留及刷新回读。
- [x] 使用 Playwright 无头 Chromium 和 litenvi-node；成功响应由完整生产服务端生成，文件和 Git 使用内存环境。
- [x] 原生网络封锁、浏览器请求全量拦截、Service Worker 禁用；未知请求失败并留痕，结束回收所有资源。
- [x] 用例含稳定编号、场景、输入、预期、单号和生产方法路径；提交实测结果与覆盖率报告。

## 生产方法关联

无 Action 方法新增或调整。本需求复用既有界面，新增测试和环境桥接，不增加产品界面。

| 方法路径 | 关联用例 |
| --- | --- |
| scripts/web/actions/app.mjs：setView | SC-HOMEPAGE-01、02 |
| scripts/web/app.js：homepageSettingsHtml、bindHomepageSettings、renderHomepageSettingsStatus | SC-HOMEPAGE-01、02 |
| scripts/web/actions/homepageRepo.mjs：load、save、getStatus | SC-HOMEPAGE-01、02 |
| scripts/lib/build-publish-api.mjs：buildPublishApi | SC-HOMEPAGE-01、02 |
| scripts/lib/build-publish-store.mjs：validateRepo、saveConfig、saveProductId | SC-HOMEPAGE-02 |
