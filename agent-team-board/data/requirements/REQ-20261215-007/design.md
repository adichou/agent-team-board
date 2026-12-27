# 设计 — REQ-20261215-007 存量测试用例注释整改为方法级四要素

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

## 方案

（技术选型、接口设计、影响面）

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。
本单为存量注释整改与既有依赖升级，不引入新开源库；无 licenses.md。

## 分析阶段输入（2026-12-22 分析，供实施直接使用）

- **实施顺序**：升级 `devDependencies.atb-eslint-plugin` 到包含四要素逐项检查的发布版本（插件仓
  REQ-20261215-005 已合入插件 dev，npm 最新 1.3.0 不含，发布版本号待确认；按 package.json「//」
  登记键的升级步骤执行）→ 跑 `npm run lint` 拿规则输出的准确缺失清单（SPEC-04，以它为准，不照抄
  本单统计）→ 按目录分批整改（每批 lint 通过，SPEC-05）→ 全仓 lint 0 错 0 警收口。
- **镜像扫描基线（2026-12-22）**：按插件 dev 规则语义扫描 scripts/tests 全部 522 个 `.test.mjs`、
  2498 例：缺三标记之一 705 例 / 170 文件，缺「单号：」标签 456 例 / 74 文件，并集 860 例 / 194 文件。
  SC-03 用例（config 守护文件追加节）内登记了这份 194 文件清单（`f_AFFECTED_FILES`），规则多报的
  文件随整改并入该清单。
- **升级即影响两处既有用例（已随本单分析修订，见 test-cases.md 用例影响表）**：①「根配置启用测试
  注释编号」的接线断言改为按字段断言（选项新增 `referencesDir`）；② 11 个用例文件的样例夹具注释补
  「输入：」「预期：」（升级后样例被逐项检查，回执流依赖 lint 通过）。修订后 12 个文件单跑全绿。
- **既有失败（与本单无关，勿在本单顺手修）**：dev 上 config 守护文件的 SC-4.1 与 REQ-20261210-001
  SC-05（工厂比较未豁免 REQ-20261221-005 新增的 `atb-local/stack-api-manifest-consistency` 接线块）
  在主仓与工作区同样失败；本单整改时它们所在文件不在整改范围（无注释缺项），保持原样。
- **整改口径细节**：注释里只有「预期 1：」编号行而无裸「预期：」标记行的，整改时保留编号行、补
  「预期：」汇总行（方法级必须能检出裸标记，与规则 includes 判定一致）；「单号：」补标签行时保留
  原编号与出处说明；用例体内行注释不动。

## 风险与边界

## 实施记录（2026-12-23 认领核实）

实施前置核实结论：SPEC-03 要求的「包含四要素逐项检查的 atb-eslint-plugin 正式发布版本」当前不存在，本单被此外部版本阻塞，未动任何源码。

- npm 上最新发布版本仍是 1.3.0（2026-12-18 发布，dist-tags latest = 1.3.0，无更新版本）；实际下载 1.3.0 包核查，`scripts/rules/no-missing-test-comment.mjs` 不含 `missingElements`，即四要素逐项检查不在任何已发布版本内。
- 四要素检查已合入本地插件仓 dev 分支（`/Users/adichou/Documents/src/atb-eslint-plugin`，提交 49afe01，含 `no-missing-test-comment-elements-test` 等测试），但插件仓 package.json 版本仍是 1.3.0，尚未发版。
- 待人工决策（已 hold declare）：等待插件仓发布含检查的正式版本后按 SPEC-03 升级（规格原路径），还是临时以本地源码接入（如 `file:` 依赖指向本地检出——锁文件将含本地链接，偏离 SPEC-03「npm 精确版本、锁文件无本地链接」验收口径，需人工放宽）。


## 实施记录（2026-12-23 开发完成）

### 依赖接入（SPEC-03 临时路径）

按人工 hold 决策「暂时本地源码接入」执行：工作区 node_modules 以 `npm install --no-save` 链接本地 atb-eslint-plugin 检出（含四要素检查的提交 ba2aae1），package.json 与 package-lock.json 逐字节不变。插件仓发布正式版本后按 SPEC-03 原路径升级即平滑切换。

### SPEC-04 准确缺失清单

升级后规则（真实 ESLint + 插件 ba2aae1 no-missing-test-comment）扫 scripts/tests 全部测试文件：

| 口径 | 例数 | 文件数 |
| ---- | ---- | ---- |
| missingElements（缺三标记之一或全部） | 724 | 177 |
| 单号：标签缺失（镜像口径，真实规则不查） | 155 | — |
| 并集（整改清单） | 879 | 194+7=201 |

比镜像基线多出的 7 个文件为 2026-12-22 基线后新登记的测试文件，已随整改并入 `f_AFFECTED_FILES`（194→201）。

### SPEC-01 整改

879 例缺项全部补齐方法级四要素（各占一行）。整改只增删注释行：不改可执行代码、断言、夹具与导入顺序（以 token 流一致性校验保证）。7 个规则多报文件并入 f_AFFECTED_FILES 清单。

### SPEC-02 只改注释

逐文件以「去注释后 token 流一致」机械校验：替换前后代码语义零变化。git diff 变更行全部落在注释内（另有 f_AFFECTED_FILES 数组 7 行清单数据追加属 SPEC-04 规格内改动）。

### SPEC-05 分批

按目录顺序整改：ui/requirements（39 文件 222 例）→ ui/tasks（44 文件 209 例）→ bin/tasks + bin/agent + bin/loop（47 文件 182 例）→ ui/build + ui/site + ui/setting + ui/batch + ui/i18n（49 文件 175 例）→ ui/commands + ui/project + config（14 文件 91 例）。每批完成后镜像扫描该目录零缺口再进下一批。

### 验证

- `npm run lint`（`eslint . --max-warnings 0`）：0 错误 0 警告。
- config 守护文件（`node --test scripts/tests/config/eslint.config.test.mjs`）：41 例全绿（SC-01～SC-03 转绿；dev 既有 2 失败不在本单范围）。
- 用例影响表 12 个受影响 / 核查文件单跑全绿（合计 92 例通过、0 失败）。
- SC-03 镜像扫描全量：201 文件 0 缺口。
