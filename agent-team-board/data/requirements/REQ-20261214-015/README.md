# REQ-20261214-015 统一 ATB 命令行测试命名并重新启用入口覆盖检查

- 状态：submitted（待人工接受）
- 创建：2026-12-14T15:39:53.356Z

## 描述

ATB 的命令行入口在 `package.json` 中声明为 `"atb": "bin/atb"`。依赖 atb-eslint-plugin 的 REQ-20261214-003 发布后，升级插件并启用 `atb/no-missing-bin-tests`，让 lint 能发现入口覆盖缺失。

## 规格清单

1. 将 `scripts/tests/bin/` 下的现有测试文件迁移为 `atb-<非空后缀>-test.mjs`，例如 `atb-cli-bin-req-20261116-001-test.mjs`。保留目录分区、原用例行为和单号，更新指向旧文件名的有效引用。
2. 更新测试发现配置，让 `npm test` 和 `npm run test:coverage` 发现迁移后的 bin 测试，并继续发现其他分区现有的 `*.test.mjs` 测试。
3. 使用插件的新命名模式启用覆盖检查，确保至少一个匹配的测试实际驱动 `bin/atb` 或执行清单声明的 `atb` 命令。

验收时确认 bin 测试全部符合命名，两条测试命令都能发现迁移后的文件，并验证 `npm run lint` 和迁移后的 bin 测试通过。

## 验收标准

- [ ] （待补充）
