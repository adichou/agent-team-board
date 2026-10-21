# 测试用例 — REQ-20261020-001

| 编号 | 场景 | 输入 | 预期 |
| --- | --- | --- | --- |
| SC-HOMEPAGE-01 | 初始化查看 | 独立内存项目、预置官网配置与 Git，真实页面点击设置 | 官网说明及初始字段正确；表单可用、无错误；真实 GET 绑定项目；不保存、不改文件 |
| SC-HOMEPAGE-02 | 修改保存 | 独立初始环境；填写带空格的新目录和 id；点击保存、刷新 | 一次真实 POST；服务端 Git 校验、归一与持久化正确；修订 +1、其他映射保留；刷新真实 GET 后仍显示新值 |
| SC-BRIDGE-01 | 环境桥接拒绝越界 | 不同源请求 | 分派前中止、审计留痕，不回退宿主网络 |

两个业务用例位于 scripts/tests/subcutaneous/homepage-repository.test.mjs；桥接边界用例位于 scripts/tests/subcutaneous-bridge-req-20261020-001.test.mjs。每例按场景、输入、预期、单号和方法路径记录。

## 执行

1. `npm ci`
2. `npx playwright install chromium`
3. `node scripts/tests/subcutaneous.test.mjs`
4. 单独执行：`node --experimental-vm-modules --test scripts/tests/subcutaneous/homepage-repository.test.mjs`
5. 全量：`npm test`

若本机已有 Chrome，可用 `ATB_BROWSER_CHANNEL=chrome node scripts/tests/subcutaneous.test.mjs`，无需下载配套 Chromium。该选项只选择浏览器发行通道，始终使用无头模式；不设置时使用 Playwright 配套 Chromium。

Playwright 1.64.1 要求 Node >=20；全仓既有 testing-probes.cjs 覆盖率探针要求支持 registerHooks，本轮全量与覆盖率使用 Node 24.22.0。
