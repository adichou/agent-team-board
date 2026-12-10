# 测试报告 — BUG-20261129-003 别的条目在 dev 上删除了本单登记过的用例文件后，上报能过但合回前验证报「无法运行关联用例」，收口被挂起待人工确认

- 时间：2026-11-29T08:04:00.159Z
- 执行者：zcode-batch-149-1
- 测试框架：Node.js Test Runner
- 覆盖率：未统计

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261129-003
- 上报时工作区 HEAD：09a745b961151e409719ba245a390ece79930f06

登记用例所在文件被 dev 上别的提交删除时，合回前验证不再笼统报「无法运行关联用例 …：未找到文件」并挂起，而是不合回并点名被删文件、登记的方法与删除提交，提示执行 atb return-analysis <单号> 修订用例登记；完整原因随工作区记录保存，合回后复验共用同一判定。路径写错、方法改名、本单自己删文件的行为不变。引入来源：REQ-20261127-002。npm run lint 退出 0；本单 5/5 通过。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率统一以「npm run test:coverage」
（node --test --experimental-test-coverage）内置报告为准，仅作报告不设套件内自证门槛；
过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-11-29T08:04:18.189Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261129-003 · 09a745b961151e409719ba245a390ece79930f06 · `npm run lint` · 通过（退出码 0）
- 2026-11-29T08:04:26.512Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261129-003 · 09a745b961151e409719ba245a390ece79930f06 · `node --test --test-name-pattern ^(?:SC-01 登记文件被 dev 删除时拦下合回并给出交回分析的指引|SC-02 多个登记文件被 dev 删除时短原因列得下的逐条列出、完整原因列全)$ scripts/tests/bin/agent/deleted-case-file-bug-20261129-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 登记文件被 dev 删除时拦下合回并给出交回分析的指引
ok 2 - SC-02 多个登记文件被 dev 删除时短原因列得下的逐条列出、完整原因列全
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-11-29T08:04:27.073Z · /Users/adichou/Documents/src/agent-team-board · 7b0d0ebed19e842290763d80196322ea0a8487dd · `node --test --test-name-pattern ^(?:SC-01 登记文件被 dev 删除时拦下合回并给出交回分析的指引|SC-02 多个登记文件被 dev 删除时短原因列得下的逐条列出、完整原因列全)$ scripts/tests/bin/agent/deleted-case-file-bug-20261129-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 登记文件被 dev 删除时拦下合回并给出交回分析的指引
ok 2 - SC-02 多个登记文件被 dev 删除时短原因列得下的逐条列出、完整原因列全
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261129-003/1795939458125-908e37bb`。
