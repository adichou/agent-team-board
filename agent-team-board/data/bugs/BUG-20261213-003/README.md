# BUG-20261213-003 ATB 帮助的全量复跑用法泄漏条目编号，帮助回归测试失败

- 状态：submitted（待人工接受）
- 归属：独立 Bug
- 引入来源：BUG-20261212-010
- 创建：2026-12-13T02:56:10.132Z

## 问题现象

终端用户查看 ATB 总帮助时，`atb loop fulltest --rerun` 的说明末尾显示内部条目编号 `BUG-20261212-010`。三个总帮助入口共用同一个输出，均可复现。帮助仍可正常退出。独立 loop 帮助以及复用该用法的 loop/run 参数错误也显示同一编号。

## 复现步骤

1. 在包含 `3dec04ae` 的工作区使用 Node.js 22 和仓库默认 CLI 配置；无需看板前置数据。
2. 依次执行 `node scripts/atb.mjs --help`、`node scripts/atb.mjs help`、`node scripts/atb.mjs -h`。
3. 查看 `atb loop fulltest --rerun` 用法行。三个入口都将上述单号显示在复跑说明末尾。当前标准输出为 110 行。

4. 执行 `node scripts/atb.mjs loop --help`、`node scripts/atb.mjs loop bogus` 和 `node scripts/atb.mjs run receipt`。第一条在标准输出打印用法，后两条在标准错误打印用法，三者的复跑说明末尾均显示同一编号。

## 预期行为

1. `--help`、`help` 和 `-h` 均返回退出码 0，输出同一份总帮助。总帮助不出现实际需求或 Bug 编号，并保留 `atb loop fulltest --rerun` 命令和重新发起全量测试、记录真实结果的说明。
2. 总帮助保留现有标题、命令分组和换行格式，包含 110 行。以 `BUG-20261212-008` 校准的 109 行为基准，复跑命令额外占一行；去除编号无需删除整行。

3. 独立 loop 帮助和复用同一用法的 loop/run 参数错误均保留全量复跑命令及说明，输出不含实际条目编号。正常帮助写到标准输出并以 0 退出，参数错误写到标准错误并以 1 退出，未知子命令保留诊断。
