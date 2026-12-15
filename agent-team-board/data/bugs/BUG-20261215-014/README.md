# BUG-20261215-014 SC-NPM-02 红灯：发布写回版本号不覆盖三宿主清单，清单 2.0.0 与 npm 包 2.0.1 不一致

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-15T06:34:33.978Z

## 现象

dev 全量测试（提交 8ce5eb51，2324 例失败 1 例）失败用例 SC-NPM-02「包入口存在且各清单版本一致」（scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs，单测可复现）：断言 .codex-plugin/plugin.json 版本必须等于 npm 包版本，实际 2.0.0 !== 2.0.1；.zcode-plugin/.claude-plugin 清单同为 2.0.0。原因：发布动作清单「写回版本号并提交」（REQ-20261212-005，scripts/lib/build-publish.mjs f_writeBackVersions）只写回 package.json 与 package-lock.json，不覆盖三个宿主清单；BLD-20261211-001 写回 2.0.1 并置为已发布后清单滞后。建议修法：(a) 最小修复——把三个宿主 plugin.json 版本对齐到 2.0.1；(b) 根因——发布写回步骤扩展为同时写回三个宿主清单（否则每次版本发布都会复现），建议人工确认 (b) 是否并入本单或另立条目。

## 复现步骤

1.

## 期望行为
