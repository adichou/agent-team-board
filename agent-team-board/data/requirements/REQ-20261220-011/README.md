# REQ-20261220-011 许可证文件名 LICENSE.md 改为 LICENSE（标准文件名，无 .md 扩展名）

- 状态：submitted（待人工接受）
- 创建：2026-12-20T11:28:53.548Z

## 描述

把根目录许可证文件 LICENSE.md 重命名为 LICENSE（开源项目惯用的标准文件名，npm / GitHub 自动识别）。该文件名在产品内是「保留名单文件类」的固定名（REQ-20260922-002 单文件类口径、发布文档流程、根第一层文档守卫豁免清单、npm 打包 files 清单等），需要全链路同步改名。仓库内引用 LICENSE.md 的位置：package.json files；scripts/lib/publish-flow.mjs（2 处 + 提示文案）、git-flow.mjs、release-stability.mjs、state-guard.mjs、server.mjs（文档保存白名单 file=LICENSE.md）；scripts/web/i18n.js 13 处、style.css 1 处；README / AGENTS 中英文 4 份文档各 1–2 处；skills/atb-req/closeout.md；约 21 个测试文件。另：是否兼容读取旧的 LICENSE.md（存量项目 / 旧版本已发布文档）待确认。

## 验收标准

- [ ] （待补充）
