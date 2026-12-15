# BUG-20261216-001 插件清单版本与 package.json 不同步，plugin-publish 版本一致守护用例在 dev 报红

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-15T17:33:50.854Z

## 现象

问题现象：在 dev 分支运行 node --test scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs，SC-NPM-02（包入口存在且各清单版本一致）失败：.codex-plugin/plugin.json 版本 2.0.0 与 npm 包（package.json）版本 2.0.1 不一致（.zcode-plugin 同为 2.0.0）。复现步骤：在 dev 分支仓库根执行上述单测命令。预期行为：三份清单（package.json、.zcode-plugin/plugin.json、.codex-plugin/plugin.json）版本一致，守护用例全绿。

## 复现步骤

1.

## 期望行为
