# BUG-20261218-012 合回后全量测试在 pretest lint 阶段失败时被记为通过

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-18T02:29:02.490Z

## 现象

## 现象

合回后的全量测试由 ATB 自动发起 npm test。项目的 test 脚本带 pretest（如 npm run lint）时，pretest 失败会让 npm test 以非 0 退出，且 stdout 里没有任何 TAP 输出。这种情况下 loop check 的 fulltest.status 记为 passed，notice 提示「全量测试已由 ATB 自动发起并真实通过」，调度员据此用 --result pass 归档，实际一条测试都没有执行。

## 实测（idiom-defense，2026-12-18，两次）

1. 日志 agent-team-board/runtime/dispatch/fulltest-2026-12-17T23-40-31-601Z.log（被测提交 42fbb36）：内容为 pretest 的 eslint 输出，16 个 error，结尾「Command failed: npm test」。loop check 当时给出的状态是通过，调度员已归档为 pass。
2. 日志 agent-team-board/runtime/dispatch/fulltest-2026-12-18T02-27-18-047Z.log（被测提交 183c77e）：全文 20 行，pretest 的 eslint 报 1 个 error，结尾「Command failed: npm test」。loop check --json 的 fulltest.status 为 passed，notice 同样写「真实通过」。调度员读日志后发现并改为复测。

两次的 eslint 失败都是环境原因（合回后依赖安装把本地调试链接换回 npm 版插件，见 BUG-20261218-005），与本条要修的判定问题无关；这里的问题是失败没有被如实记录。

对照：同一项目测试真正执行并有红灯时（如 fulltest-2026-12-18T00-41-16-067Z.log，24 例失败，有完整 TAP 汇总），状态正确记为 failed。所以看起来是「没有 TAP 输出、进程非 0 退出」这一支被当成了通过。

## 复现步骤

1. 项目 package.json 的 test 脚本带 pretest，pretest 里跑一个会失败的命令（如 lint）。
2. 让一次合回成功并触发自动全量测试。
3. 执行 atb loop check：fulltest.status 为 passed，日志结尾为 Command failed: npm test，没有 TAP 汇总。

## 期望行为

- npm test 进程非 0 退出时，无论有没有 TAP 输出，都不能记为通过。
- 没有 TAP 汇总（测试没有执行）时，状态应明确区分于「有用例失败」，例如记为启动失败或在状态里带上阶段（pretest / lint），并在日志与 notice 里如实说明「测试未执行」。
- notice 文案与真实结果一致，不出现「真实通过」。
- 用 --result pass 归档时的「申报须与真实结果一致」校验，对这一支同样生效。

## 影响面

- 全量测试结果判定与留痕：scripts/lib/build-main-test.mjs 的状态推导（f_tapSummary 为空时的处理），以及 loop fulltest 的结果读取与 notice 文案。

## 关联

- BUG-20261218-005：本次两次误判的直接诱因。

## 复现步骤

1.

## 期望行为
