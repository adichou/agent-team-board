# BUG-20261216-007 全量测试红灯：SC-BUILD-PUBLISH-03 仍按旧 DOM 断言检查中「#bldRelGo 禁用」，BUG-20261215-009 改掉占位按钮 id 后元素不存在

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-16T03:05:35.906Z

## 现象

【现象】SC-BUILD-PUBLISH-03 检查在途防重与关闭保护（scripts/tests/ui/build/build-publish.test.mjs:111）失败于 121 行：等待 #bldRelGo 禁用 5 秒超时，Playwright 报 element(s) not found。同用例 120 行「取消按钮禁用」通过，说明检查在途的产品保护（禁关闭、防重复创建）仍在，坏的只是用旧元素 id 定位确认按钮这一步。2026-12-16 run-20261216-1100 全量（日志 agent-team-board/runtime/dispatch/fulltest-2026-12-16T02-55-08-076Z.log，日志行 4924）重跑 2 轮仍失败。【复现】node --test scripts/tests/ui/build/build-publish.test.mjs（SC-BUILD-PUBLISH-03）。【原因】已定位，来源 BUG-20261215-009：该单修复提交 cdeb11ccb（2026-12-16 08:10 落 dev）为避免调用方按可见等待 #bldRelGo 命中「正在检查」过渡态，把检查中占位按钮改为不复用主按钮 id（scripts/web/build.js checking 分支注释明说此意图），未同步更新本用例。该红灯在 REQ-20261215-001 合回之前就已在 dev 存在：fulltest-2026-12-16T00-34-45-423Z.log（被测提交 6c4e4e674，经 git merge-base 核实包含 cdeb11ccb，即 BUG-20261215-009 合回后的那轮 dev 全量）已失败且错误逐字相同，更早的 12-15 10:12 与 23:05 两轮全量为通过；REQ-20261215-001 的改动只涉 scripts/lib 定时与合回收尾，不涉发布 UI，与本红灯无关（此前 dev 已存在，非该单引入）。详细诊断见 agent-team-board/runtime/dispatch/fulltest-diagnosis-2026-12-16.md。【期望】按 BUG-20261215-009 后的 DOM 修订本用例断言：保留「取消按钮禁用」与「请求只创建一次」，把「#bldRelGo 禁用」改为「检查中过渡按钮禁用」（按 class 或「发布检查中…」文本定位），保留「放行后进入确认态」。只改这一个测试文件，不改 scripts/web 业务代码。一个需人工知晓的小口径：老验收（REQ-20261025-001 时代）写「检查在途禁用关闭与确认按钮」，新实现是检查中不渲染确认入口、只有禁用占位按钮，防关闭与防重复创建未变；默认按实现注释口径改用例即可，若人工认为检查中必须保留「确认按钮（禁用）」的可见形态则属产品取舍、需另行定夺。scripts/tests 在 dev 受认领锁保护，需人工接受并移入计划后认领、在独立工作区修改。

## 复现步骤

1.

## 期望行为
