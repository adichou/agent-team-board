# 设计 — BUG-20261217-015 经 run autocommit 合入的条目没有合回后全量测试记录，loop 空闲后 fulltest --rerun 被拒

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：BUG-20261212-010（并发开发合回后由 ATB 启动全量测试并记录真实结果）。全量测试的发起和留痕都是随这一单加进来的，并且只在 `loop mergeback` 的流程里触发。

## 根因分析

**相关位置**：

- `scripts/lib/batch.mjs` 第 1639 行 `f_runRoundFullTest`：发起项目根全量测试并留痕，目前只看到它在合回流程里被调用。
- `scripts/lib/batch.mjs` 第 1976 行：`fulltest --rerun` 的相位检查，不在「待全量测试」相位就直接报错。

**成因**：全量测试的发起挂在 `loop mergeback` 这一条路径上。经 `run autocommit` 合入的条目不经过这条路径，合入后只做本单关联用例的复验，不会触发全量测试。之后 loop 回到空闲，`--rerun` 的相位检查又只放行「待全量测试」相位，所以想补测也补不了。两边合起来，经 `autocommit` 合入的内容在账本里永远没有全量测试记录。

**没有确认的部分**：`run autocommit` 的完整调用链没有逐一追，「它不调用 `f_runRoundFullTest`」是从行为（合入后账本没有新记录）和相位检查的位置推出来的。

**修复方向（建议，未实施）**，二选一或都做：

- `run autocommit` 合入成功后，同样对最新的 dev 发起一次全量测试并留痕。
- 放宽 `--rerun` 的相位检查：loop 空闲、且 dev 自上次全量测试留痕以来有新的合入时，允许复测并留痕。判断依据可以用账本里 `fulltestRun.commit` 和当前 dev HEAD 比较。
- 补一条用例：经 `autocommit` 合入后账本里出现被测提交不早于合入后 dev HEAD 的全量测试记录。

## 方案

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界
