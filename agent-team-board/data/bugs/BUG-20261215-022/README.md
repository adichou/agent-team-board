# BUG-20261215-022 .codex-plugin/plugin.json 版本 2.0.0 落后于 package.json 2.0.1，SC-NPM-02 版本一致性用例红灯

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-15T15:59:35.222Z

## 现象

现象：node --test scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs 的 SC-NPM-02 断言 .codex-plugin/plugin.json 与 npm 包版本一致，实得 plugin.json=2.0.0、package.json=2.0.1，用例红灯。复现：在 dev 分支单跑该文件即可复现（与本单改动无关，开发 REQ-20261215-003 全目录兜底时发现）。预期：两份清单版本一致（发布写回或手工同步后用例转绿）。

## 复现步骤

1.

## 期望行为
