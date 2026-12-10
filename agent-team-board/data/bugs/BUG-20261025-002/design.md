# 设计 — BUG-20261025-002 npm test 间歇红：settings-factory-completion 与 guard-commit-gate 两用例 litenvi vm SIGSEGV，临时跳过待根治

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261007-001（`atb list` 核验真实存在：View–Action 薄 UI 分层重构与控件入口
  Mock TDD）。其引入的 action.test.mjs vm 子进程聚合模式（`--require network-guard` +
  `--experimental-vm-modules`）首次暴露 Node v22.12.0 vm modules 求值路径的随机 SIGSEGV
  （崩溃栈顶 `node::loader::ModuleWrap::SyntheticModuleEvaluationStepsCallback`，环境层、非仓库
  代码，见 BUG-20261023-002 排查）。跳过止血本身由 BUG-20261023-002 排查后扩大为整类跳过。

## 根因分析

- 崩溃本体：Node v22.12.0 在 network-guard + vm modules 组合下子进程 ~1-4%/spawn 随机 SIGSEGV
  （环境层）。基线 litenvi 回退后同样出现，与本仓 litenvi-node 工作区未提交改动无关；升级 Node
  属环境动作，本仓不可控。
- 覆盖缺口：`skipUnstableVm = true` 把 web-actions + cli-actions 全部 88 文件 / 456 用例逐出
  npm test（输出「共 0 个文件」），且是真跳过（静默）而非可核对的红。
- 残余风险已具备吸收能力：BUG-20261023-002 落地的崩溃分类 + 单次有界重试即为本跳过解除预留的
  惰性护栏（其设计明确「skipUnstableVm 解除归 BUG-20261025-002 / REQ-20261024-001」）。实证：
  run-20261027-457/skipcheck-full.log 临时解除跳过全量跑 88 文件 456 用例，仅 1 次 SIGSEGV 被
  单次重试吸收，除 confirms-verify 外全绿。
- 唯一稳定红：confirms-verify.mjs（环境收口断言：未声明的 process.kill / spawnSync ps，2026-10-27
  本机复现确认仍稳定红）——归属已登记单 BUG-20261027-002，不在本单范围。

## 方案

**开源选型（REQ-20260909-015）**：无合适库——跳过分区/崩溃吸收均为仓库既有内聚逻辑，无维护中的
专用库可复用；未使用开源库，不创建 licenses.md。

### 实施尝试（2026-10-27，run-20261027-459，已回退保绿）

按「解除整类跳过 + 窄跳过清单（confirms-verify.mjs → BUG-20261027-002）+ 既有单次崩溃重试吸收」
实施（lib/action-case-skip.mjs 数据驱动分区 + bug-20261025-002.test.mjs 6 用例，TDD 先红后绿），
全量实测**跑绿失败**，单次重试吸收不充分：

- 全量跑 1（run-20261027-459/action-full-green.log）：87 文件 434 用例，6 次 SIGSEGV，
  marketing-profile-migration / guard-protocol 两文件「首跑 + 重试」双崩 → 文件级红。
- 全量跑 2（action-full-green-2.log，串行无并发负载）：87 文件 438 用例，5 次 SIGSEGV，
  guard-commit-gate / guard-protocol 双崩 → 文件级红。热文件崩溃率已达 p²≈每轮 2 文件红。
- 热点探针：guard-protocol-req-20261014-001.mjs 单文件连跑 7/8、8/8、6/10 次 SIGSEGV
  （blocked-evidence.md）；**并发 GC 降旗标（--no-concurrent-marking/--no-concurrent-sweeping）
  实测无效**（8/8 仍崩）——与 blackbox vm 时代的缓解经验不符，当前工作区崩溃签名已变化。
- 结论：README 根治选项 1 的前提「litenvi-node 稳定」实测不成立（工作区在途 vm 重构下热文件
  崩溃率 60-100% 且抖动）；选项 2（88 文件迁 process 后端）为 REQ-20261024-001 q4 人工定界的
  「另单处理」，超出本单规模。**已回退全部代码改动**（action.test.mjs 还原整类跳过，套件恢复
  绿基线），仅保留本分析与 runs/run-20261027-459/ 证据，待人工决策后复工。

### 待人工决策（hold declare）

1. 是否将「web/cli-actions 88 文件 / 456 用例迁 litenvi process 后端」立为正式条目排期
   （REQ-20261024-001 已验证模式；立单则本单跳过维持至其收口）？
2. 短期 npm test 口径三选一：维持整类跳过（现状：绿但 456 用例零覆盖）；接受解除跳过 + 提高重试
   预算（实测仍有每轮 ~2 文件红，npm test 外层还有一次文件级重试兜底）；升级本机 Node 22.12 →
   24 实测是否根治（环境层动作，需人工执行）。

### 人工决策结果（2026-10-26 hold 第 1 轮 q1/q2 已答，2026-10-27 复工实施收口）

- q1 → **暂不需要**：不立「web/cli-actions 88 文件 / 456 用例迁 process 后端」另单。
- q2 → **维持整类跳过**：短期 npm test 口径即现状（绿但 456 用例零覆盖），接受该覆盖缺口；
  根治动作（litenvi-node 稳定 / Node 24 / 迁 process 后端）另行显式发起。

据此本单收口口径：**无生产行为改动**——既定跳过契约已在仓（eefab17，`skipUnstableVm = true`
+ 响亮计数），复工仅补守卫与文档：

- 新增 `scripts/tests/bug-20261025-002.test.mjs`（S1-S4，守卫既定行为，首跑即绿属预期：
  锁定 eefab17 已提交的跳过契约——exit 0 + 响亮跳过行/统计行 + 计数与子目录实况一致
  （88）+ `skipUnstableVm = true` 静态在位 + 写明移除条件；根治时解除跳过须同步更新本守卫）。
- README 补决策结果与守卫说明；未引入开源库（无选型需求，不创建 licenses.md）。

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界
