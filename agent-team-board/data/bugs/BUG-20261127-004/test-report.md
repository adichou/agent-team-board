# 测试报告 — BUG-20261127-004 「确认并继续」授权补交已入库却报「补交失败：summaryNote is not defined」并拒绝确认

- 时间：2026-11-28T06:33:29.403Z
- 执行者：zcode-batch-137-16
- 测试框架：node:test
- 覆盖率：未统计

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261127-004
- 上报时工作区 HEAD：19bb9355581d9050e626fb61c33591138fa46823

修复已在位（BUG-20261013-001 提交 089c56f7 给 i_supplementCommitForRun 签名补 summaryNote=null），本单实施=归因+回归验证：引入来源 REQ-20261125-005（提交 882e8bd6，atb list 核验）；未改业务代码。lint exit 0；本单新增 3 例（SC-B4-01~03）与承载 4 例（SC-CF-02~04）全绿；受影响 batch-autocommit 9/9、confirm-multi-instance 13/13 绿；confirms 30/31 仅既有无关红灯 SC-CONFIRM-11（范围外，待另单）。无红灯用例，分析轮 --no-red-tests 声明在案；完整输出见 runs/run-20261128-532/test-output.log

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率统一以「npm run test:coverage」
（node --test --experimental-test-coverage）内置报告为准，仅作报告不设套件内自证门槛；
过程输出仅留存本地临时目录调试）

### 验证命令与结果（litenvi 项目：lint + 本单关联用例，未运行全量）

实施工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261127-004`（分支 `atb/BUG-20261127-004`）。2026-11-28 两轮实测：上报前（停放现场 HEAD `b9c49ecf`）与上报时合并 dev 后（HEAD `19bb9355`）各跑一轮，两轮结果一致；完整 TAP 输出存于主仓库 `docs/agent-team-board/dispatch/runs/run-20261128-532/test-output.log`。

| 命令 | 范围 | 退出码 | 结果 |
| --- | --- | --- | --- |
| `npm run lint`（eslint . --max-warnings 0） | 全仓静态扫描（含本单新用例文件），规则/配置/忽略项零改动 | 0 | 0 错误 0 警告 |
| `node --test scripts/tests/ui/tasks/confirm-supplement-ledger-bug-20261127-004.test.mjs` | 本单新增回归 3 例（SC-B4-01～03） | 0 | 3/3 通过 |
| `node --test scripts/tests/ui/tasks/confirm-scoped-tests-req-20261110-002.test.mjs` | EXPECT-04 既有承载 4 例（SC-CF-02～04） | 0 | 4/4 通过 |
| `node --test scripts/tests/ui/batch/batch-autocommit.test.mjs` | 引入时被本 Bug 拖红的受影响文件 | 0 | 9/9 通过 |
| `node --test scripts/tests/bin/tasks/confirm-multi-instance.test.mjs` | 同上（多实例确认与幂等闭环 13 例） | 0 | 13/13 通过 |
| `node --test scripts/tests/ui/tasks/confirms.test.mjs` | 同上（SC-CONFIRM-14、19 所在文件，31 例） | 1 | 30/31：唯一红灯 SC-CONFIRM-11 为本单范围外既有失败（README 与 test-cases.md 均已记载：分析轮内存还原前后该例均红，与本单根因无关，待另单归因） |

### 关键断言覆盖（对应 README 期望行为）

- EXPECT-01 一次确认闭环：SC-B4-01 断言记录 `resolved`、git 历史恰一条 `fix: 人工确认补交 REQ-20261008-001` 补交提交、候选文件 porcelain 转 clean、面板出现恢复文案。
- EXPECT-02 核验通过且不泄漏内部报错：SC-B4-02 断言 `verify.ok === true`、无 `error` 字段，页面正文与记录 JSON 全文不含「summaryNote / is not defined / 补交失败」哨兵文字。
- EXPECT-03 三方记账一致：SC-B4-03 断言确认记录补交提交号在 `env.git.i_log()` 真实存在、`auto-commit.json` 落盘且归属与提交集合一致、`run.json` 主记录 `phase === 'committed'`。
- EXPECT-04 测试复验口径不变：SC-CF-02（补交后只跑涉及用例并集）、SC-CF-03（无涉及用例跳过）、SC-CF-04（失败仍拦截）承载，全绿。

### 未覆盖范围

- SC-CONFIRM-11 等与本单无关的既有红灯（SC-LK-01/02/03/06 同属分析轮确认的无关面）不在本单处理范围。
- 真实 git 钩子、真实并发确认、真实 worktree 合回路径：内存世界证明不了，需人工在真实环境核对（由 REQ-20261125-005 与 confirm-multi-instance 既有用例承载）。
- 覆盖率未测量，不报告数字（litenvi 项目口径：lint + 关联用例通过即 AI 开发目标）。

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-11-28T07:54:47.033Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261127-004 · cf739b216bce802542388a69f978f617bd15e6f2 · `npm run lint` · 通过（退出码 0）

## 合回后复验

依赖安装尚未运行。

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261127-004/1795852486946-65754fac`。
