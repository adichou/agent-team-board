# 测试用例 — REQ-20261021-011 条目过程证据改为套件内断言并清理既有归档

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。
> 用例文件：`scripts/tests/coverage-selfverify-req-20261021-011.test.mjs`（套件内自证基建 `scripts/tests/lib/selfverify-hook.mjs` 仅做目标源码插桩，不含业务断言）。

| # | 用例 | 优先级 | 结果 |
| -- | ---- | ------ | ---- |
| EV-01 规约静态合同：AGENTS.md / AGENTS_en.md 证据条款改为「套件内断言 + 退出码」口径（旧「报告列明变更范围、分支总数、已覆盖分支数及报告位置」句式消失）；atb-test-writing skill 两副本（.trae / .codex）同步含新证据口径且内容一致 | 高 | 通过（先红后绿） |
| EV-02 test-report 模板：`core.report()` 在临时项目生成的 test-report.md 明细口径为「套件内断言 + 退出码」，不再出现「可粘贴命令输出」，且执行留痕/过程 json 不落条目目录 | 高 | 通过（先红后绿） |
| EV-03 归档清理：`agent-team-board/data/{requirements,bugs}` 全树不再有执行留痕 `*.txt` 与过程证据 json（`attachments/` 内用户附件除外） | 高 | 通过（先红后绿；REQ-007 4 个 + REQ-008 6 个已删） |
| EV-04 保留边界：ui-demo.html、attachments 截图、四件套 md、licenses.md、草稿/叙事 md（draft-*、*-history.md、deep-test-report.md、action-*.md）、evidence/*.mjs 探针脚本均保留（以现存实例锚定） | 高 | 通过（锚点修正为本单 README.md 后绿） |
| EV-05 覆盖率自证：以模块钩子对变更范围 `scripts/lib/core.mjs` 插桩后在本进程真实执行 `report()` 全分支场景（正常/缺省参数/空串覆盖率/非法覆盖率三态/非 in-progress 拒绝/run 三态），断言探针 SHA-256 与当前源码一致、变更函数分支覆盖 100%，不满足即本用例红 | 高 | 通过（变更范围分支 35/35、函数全执行；敏感性实证：缺省参数分支未执行时 34/35 红） |
| EV-05a 场景矩阵（EV-05 的驱动用例）：`report()` 缺省参数、`run` 不带 runId、空串覆盖率、NaN/负数/超百覆盖率拒绝、非 in-progress 拒绝 | 高 | 通过 |
| EV-06 场景夹具清理：临时项目（含 git 沙盒）整体移除 | 高 | 通过 |

跑红口径：EV-01～EV-04 在规约/模板/清理落地前为红；EV-05 在模板实现后、场景矩阵不全时为红（开发中用删场景方式人工验证敏感性），实现齐备后全绿。
实际记录：EV-01/02/03 首跑红；EV-04 首跑红系锚点误选尚不存在的本单 test-report（改锚 README.md）；EV-05 曾红于缺省参数分支 34/35，补 no-arg 调用后绿。
