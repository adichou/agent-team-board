# 测试报告 — REQ-20261021-009 合并黑盒报告器与聚合入口

- 时间：2026-10-21T18:41:02.987Z
- 执行者：zcode-batch-110-009
- 测试框架：node:test（node --test 子进程 + Playwright chromium）
- 覆盖率：100%

## 总结

报告器默认导出与 readSummary/formatSummary 合并进 blackbox.test.mjs，删除独立 reporter.mjs；realpathSync 区分直接执行与导入，导入不启动聚合；末行英文统计、递归发现、真实官方事件与失败退出语义保留。定向 5 用例（BB-REPORTER-01、SC-SUMMARY-01/02/03、BB-GROUPS-01）全绿；黑盒全量重跑 95/95 通过、退出码 0（归档时 2 例既有失败已由对应 BUG 条目修复）。覆盖率分支 10/10、函数 12/12，证据见 coverage/blackbox-reporter-20261021。

## 变更

默认报告器、readSummary 和 formatSummary 合并到 `scripts/tests/blackbox.test.mjs`，独立 `blackbox/reporter.mjs` 删除。Node 子运行器以该入口自身作为 test-reporter；统计合同改从统一入口导入，临时用例集不再复制额外报告器文件。

只有直接执行入口时才加载网络守卫、启动聚合和注册末行统计。入口判断比较真实路径（realpathSync 规范化 argv，兼容 macOS `/var` 与 `/private/var` 符号链接）。作为报告器或工具模块导入时不启动聚合，不注册网络替身或统计输出。

## 定向验证

新导入合同先红：旧入口的静态装配依赖使独立副本无法仅作为模块导入；合并后跑绿。回归同时发现直接执行的符号链接路径判断问题，规范化 argv 后通过原有入口合同。

- BB-REPORTER-01：将统一文件复制到没有业务目录或项目依赖的临时位置，内联模块成功导入，只输出导出清单；确认独立 reporter 文件不存在。
- SC-SUMMARY-01/02/03：真实 Node 事件的成功、失败、取消、跳过、待办、伪造日志、缺失摘要、空目录和入口退出码全部保留。
- BB-GROUPS-01：递归发现与成功、失败统计保持，不依赖独立报告器。

共 5 例通过。注意：上述合同测试需按 `npm test`（run-all 逐文件 `node <file>`）方式执行；在外层 `node --test` 下运行会向子进程透传 `NODE_TEST_CONTEXT`，导致 SC-SUMMARY-01/02 误报 unavailable（运行方式干扰，非代码回归，入口自身对子 `node --test` 已删除该变量）。

本轮（2026-10-22 run-20261022-443）按 run-all 方式复验上述 5 用例全部通过，输出归档于 [targeted-tests.txt](../../runtime/dispatch/runs/run-20261022-443/targeted-tests.txt)。

## 覆盖率

实测统一入口、统计合同、分组合同与新导入合同四个完整文件：分支 10/10（100%），函数 12/12（100%）；行 123/124，语句 128/129。唯一未覆盖语句为入口正常返回后的退出码赋值；原样入口副本已验证正常成功与失败，实际入口探针覆盖子运行器提前退出路径。未宣称行或语句全覆盖。

覆盖直接执行、普通导入、无 argv 的内联导入和 Node 报告器加载。探针合并检查完整源码映射，归档时验证四个文件的 SHA-256。详见 `coverage/blackbox-reporter-20261021/` 下 coverage.json、coverage-probes.json 与 `html/index.html`。

## 全量回归

初次归档：`ATB_BROWSER_CHANNEL=chrome npm exec --yes --package=node@24 -- npm test` 437 个测试文件，436 通过、1 失败（blackbox.test.mjs）。黑盒集两轮均完整执行 95 例，93 通过、2 失败（既有 SC-REQ-DETAIL-07 / BUG-20261021-002 与 SC-REQ-LIST-04 / BUG-20261021-001 相关业务缺陷，与本条目改动无关）；完整记录见 `coverage/blackbox-reporter-20261021/` 下 full-execution-output.txt 与 execution.json。

本轮复验（2026-10-22）：`ATB_BROWSER_CHANNEL=chrome npm exec --yes --package=node@24 -- node scripts/tests/blackbox.test.mjs` 完整执行 95 例全部通过，`Blackbox summary: total=95 passed=95 failed=0 cancelled=0 skipped=0 todo=0 duration=78.03s`，退出码 0——归档时的 2 例既有失败已由对应 BUG 条目修复。输出归档于 [full-blackbox-rerun.txt](../../runtime/dispatch/runs/run-20261022-443/full-blackbox-rerun.txt)。

合并后的报告器正常加载、汇总并返回执行状态。条目待人工确认完成；未代替人工接受需求或确认完成状态。
