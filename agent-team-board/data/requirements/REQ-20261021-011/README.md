# REQ-20261021-011 条目过程证据改为套件内断言并清理既有归档

- 状态：submitted（待人工接受）
- 创建：2026-10-21T15:17:01.589Z

## 描述

执行留痕 txt、coverage/execution/case-catalog 等过程证据 json 不再归档进条目目录:判断固化为测试套件内断言与退出码,覆盖率改为套件内自证用例(插桩执行后断言变更范围分支覆盖 100%),过程输出仅留本地临时目录。同步调整 AGENTS.md 证据条款、atb-test-writing skill 证据要求与 test-report 模板;一次性删除条目目录内既有过程证据文件(人工材料 ui-demo.html、attachments 截图、四件套 md、licenses.md、草稿/叙事 md、探针脚本 mjs 保留)。

## 验收标准

- [ ] 规约变更：AGENTS.md 证据条款（「报告列明报告位置」等）、atb-test-writing skill 证据要求、test-report 模板改为「套件内断言 + 退出码」口径；执行留痕 txt 与 coverage/execution/case-catalog 等过程 json 不再写入条目目录。
- [ ] 覆盖率自证：新增套件内自证用例——插桩执行变更范围后直接断言分支覆盖 100%（含源码 SHA-256 一致性校验），不满足即 npm test 红；coverage.json 等降级为本地临时目录调试输出。
- [ ] 一次性清理：条目目录内既有过程证据删除（本轮已删未跟踪 112 个 txt/json 与已提交 14 个 json；历史 test-report 中对已删文件的引用保留为历史记载，不追溯改写）。
- [ ] 保留边界：人工材料（ui-demo.html、attachments 截图）、四件套 md、licenses.md、草稿/叙事 md（draft-*、*-history.md、deep-test-report.md、action-*.md）、探针脚本（evidence/*.mjs）不在清理范围。
