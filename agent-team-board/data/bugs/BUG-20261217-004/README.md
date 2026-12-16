# BUG-20261217-004 REQ-20261216-018 识别规则改版后 4 处既有用例断言过期红灯

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-16T20:17:01.078Z

## 现象

全量测试持续红灯：release-diff-bug-20261216-018 SC-01/SC-02/SC-03（旧白名单断言：配置/产品文档/接口变更应列入对应文档清单，实得空列表）与 release-diff-layout-req-20261216-016 SC-01（四类变更应列 4 文件实得 3）。引入来源：REQ-20261216-018 已确认的 SPEC-09 删除写死路径表、commands/ 不再默认归类、无 package.json/Package.swift 项目三类只列手动添加；相关条目（BUG-20261216-018、REQ-20261216-016）已 merged 不可交回分析，需新单修订断言到新口径。证据：agent-team-board/runtime/dispatch/fulltest-2026-12-16T20-13-03-977Z-disposition.md

## 复现步骤

1.

## 期望行为
