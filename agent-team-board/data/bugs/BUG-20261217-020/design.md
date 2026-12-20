# 设计 — BUG-20261217-020 依赖库调试：litenvi-node 调试模式关不掉（开关已显示关闭，node_modules 仍是本地链接）

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261216-004（依赖库本地调试模式）。该需求把 Node 栈的「关闭」定为无参数 `npm install`，并把开关状态定为只读任务设置 `depDebug.deps`，两处口径共同构成本问题；实现位于 `scripts/lib/dep-debug.mjs`（`i_setDepDebug`、`i_depDebugView`、`f_runMechanismCommand`）。

## 根因分析

两个缺口叠加，来源均为 REQ-20261216-004：

1. **关闭动作不保证解除链接。** `f_runMechanismCommand` 在 Node 栈关闭时只执行无参数 `npm install`。npm 的规则是「现有包与清单要求一致就不动它」：当链接是以 `file:` 写法装入、且本地目录版本号与清单里的正式版本相同时，npm 认为现有链接已满足 `1.2.0`，裸安装会保留本地链接（临时目录已复现，见 README 复现步骤）。本仓库 `package.json` 的「//」登记里其实已写明这条注意事项，但看板的关闭动作没有按它设防。
2. **开关状态不反映真实状态。** `i_depDebugView` 的 `debug` 只取任务设置 `depDebug.deps[name] === true`，不看 `node_modules/<name>` 是不是链接。只要设置与实际脱节（链接由看板之外的方式装入、或关闭动作没有真正解除链接），界面就显示「关闭」却没有任何可点的入口，用户无从再关一次。

## 方案（待开发阶段细化，供人工取舍）

- 关闭动作（Node 栈）在机制命令成功后**回读校验**：`fs.lstatSync(node_modules/<库名>)` 仍是符号链接即判定关闭失败，抛带库名的 `i_AtbError`，开关保持原状，不提示「已关闭」。
- 为真正解除链接，关闭命令不能只依赖裸 `npm install`。**已定做法（见下方「实施记录」的命令验证）：无参数 `npm install` 之后回读检查，链接还在就追加一次 `npm update <库名>` 定向恢复，再回读检查。** 原先列的两个候选都放弃了：「先移除链接再 `npm install`」实测无效（锁文件里还有 link 条目，npm 会照锁文件把链接重新建回来）；「`npm install <库名>@<清单声明> --save-exact`」会改写 `package.json` 的排版，违背清单不变这条承诺。
- 清单识别（`i_depDebugView`）增加真实状态：`node_modules/<name>` 为符号链接即视为调试中，使界面与实际一致；设置记为关闭而链接仍在时，该行显示为打开，用户可以正常点一次关闭。
- SwiftPM 栈不在本单范围（`swift package end-edit` 无此问题）。

**开源选型（REQ-20260909-015）**：本单只调整既有机制命令与一处状态识别，不新增第三方库。

## 风险与边界

- 回读校验会把「npm 成功退出但链接没换回」从静默变成失败提示：用户会看到失败而不是假的「已关闭」，属于预期变化，提示文案需给出现在可用的手动恢复办法。
- 移除链接再安装需要确认只影响 `node_modules/<库名>` 一处，不触发锁文件改写。
- 现有「打开」路径（`npm install --no-save <开发目录>`）与依赖一致性预检对链接态的豁免（BUG-20261215-004）不受影响，需回归。

## 实施记录（2026-12-17）

**授权说明**：本单由用户明确授权在非 dev 的特性分支 `fix-timer` 上直接完成分析与开发并上报（未走认领建独立工作区，依据特性分支例外 REQ-20261008-001 与收尾规则的「认领受阻后的明确例外授权」）。

**改了什么**（只动 `scripts/lib/dep-debug.mjs`，无新增依赖，无界面文案改动）：

1. 新增私有判定 `f_isLinkedPackage`：`node_modules/<库名>` 是不是符号链接。
2. 清单识别 `i_depDebugView`：Node 栈一行的 `debug` 改为「任务设置记为打开，或 `node_modules/<库名>` 是本地链接」，任一成立即为 true。SwiftPM 栈不产生 `node_modules` 链接，仍只认任务设置。这样「链接在、设置记为关闭」时页面开关显示为打开，用户有入口再关一次。
3. 关闭动作 `i_setDepDebug`（Node 栈、仅关闭方向）：无参数 `npm install` 成功后回读检查；链接还在时追加 `npm update <库名>`（机制命令封装 `f_runMechanismCommand` 增加可选参数 `extraArgv`，用于传入这条命令），再回读检查；链接仍在则抛带库名的 `i_AtbError`，说明里给出手动恢复办法，开关保持原状、不提示「已关闭」。

**为什么是 `npm update <库名>`**：用真实 npm 在临时目录复刻问题后逐条试过，命令与结果对照表见 README「复现步骤」末尾的「修复前的命令验证」。

**行为变化**：
- 正常关闭路径（链接由 `npm install --no-save` 装入）完全不变：无参数 `npm install` 就把链接换回，回读检查通过，不追加命令。
- 卡住的关闭路径多执行一次 `npm update <库名>`；锁文件会去掉残留的 link 条目（解除链接必须的改动），`package.json` 逐字节不变。
- npm 两条命令都成功退出但链接还在的情况，从「静默显示已关闭」变成「报失败并给手动办法」。

**验证**：`npm run lint` 0 错误 0 警告；本单 4 例（见 test-cases.md）实现前断言红灯、实现后全绿；既有依赖库调试用例 `dep-debug-cli-req-20261216-004`（6 例）与 `dep-debug-settings-req-20261216-004`（6 例）回归全绿；页面用例单跑 3 轮、同族 4 个测试文件并行均全绿。调用链反查：`i_depDebugView` 与 `i_setDepDebug` 的消费方只有服务路由 `GET /api/dep-debug/list`、`POST /api/dep-debug/toggle` 与 `atb deps list / debug` 命令，其余测试文件不涉及。
