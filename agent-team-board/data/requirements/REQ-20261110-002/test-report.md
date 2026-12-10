# 测试报告 — REQ-20261110-002 「待人工确认」的地方运行测试不要运行全量测试，只运行所涉及的用例即可

- 时间：2026-11-24T14:45:06.736Z
- 执行者：zcode-batch-135-3
- 测试框架：node:test + Playwright 浏览器黑盒用例（litenvi-node lite 链）+ ESLint
- 覆盖率：未统计

## 总结

### 做了什么
任务页「待人工确认」里的测试复验（「重新核验」和「确认并继续」）不再运行项目全量 npm test，只运行本单涉及的测试用例：直接执行 `node --test <涉及用例文件…>`。本单没有涉及用例时（例如纯文档改动）不运行任何测试，账本如实记为跳过，原因写「本单无涉及测试用例，按声明的文件范围核验」，不阻断核验与确认。确认面板的布局和按钮没有变化，只是「测试输出」里显示的命令从 npm test 变成实际执行的命令。

涉及用例怎么算：git 历史里提交消息含本单编号的提交改过的文件，加上仍留在工作区的本单候选路径和挂起账面（pendingManual、heldGroups.test），合并去重，只保留 scripts/tests/ 下的文件。测试失败时的拦截文案、超时、进程整组终止、幂等与过期写回守卫都没有改。

改动文件：scripts/lib/git-flow.mjs（新增只读查询 i_itemTouchedPaths）、scripts/lib/confirm-store.mjs（涉及用例计算、执行器、两处接线）、scripts/server.mjs（把文件列表传给执行器）。没有改任何用例、lint 规则或配置，没有新增依赖。

### 实施取舍（规格没有写明，请复核）
1. 已经被改名或删除的测试文件不参与运行。原因：node --test 找不到文件会以退出码 1 结束，照带会让这一单的确认永远无法通过。
2. 提交消息按全文匹配单号（主题或正文），与现有「git 历史已含该单号」的判断口径一致。

### 验证
lint：`npm run lint` 改前、改后均退出 0。

本单关联用例（改前 → 改后）：
- confirm-scoped-tests-req-20261110-002.test.mjs：4 例，0 通过 → 4 通过
- confirms.test.mjs：31 例，28 通过 → 30 通过（SC-CONFIRM-19、SC-CONFIRM-33 转绿）
- verify-async.test.mjs：2 例，2 通过 → 2 通过
- confirm-multi-instance.test.mjs：13 例，13 通过 → 13 通过
- 另外跑了同样会触发确认流程的 batch-autocommit（9 例）、batch-staged-delete（3 例）、confirm-runtime-traces（5 例），改后全部通过。

真实环境冒烟（仓库外的临时目录，非模拟）：通过、失败、无涉及用例跳过、超时后整组结束且没有残留进程，都符合预期。

没有测量覆盖率。

### 需要交回 AI 分析
scripts/tests/ui/tasks/verify-test-progress-req20261101-001.test.mjs（REQ-20261101-001 的 SC-PROG-01～04）改前 4 例通过，改后 4 例失败。这个文件按旧口径（npm test）编写，和本单「只跑涉及用例、无涉及用例就跳过」的规格直接冲突，两边无法同时通过。test-cases.md 已把它列为「影响但未修订（跨条目）」，但当时的假设是本单先落地，实际 REQ-20261101-001 已先实施并提交。需要按本单口径修订它的装配（播种涉及用例、改用 node --test 替身、调整命令断言）。按规则本单没有改这个文件。

### 其他说明
- SC-CONFIRM-11 改前、改后都以同一条断言失败，是工作区既有问题，与本单无关。
- 本单 8 个既有用例的装配修订位于开始前就已有改动的三个共享测试文件（confirms / verify-async / confirm-multi-instance），本单没有碰它们，这些修订仍留在工作区，不随本次收口提交。
- 本单黑盒用例文件 confirm-scoped-tests-req-20261110-002.test.mjs 此前已入库（0a3d64d8，挂在 REQ-20261101-001 的补交提交下），所以本次收口不会有本单的 test 组提交。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率统一以「npm run test:coverage」
（node --test --experimental-test-coverage）内置报告为准，仅作报告不设套件内自证门槛；
过程输出仅留存本地临时目录调试）
