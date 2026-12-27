# 测试用例 — REQ-20261224-001 改用 atb-eslint-plugin 本地目录完成四要素检查验证与新增差异整改（接手 REQ-20261215-007 SPEC-03）

> 本单是依赖调试形态切换与差异核验单（2026-12-24 按人工决策收窄改写；同日交回重析后，差异修订移交 BUG-20261222-008 承接、本单改为核验）：验证以「按登记键建立本地链接 → 实跑 lint 与关联用例 → 核对新增差异全部消除 → 结果留痕」为主，不在本单新增测试文件或断言面，也不修改由 008 承接的那批文件。

## 用例统计

- **本单新登记红灯用例：0 个。** 原因：本单没有新的可独立断言行为面——
  - 四要素检查生效的行为断言（缺「输入」「预期」报 `missingElements` 并点名缺项、齐备零诊断、用例体行注释不能顶替、受影响文件清单全四段式）由源单 REQ-20261215-007 登记的 SC-01/SC-02/SC-03 承载，用例本体在 `scripts/tests/config/eslint.config.test.mjs`。本单分析时点已在本地链接下真实复跑：**41 例全绿，SC-01/SC-02 由 1.3.0 下的红转为绿**（1.3.0 下的红是夹具被其他规则拦截，插件 dev 已不存在该现象），本轮无新增红灯可登记。
  - 新增差异涉及的插件规则行为（四要素逐项、行内禁用登记、页面点击结果断言、依赖范围 pin）由插件仓自带测试承载（插件仓 REQ-20261215-005 / REQ-20261215-002 / REQ-20261217-003 等），不在本单重复登记。
  - 原计划的修订面（补注释、补点击断言、登记行内禁用、cron-parser pin 化）与 BUG-20261222-008 的 EXPECT-05 是同一批，2026-12-24 交回重析后全部由 008 承接修订；本单改为在其合回后核验清零（lint 0 错 0 警 + 影响表逐项核对），核验结论由真实 lint 输出与逐项留痕承载，不产生本单新增断言面。
  - 链接形态核验（`ls -ld` 显示链接、清单与锁文件逐字节未变）是收口核对与留痕，无单测断言面；「清单登记与真实依赖字段保持一致」由既有守护用例覆盖（护栏，不登记）。
  - 收尾时按「确无红灯用例」路线以 `--no-red-tests` 声明（reason 引用本节）。
- **本单分析不做用例预期改写**：源单 SC-01/SC-02 在本地链接下已绿，其用例本体无需修订；原计划的修订面已移交 BUG-20261222-008 承接（含 7 个已确认用例的点击断言），本单不再修改它们，只做合回后核验，承接去向见「用例影响」表。

### 规格维度与用例映射

| 规格 | 用例 | 数量 |
| ---- | ---- | ---- |
| SPEC-01 按登记键「本地开发链接」建立插件本地目录链接并核验链接形态 | 豁免专用用例（见下） | 0 |
| SPEC-02 BUG-20261222-008 合回后核验影响表 11 处差异全部消除（残留项本单补修） | 豁免专用用例（见下，核验口径即影响表承接去向列） | 0 |
| SPEC-03 本地链接下 lint 与关联用例全绿并留痕 | 豁免专用用例（见下，复验命令清单） | 0 |

### 用例影响（源单影响表承接 + 本单新增差异清单）

被改动入口：`node_modules/atb-eslint-plugin` 由 npm 1.3.0 换为插件 dev 本地链接（含四要素逐项检查、`referencesDir`、行内禁用登记、点击结果断言、依赖 pin、命名约定修复）。源单 REQ-20261215-007 已按当时本地链接版本修订完成（完整影响表见 REQ-20261215-007 test-cases.md「用例影响（既有用例修订与承接）」）。本单原计划在插件 dev 本地链接下复跑源单清单并逐项修订新检查暴露的存量违规；**2026-12-24 交回重析后改为：A 组 11 处的修订全部由 BUG-20261222-008（EXPECT-05）承接并先行合回，本单在其合回后逐项核验消除并留痕，不再修改那些文件**——承接去向见 A 组表「承接去向」列，核验结论回填 test-report.md。

**A 组：插件 dev 新增检查暴露的违规（共 11 处，位置为 2026-12-24 实测；修订全部由 BUG-20261222-008 承接，本单只核验）**

| 位置 | 违规规则 | 承接去向（BUG-20261222-008 EXPECT-05） |
| ---- | ---- | ---- |
| package.json:85（`dependencies.cron-parser: "^5.10.6"`） | package-json/restrict-dependency-ranges（要求 pin） | 由 008 承接修订：pin 为精确版本 `5.10.6`，清单与锁文件随其收口同步（2026-12-24 核对其工作区分支已实施） |
| scripts/server.mjs:4641（`atb/no-silent-catch` 行内禁用） | atb/no-unregistered-eslint-disable（插件 REQ-20261215-002） | 由 008 承接修订：移除行内禁用注释、catch 内改为记录错误（等效消除报错，不走登记豁免；据此 eslint.config.mjs 与守护期望侧均无需改动，2026-12-24 核对其工作区分支已实施） |
| scripts/tests/bin/agent/closeout-guard-packagejson-bug-20261223-003.test.mjs:115 | atb/no-missing-test-comment（缺「预期：」） | 由 008 承接修订：该用例方法级注释补「预期：」总起行（2026-12-24 核对其工作区分支已实施） |
| scripts/tests/bin/tasks/dep-debug-world-worktree-bug-20261222-018.test.mjs:89 | 同上 | 同上 |
| scripts/tests/ui/build/release-info-tabs-req-20261215-004.test.mjs:75、91 | atb/no-unasserted-page-click-in-test（插件 REQ-20261217-003） | 由 008 承接修订：确认用例 release-info-tabs SC-03/SC-04 正文各补点击后真实结果断言（既有断言不改，2026-12-24 核对其工作区分支已实施） |
| scripts/tests/ui/requirements/dev-changes-copy-icon-bug-20261203-002.test.mjs:148 | 同上 | 由 008 承接修订：确认用例 dev-changes-copy-icon SC-03/SC-04/SC-07 调用点后各补弹层移除断言 |
| scripts/tests/ui/setting/dep-debug-disk-truth-bug-20261217-027.test.mjs:65、173 | 同上 | 由 008 承接修订：确认用例 dep-debug-disk-truth SC-06 补开关状态直接断言 |
| scripts/tests/ui/setting/dep-debug-settings-req-20261216-004.test.mjs:175、176 | 同上 | 由 008 承接修订：确认用例 dep-debug-settings SC-02 补离开面板、切回可见、回显断言 |

核验口径：008 合回 dev 并同步工作区、按 SPEC-01 重建本地链接后，`npm run lint` 应为 0 错 0 警，上表 11 处逐项不再出现；个别残留项（008 未覆盖）由本单补修并在 test-report.md 逐项写明，补修只按报错提示与源单口径，不改规则、配置或忽略项。

**A 组修订补充（2026-12-24 开发时点实测，非 lint 违规的第 12 处必要同步）**：

> **承接说明（2026-12-24 交回重析）**：以下两项随 A 组一并移交或不再需要——7 处点击断言的补法已由 BUG-20261222-008 按同口径实施（各调用点逐一核查后只补确缺处）；行内禁用登记引发的守护期望侧同步，在 008「移除禁用注释」的路线下不再发生（008 未给根配置加工厂选项，config 守护期望侧无需改动）。原文留档如下，仅供 008 万一未覆盖时对照。

- 行内禁用登记（A 组第 2 项）给根配置工厂调用传入 `eslintDisableEntries` 后，`scripts/tests/config/eslint.config.test.mjs` 三个工厂比较用例（SC-4.1、REQ-20261210-001 SC-05、BUG-20261222-002 SC-01）按「移除自有追加后应与工厂产出一致」的口径失败（期望侧选项清单少这一项）。修订：该文件期望侧常量 `f_FACTORY_OPTIONS` 按既有 browserGlobalEntries 同款先例补一行从根配置接线块镜像同一份 entries——断言本体零改动、无新增用例、比较口径不变，复跑 41 例全绿。
- 7 处点击断言的补法（各调用点逐一核查后只补确缺处，已有后继直接断言的调用点不动）：release-info-tabs SC-03/SC-04 各补 1 条视图文本直接断言；dev-changes-copy-icon 的 helper `f_close` 归因中 SC-03/SC-04/SC-07 三处末句调用点后各补弹层移除断言；dep-debug-disk-truth 仅 SC-06 补（末尾 1 条开关状态直接断言，同时覆盖面板打开与「刷新」两处点击）；dep-debug-settings SC-02 补 3 条（离开面板、切回可见、回显）。

**B 组：源单影响表在本地链接下的复验结论（2026-12-24 实测）**

| 用例编号与名称 | 实际文件/方法 | 源单结论 | 本单复验（本地链接下） |
| ---- | ---- | ---- | ---- |
| SC-01 缺输入预期标注被四要素规则报错 | scripts/tests/config/eslint.config.test.mjs `test_SC_01_缺输入预期标注被四要素规则报错` | 源单登记红灯，本地链接版本（当时）下绿；dev 现状夹具失败归 BUG-20261223-004 | **已绿**（41 例全绿实测，夹具拦截现象不存在）；无需修订，BUG-20261223-004 的必要性由该单自行核对 |
| SC-02 四要素齐备不报且用例体标注不能顶替 | 同文件 `test_SC_02_四要素齐备不报且用例体标注不能顶替` | 同上 | **已绿**，同上 |
| SC-03 受影响文件用例注释全部四段式 | 同文件 `test_SC_03_受影响文件用例注释全部四段式` | 整改后绿 | **已绿**（整改后新增文件的两处缺项由 BUG-20261222-008 承接补齐，补齐后仍由本用例守护） |
| 根配置启用测试注释编号 | 同文件 `test_根配置启用测试注释编号` | 已修订：按字段断言（error 级 + `requireItemNumber: true`），兼容增量选项 | **已绿**（`referencesDir` 未传走默认目录，字段断言兼容） |
| 样例夹具注释（升级后样例被逐项检查） | scripts/tests/ui/requirements/analysis-test-result-req-20261124-007.test.mjs（map 模板样例） | 已修订：样例注释补「输入：」「预期：」 | 保留：lint 无该文件诊断（全量 lint 11 错中不含），结论成立 |
| 同上（bin/tasks 回执流样例 10 个文件） | scripts/tests/bin/tasks/ 下 autoplan-doc-commit-bug-20261129-004、manifest-language-req-20261218-014、refine-autocommit-bug-20261125-001、refine-pending-gate-req-20261211-006、refine-scenario-gate-bug-20261215-002、refine-scenario-gate-req-20261212-003、refine-stack-gate-bug-20261220001（.mjs 样例）、refine-stack-mismatch-bug-2026121717（.mjs 样例）、refine-verification-req-20261124-002、swift-stack-req-20261215-002 各测试文件的样例常量 | 已修订：同上（.ts 占位样例不被 lint，不改） | 保留：同上核查依据（全量 lint 无诊断）；其中 dep-debug-world-worktree-bug-20261222-018 为整改后新增文件，缺「预期：」已列入 A 组修订 |
| BUG-20261214-002 SC-01 涉事测试文件 lint 零诊断 | 同 config 文件 `testSubmittedUiTestFileLintsClean`（真实文件 project-scope-ui-bug-20261212-004.test.mjs） | 保留：该文件四要素齐备，零诊断结论不受升级影响 | 保留：同上核查依据 |
| 接线形状与工厂比较（REQ-20261210-001 SC-4.1 等） | 同 config 文件各方法 | 保留（源单分析曾记录 SC-4.1 既有失败） | **已绿**：41 例全绿实测中含该文件全部用例，此前记录的既有失败已不存在 |
| 其余真实跑 ESLint 的用例（case-registration、dev-report-spec-mapping、refine-existing-refs 等） | 各对应文件 | 保留：样例齐备或不 lint 测试文件（核查依据见源单影响表） | 保留：本地链接下 lint 0 错 0 警（008 承接修订合回后）即覆盖 |

## 具体用例

### SPEC-01 按登记键「本地开发链接」建立插件本地目录链接并核验链接形态

豁免专用用例：本规格可核验的事实是「链接已建立且形态正确、清单与锁文件逐字节未变、插件目录就绪」。核验方式：`ls -ld node_modules/atb-eslint-plugin` 显示 `->` 链接、`git diff -- package.json package-lock.json` 为空、插件仓 commit 留痕（命令与输出进 test-report.md）。分析时点已按该步骤在条目工作区实测通过（插件 dev HEAD 8f89d0b，链接形态与清单未变均核验）。链接形态是环境装配事实而非业务行为，没有可登记的单测断言面；清单登记一致性与禁 file:/link: 由既有守护用例覆盖（护栏，不登记）。

### SPEC-02 BUG-20261222-008 合回后核验影响表 11 处差异全部消除（残留项本单补修）

豁免专用用例：本规格（2026-12-24 交回重析后）交付是「008 合回后 A 组 11 处差异逐项消除的核验与 B 组清单的复跑核对」。修订本体由 BUG-20261222-008 承接（其用例基线已随分析修订覆盖这些改动），本单不修改那些文件；核验方式是本地链接下复跑 `npm run lint` 并对照影响表「承接去向」列逐项核对，结论进 test-report.md，没有本单新增的可执行断言面。新增规则的行为断言本体在插件仓自带测试，不在本单重复登记；若个别项 008 未覆盖而由本单补修，补修对象仍是被修订用例本体已登记的既有用例，同样不产生本单新增断言面。

### SPEC-03 本地链接下 lint 与关联用例全绿并留痕

豁免专用用例：核验方式是在建立本地链接的验证目录实跑 `npm run lint`（0 错误 0 警告）、config 守护文件（41 例，含源单 SC-01/SC-02/SC-03）与下方执行命令清单（全部通过），结果进本条目 test-report.md。行为断言本体是源单已登记的 SC-01/SC-02/SC-03（本地链接下已实测全绿），本单不新增断言面。

### 执行命令清单（本地链接建立并完成 A 组修订后实跑）

```bash
npm run lint
node --test scripts/tests/config/eslint.config.test.mjs
node --test scripts/tests/ui/requirements/analysis-test-result-req-20261124-007.test.mjs
node --test scripts/tests/bin/tasks/autoplan-doc-commit-bug-20261129-004.test.mjs
node --test scripts/tests/bin/tasks/manifest-language-req-20261218-014.test.mjs
node --test scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs
node --test scripts/tests/bin/tasks/refine-pending-gate-req-20261211-006.test.mjs
node --test scripts/tests/bin/tasks/refine-scenario-gate-bug-20261215-002.test.mjs
node --test scripts/tests/bin/tasks/refine-scenario-gate-req-20261212-003.test.mjs
node --test scripts/tests/bin/tasks/refine-stack-gate-bug-20261220001.test.mjs
node --test scripts/tests/bin/tasks/refine-stack-mismatch-bug-2026121717.test.mjs
node --test scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs
node --test scripts/tests/bin/tasks/swift-stack-req-20261215-002.test.mjs
node --test scripts/tests/bin/tasks/refine-mjs-redlight-bug-20261221009.test.mjs
```

注：config 守护文件名维持 `scripts/tests/config/eslint.config.test.mjs`——插件 BUG-20261224-002 后统一命名只要求 `.test.mjs` 点分结尾，现名合规，BUG-20261222-008 的改名规格已作废；复跑时仍以 dev 实际文件名为准。`npm test` 会先经 pretest 跑 lint；在 BUG-20261222-008 合回 dev 且工作区同步基线之前，本地链接下 lint 报 A 组 11 错属历史预期（见「分析时点真实结果」基线二），008 合回并按 SPEC-01 重建链接后应 0 错 0 警。

## 分析时点真实结果

### 基线一（2026-12-24 上午，npm 1.3.0，升级前历史基线）

工作区按锁文件 `npm ci`（148 个包，exit 0；`node_modules/atb-eslint-plugin` 为 1.3.0 纯 npm 目录），实跑：`npm run lint` exit 0（0 错 0 警）；config 守护文件 41 例 39 绿 2 红——2 红为源单 SC-01/SC-02（夹具被 `no-undeclared-entry-in-test` / `no-invalid-test-assertions` 拦截、四要素诊断不可达，且 1.3.0 本就没有逐项检查）。

### 基线二（2026-12-24，插件 dev 本地链接，本单现行口径）

按登记键「本地开发链接」在条目工作区执行 `npm install --no-save ../../atb-eslint-plugin`（插件 dev HEAD 8f89d0b，scripts/ 源码无未提交改动；npm 顺带移除 44 个 npm 版插件自带依赖，属登记键注意事项所述预期副作用）：

- 链接形态核验：`node_modules/atb-eslint-plugin -> ../../../atb-eslint-plugin`；`git status --porcelain -- package.json package-lock.json` 无输出（逐字节未变，仍登记 1.3.0）。
- `npm run lint`：11 错误 0 警告（1.3.0 基线为 0），全部为插件 dev 新增检查暴露的存量缺口，逐项位置与修订方式见「用例影响」A 组表。
- `node --test scripts/tests/config/eslint.config.test.mjs`：41 例全绿（源单 SC-01 为 ok 37、SC-02 为 ok 38）——四要素诊断在本地链接下真实可达。

结论：本地链接方式可行且四要素检查真实生效；本单剩余工作是 A 组 11 处整改 + 命令清单复跑 + 留痕，无新增红灯用例可登记。

### 交回重析后走向（2026-12-24）

基线二实测的 11 处差异与 BUG-20261222-008 的 EXPECT-05 是同一批。本单开发轮曾按影响表全部修订（整改明细留档于本单 test-report.md「SPEC-02 整改明细」，源码现场在停放提交 81fcdbdc9），上报因 7 处点击断言写入 7 个已确认用例正文被「已确认用例被修改」保护拦截，按系统路径交回分析；重析后修订移交 008 承接（其用例基线已随分析修订覆盖，上报不再被拦），本单改为核验。复工时以 008 合回后的 dev 为基线弃用停放现场的重叠文件改动（处置见 README「口径变更记录（续）」），按 SPEC-01 重建本地链接后按新 SPEC-02/SPEC-03 核验并重写 test-report.md。
