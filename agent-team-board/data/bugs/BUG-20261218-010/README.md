# BUG-20261218-010 BUG-20261217-004 合回后 release-diff SC-01 与 BUG-20261217-024 的配置归类口径冲突

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-18T01:29:18.852Z

## 现象

## 现象
dev 并入 fix-timer 后，scripts/tests/ui/build/release-diff-bug-20261216-018.test.mjs 的 SC-01「插件清单改动经手动补充列入配置变更」失败：断言「插件清单不得再默认归类（REQ-20261216-018 SPEC-09）」，实得 .codex-plugin/plugin.json 与 .zcode-plugin/plugin.json 已进入 config 分组。

## 原因
同一文件有两个先后口径：dev 上 BUG-20261217-004 修订的版本要求插件清单不默认归类；fix-timer 上后来合回的 BUG-20261217-024 定下配置文件按扩展名判定、与目录无关（人工确认），.json 清单因此归入配置。合并时两边都保留，用例期望停在了旧口径。

## 期望行为
按 BUG-20261217-024 的已确认口径校准该用例：插件清单文件进入 config 分组属正确行为；SPEC-09「不按旧路径白名单归类」的意图通过其余非配置扩展名路径不归类的断言继续守护。

## 验收
- 该用例转绿；release-diff 其余用例与 npm run lint 保持通过。
- 只校准这一条用例的期望，不改生产代码、lint 规则与 eslint 配置。

## 复现步骤

1.

## 期望行为
