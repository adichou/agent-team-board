# BUG-20261218-009 合回后 4 处红灯：lint 配置被归入配置变更、白名单路径断言过期、技能文档残留条目编号

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-18T01:29:18.384Z

## 现象

## 现象
dev 合回 fix-timer 后全量测试有 4 处红灯，修复已在主工作区完成并验证，但没有条目收纳，一直处于未提交状态：
1. release-diff-rules-req-20261216-018 SC-07：未声明 atb-lintest 的项目，.atb-lintest.yml / .swiftlint.yml 被归入配置变更。原因是 BUG-20261217-024 的共享扩展名清单把这两个文件无条件归为配置，违背 REQ-20261216-018 SPEC-04。
2. release-diff-rules-req-20261216-018 SC-13：仍断言 hooks/hooks.json、.claude-plugin/plugin.json 等旧白名单路径不归配置；按 BUG-20261217-023 / 024 已确认的口径（配置按扩展名判定、与目录无关），.json 文件进入配置分组是正确行为。
3. stack-support-doc-packaging-bug-20261217-006 SC-01 与 SC-PACK-01：随包技能文档正文含完整条目编号（atb-dev/core.md、atb-req/SKILL.md、atb-req/closeout.md）。

## 期望行为
1. release-inspect.mjs：共享扩展名规则为两个 lint 配置文件保留 SPEC-04 例外（项目声明 atb-lintest 时仍由 Swift 精确规则计入）。
2. SC-13 断言按已确认口径校准：.json 两个文件进配置分组；其余非配置扩展名路径不归类的主断言保留。
3. 三份技能文档去掉正文里的完整单号，改为不带单号的表述。

## 验收
- 上述 4 条用例转绿，npm run lint 0 错 0 警。
- 不改 lint 规则与 eslint 配置；除第 2 条外不改其他用例。
- 现场已在主工作区 fix-timer 上（release-inspect.mjs、release-diff-rules-req-20261216-018.test.mjs、三份技能文档），认领后可直接复用。

## 复现步骤

1.

## 期望行为
