# BUG-20261218-006 release-diff 用例 SC-01 与 BUG-20261217-024 的配置归类口径冲突

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-18T01:22:42.170Z

## 现象

## 现象
dev 分支并入 fix-timer 后，scripts/tests/ui/build/release-diff-bug-20261216-018.test.mjs 的 SC-01「插件清单改动经手动补充列入配置变更」持续红灯。实测报错：插件清单不得再默认归类（REQ-20261216-018 SPEC-09），实得 config 列表里出现 .codex-plugin/plugin.json 与 .zcode-plugin/plugin.json。

## 原因
同一条用例有两种期望撞在一起：BUG-20261217-004（基于 dev 拉出、已合入 dev，随后并入 fix-timer）修订后的版本要求插件清单不再默认归入配置文件；而 fix-timer 上后来合回的 BUG-20261217-024 定下「配置文件按扩展名判定、任意目录都算」，.json 的插件清单因此进入配置分组。按 BUG-20261217-024 已确认的人工答复（2026-12-18），现行行为是预期的，过期的是 004 版本的用例期望。

## 复现步骤
在 fix-timer 主工作区执行：node --test scripts/tests/ui/build/release-diff-bug-20261216-018.test.mjs

## 期望行为
按 BUG-20261217-024 的口径校准该用例的期望：插件清单（.json）进入配置分组属于预期，同时保留「手动补充后列入配置变更」的原有断言意图，不放松其他断言；修订依据写入条目 test-cases.md。校准后该文件 3 条用例全部通过，全量测试不再因它报红。

## 复现步骤

1.

## 期望行为
