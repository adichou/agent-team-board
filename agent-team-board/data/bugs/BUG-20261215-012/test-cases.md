# BUG-20261215-012 用例清单

本单修复「发布写回版本号只覆盖 package.json 与 package-lock.json、三份插件清单 plugin.json 落在范围之外」：写回版本号并提交时，存在的插件清单要和 npm 包一起改成发行号；清单坏了要跳过并列明；清单读不了要整体失败；存量不一致要在自动检查里提醒。本文先给出用例统计、影响与执行事实，再按预期行为（EXPECT-01 ~ EXPECT-02）分组列出每条用例的准备数据、入口操作与预期结果。

## 用例统计

- **总数**：4 条登记用例（黑盒：从发布页签真实页面入口驱动「检查 → 确认发布 → 写回」完整流程，核对 Git 提交与文件内容、落盘运行记录、npm 命令账本、页面检查行四处独立事实），全部为本轮新登记，登记时全部红灯（红灯点见「红灯与执行事实」）。
- **用例分组**：EXPECT-01 → SC-01（正常流程：三份清单一起写回）、SC-02（异常流程：异常清单跳过并列明）、SC-03（异常流程：清单读取失败整体失败）；EXPECT-02 → SC-04（存量不一致自动检查提醒不阻断）。
- **测试文件与方法**：`scripts/tests/ui/build/publish-writeback-plugin-manifests-bug-20261215-012.test.mjs`：`testWriteBackCoversPluginManifests`（SC-01）、`testBrokenManifestsSkippedAndListed`（SC-02）、`testManifestReadFailureFailsWholeWriteBack`（SC-03）、`testManifestVersionMismatchShowsAdvisoryCheck`（SC-04）。
- **环境与边界**：litenvi-node lite 链（内存卷 + lite-child_process + 内存 Git + 测试远端），经 Playwright 真实页面与生产前后端执行发布流程；npm 命令在命令边界打桩（install / test 回包可配，pack 交给环境内建实现生成包快照）。观测面：`git show` / `rev-list` / `diff-tree`（提交事实与文件内容）、`git status`（工作区干净）、发布运行记录落盘 run.json（步骤状态、说明与失败原因）、npm 命令账本（打包与否）、检查结果行文本（页面）。不 Mock 业务函数、不预置业务结果；「只替换 version 字段」的期望文本由夹具文本手工替换 version 行得到，与实现的 JSON 定位替换无关。

### 用例影响（本轮变更及依据）

| 用例编号与名称 | 实际文件/方法 | 对应规格或预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-01 ~ SC-04（本单新增 4 条） | 上列 4 个方法 | 落实 EXPECT-01 / EXPECT-02 全部新行为 | 写回范围、脏检查、提交 pathspec、main 写回、步骤说明、预检提醒 | 新增：现有实现写回只处理两个 npm 文件，三份清单从未被写回，检查也无清单提醒 | `node --test scripts/tests/ui/build/publish-writeback-plugin-manifests-bug-20261215-012.test.mjs` |
| SC-01~08、SC-10（REQ-20261212-005） | `scripts/tests/ui/build/publish-writeback-order-req-20261212-005.test.mjs` 全部用例 | 写回范围扩展，但夹具项目没有插件清单 | 「版本号提交只含 package.json 与 package-lock.json」等断言 | 保留：夹具「存在的清单」为空集，修复后行为与现状一致（清单不存在自然跳过）；「版本已一致不产生空提交」（SC-05）由「内容不变不写文件」保证 | `node --test scripts/tests/ui/build/publish-writeback-order-req-20261212-005.test.mjs`（本轮实测 9 pass） |
| SC-01~04（REQ-20261214-005） | `scripts/tests/ui/build/main-test-precheck-req-20261214-005.test.mjs` 全部用例 | 预检新增提醒项，但夹具清单与包版本一致 | 检查行断言（按「main 全量测试」标签定位单行） | 保留：夹具不产生清单提醒；行断言不数检查行总数 | `node --test scripts/tests/ui/build/main-test-precheck-req-20261214-005.test.mjs`（本轮实测 4 pass） |
| SC-BUILD-PUBLISH-01 等（多单） | `scripts/tests/ui/build/build-publish.test.mjs` 等 | 预检新增提醒项 | 断言请求数与计划 token，不数检查行；夹具无 package.json，不触发版本检查 | 保留：不受影响（检查行定位均为按标签查找，全仓检索 `bld-rel-checks` 断言证据见 design.md 影响核查表） | 本轮未逐一重跑（断言口径与本单改动无交集） |
| SC-NPM-02（REQ-20261126-001） | `scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs` | 无行为变化（存量红灯与本单实现无关） | 断言真实仓库文件的三份清单与包同版本 | 保留：当前 2.0.0 ≠ 2.0.1 是存量数据问题（README「说明」节），修复合入后由下一次发布自动对齐，不由本单用例修订解决 | 本轮未重跑（依赖仓库真实版本状态，非本单改动对象） |

### 运行命令

```bash
# 本单 4 条登记用例（登记时全部红灯；修复后应全绿）
node --test scripts/tests/ui/build/publish-writeback-plugin-manifests-bug-20261215-012.test.mjs
# 受影响既有用例（夹具无插件清单，实测不受影响）
node --test scripts/tests/ui/build/publish-writeback-order-req-20261212-005.test.mjs
node --test scripts/tests/ui/build/main-test-precheck-req-20261214-005.test.mjs
```

lint 命令（项目配置 `eslint.config.mjs`，不改规则）：

```bash
npm run lint
```

### 红灯与执行事实（2026-12-15 分析轮）

- 本单 4 条登记用例实测全部红灯（ERR_ASSERTION，非环境错误），红灯点与本单缺陷一一对应：
  - SC-01：dev 版本号提交实际只含 `package.json` 与 `package-lock.json`，缺三份插件清单；
  - SC-02：正常清单 `.zcode-plugin/plugin.json` 的 version 仍为 1.2.2（未写回）；
  - SC-03：清单注入 EACCES 后写回一步未失败（当前实现根本不读清单，失败发生在其后打包步），「读失败不写任何文件」行为缺失；
  - SC-04：检查行里没有清单版本不一致提醒（实际检查行只有既有各项）。
- 实际执行：`node --test scripts/tests/ui/build/publish-writeback-plugin-manifests-bug-20261215-012.test.mjs` 退出码 1，0 pass / 4 fail。
- 受影响既有用例实测不受影响：`publish-writeback-order-req-20261212-005.test.mjs` 9 pass / 0 fail；`main-test-precheck-req-20261214-005.test.mjs` 4 pass / 0 fail。
- 本单新文件 lint（`npm run lint`，`--max-warnings 0`）0 错误 0 警告。

### 未覆盖范围

- **无插件清单的项目（绝大多数用 ATB 管理的项目）**：写回范围扩展后清单集为空、行为与现状完全一致，由既有 REQ-20261212-005 用例继续守护，本单不重复登记护栏。
- **版本已一致不产生空提交**：由既有 REQ-20261212-005 SC-05 继续守护（该场景夹具清单不存在时当前不登记插件清单维度的专用用例；清单存在且已一致时「内容不变不写文件」与 SC-01 的「提交后无未提交改动」同一实现路径）。
- **存量 2.0.1 的清单对齐**：属数据修正（README「说明」节），由下一次发布写回自动完成或人工手工对齐，不属于可执行用例范围；SC-NPM-02 在对齐前继续红灯，与本单实现无关。
- **写回失败后的重试**：失败后重试越过已成功步骤的资格与顺序属 REQ-20261212-005 SC-07 既有行为，本单不重复覆盖。
- **清单读取失败恢复后的完整重跑**：SC-03 只验证失败侧（失败反馈与数据保全）；重试成功路径与 SC-07 同机制。

## 具体用例

### EXPECT-01 写回版本号时插件清单与 npm 包保持一致：【前置环境】项目 package.json 声明了 version，且存在插件清单（.zcode-plugin / .claude-plugin / .codex-plugin 下的 plugin.json）并声明了 version。【操作或触发】看板发布新版本，动作清单执行到「写回版本号并提交」。【预期结果】写回提交把 package.json、package-lock.json 与存在的插件清单里的 version 一并改成发行版本号，一个提交、只含这些版本文件；main 上的写回提交同样处理；清单异常时跳过并列明，读取失败时整体失败不写任何文件。

正常流程：三份清单都健康时，五个版本文件在同一个提交里一起改到发行号；清单其他内容与格式逐字节保留。

```code-ref-js
{"path":"scripts/tests/ui/build/publish-writeback-plugin-manifests-bug-20261215-012.test.mjs","method":"testWriteBackCoversPluginManifests"}
```

#### 正常流程

##### SC-01 写回版本号时插件清单与包一起改为发行号

- 准备数据：main 与 dev 的 package.json、package-lock.json、三份 plugin.json 均为 1.2.2（已提交、工作区干净）；发行号 1.2.3。
- 入口操作：发布页签点击「发布」（检查通过，且因清单与包一致不出现清单提醒）→「确认发布」。
- 预期：发布成功；dev 与 main 各恰好新增一个提交、只含 package.json、package-lock.json 与三份清单；五个文件的 version 都是 1.2.3；清单其他内容与格式逐字节保留（期望文本由夹具文本手工替换 version 行得到）；提交后没有未提交改动。
- 独立观测：`git rev-list` / `diff-tree`（提交数与文件清单）、`git show`（提交内文件版本）、内存卷读文件（工作区文本逐字节对比）、`git status`（干净）四处互证。

#### 异常流程

##### SC-02 异常清单被跳过且在写回步骤说明列明

- 准备数据：.zcode-plugin/plugin.json 为正常 1.2.2；.claude-plugin/plugin.json 缺 version 字段；.codex-plugin/plugin.json 为截断的非法 JSON；package.json 与 lock 为 1.2.2；发行号 1.2.3。
- 入口操作：点击「发布」→「确认发布」。
- 预期：发布不因清单问题失败；正常清单改为 1.2.3，两份异常清单逐字节不变、不新增字段；dev 与 main 的版本号提交只含 package.json、lock 与正常清单；写回步骤说明（运行记录 writeback 步 detail）列明「未更新的清单」与两份路径。
- 独立观测：发布运行记录（状态与步骤说明原文）、内存卷读文件（异常清单逐字节前后对比）、`git diff-tree`（提交文件清单）。

```code-ref-js
{"path":"scripts/tests/ui/build/publish-writeback-plugin-manifests-bug-20261215-012.test.mjs","method":"testBrokenManifestsSkippedAndListed"}
```

##### SC-03 清单读取失败时写回整体失败且不写任何文件

- 准备数据：同 SC-01；main 全量测试回包前对 .zcode-plugin/plugin.json 注入 EACCES（litenvi lite-fs 故障注入，安排在写回读取之前）。
- 入口操作：点击「发布」→「确认发布」。
- 预期：发布失败、停在写回并提交一步并写明清单路径；package.json、lock 与三份清单逐字节原样（先全部读入内存再写，不写任何文件）；不打包、不推送、dev 与 main 不新增改动版本文件的提交、版本计划保持未发布。
- 独立观测：发布运行记录（步骤状态与失败原因）、npm 命令账本（零 pack 调用）、测试远端推送账本（零推送）、`git log` 过滤版本文件（无改动提交）、内存卷读文件（五文件逐字节原样）。

```code-ref-js
{"path":"scripts/tests/ui/build/publish-writeback-plugin-manifests-bug-20261215-012.test.mjs","method":"testManifestReadFailureFailsWholeWriteBack"}
```

### EXPECT-02 写回前的检查能发现清单版本与包版本不一致（存量）：【前置环境】已发布项目的清单版本落后于包版本（本单的存量状态：包 2.0.1、清单 2.0.0）。【操作或触发】打开发布页签的自动检查。【预期结果】自动检查列出「插件清单版本与 package.json 不一致：<路径> 2.0.0 ≠ 2.0.1」作为提醒项（不阻断），多份清单不一致时在同一提醒项内逐个列出；用户可在下一次发布时由写回自动对齐。这是提醒不是阻断，不改变现有检查项的通过 / 不通过口径。

##### SC-04 清单版本落后时自动检查提醒列明且不阻断

- 准备数据：main 与 dev 的 package.json、package-lock.json 为 1.2.3，三份 plugin.json 为 1.2.2（均已提交、工作区干净；复刻「包已是新版、清单落后」的存量形态）；发行号 1.2.3。
- 入口操作：发布页签点击「发布」，停在检查结果。
- 预期：检查清单出现清单版本提醒行（△ 标记，与既有提醒项同形态），明细逐个列出三份路径与两侧版本号 1.2.2 ≠ 1.2.3；提醒不阻塞——检查全部通过、可确认发布；检查只读（零 npm 命令、版本文件原样）。
- 独立观测：检查结果行文本（页面 `#bldPublishWrap ul.bld-rel-checks li`）、npm 命令账本（检查阶段零调用）、内存卷读文件（五文件前后对比）。

```code-ref-js
{"path":"scripts/tests/ui/build/publish-writeback-plugin-manifests-bug-20261215-012.test.mjs","method":"testManifestVersionMismatchShowsAdvisoryCheck"}
```
