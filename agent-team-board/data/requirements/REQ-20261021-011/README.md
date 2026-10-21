# REQ-20261021-011 条目过程证据改为套件内断言并清理既有归档

- 状态：submitted（待人工接受）
- 创建：2026-10-21T15:17:01.589Z

## 描述

执行留痕 txt、coverage/execution/case-catalog 等过程证据 json 不再归档进条目目录:判断固化为测试套件内断言与退出码,覆盖率改为套件内自证用例(插桩执行后断言变更范围分支覆盖 100%),过程输出仅留本地临时目录。同步调整 AGENTS.md 证据条款、atb-test-writing skill 证据要求与 test-report 模板;一次性删除条目目录内既有过程证据文件(人工材料 ui-demo.html、attachments 截图、四件套 md、licenses.md、草稿/叙事 md、探针脚本 mjs 保留)。

## 验收标准

- [ ] （待补充）
