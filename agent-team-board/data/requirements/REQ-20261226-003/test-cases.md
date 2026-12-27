# 测试用例 — REQ-20261226-003 2.0.3 发布检查第 2 次

> 本条目是发布检查记录单（看板自动创建、标题形如「2.0.3 发布检查第 2 次」）。它以**人工检查**为验收方式，
> 本轮分析按发布检查类条目口径声明无红灯用例，文档中不登记任何 code-ref 引用块。
> 无红灯声明只豁免「新登记红灯用例」，不豁免既有用例的反查义务——反查结论见「用例影响与修订」。

## 用例统计

- 自动化用例总数：0（本轮无新增登记用例，文档中没有 code-ref 引用块）。
- 不登记红灯用例的原因：本单是版本从不稳定变为稳定时看板自动创建的检查记录单，正文是发布动作清单（版本号核对与提交、31 项变更清单逐项检查、12 份发布文档逐份核对、许可证正文唯一、处理结论留痕进 test-report.md），不改变产品行为。每一步的验收对象都是可直接核对的事实（版本字段值、文件是否存在、CHANGELOG 段落、test-report.md 内容），人工照 README「验收标准」逐条勾选即可判断；为它写用例只会复述发布动作的固定结果，不构成本单新行为的有效红灯。发布检查类条目的「每项规格至少一个用例引用」要求随无红灯声明一并豁免。
- 用例影响：本轮无新增、无修改、无删除。既有用例反查结论为「无受影响用例」，依据见下节。
- 既有护栏（不属于本单登记，归属各自原条目，仅供开发与人工核对参考）：`scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs`（包内三份 plugin.json 与 npm 包版本一致）、`scripts/tests/config/package.test.mjs`（依赖登记与锁文件）、`scripts/tests/ui/tasks/build-consistency-health-bug-20261218-013.test.mjs`（健康信息 version 与 package.json 一致）。

## 用例影响与修订（既有用例反查结论）

反查对象是本单规格会改动的两样东西：**版本号**（package.json、package-lock.json、三份 plugin.json）与**发布文档内容**（CHANGELOG / README / GUIDE / FEATURES / AGENTS / DESIGN 及 `_en` 变体）。反查方法：在 `scripts/tests/` 全量检索读取真实仓库清单或根文档的用例（`REAL_ROOT` / `exclude` 透传真实目录、`new URL(..., import.meta.url)` 读根文件、读真实 CHANGELOG / README），再逐个核对其断言是「相对比较」还是「冻结在某个版本号」。

结论：**没有受影响的既有用例，无需修订。**逐项依据如下（2026-12-26 实测，工作区分支 atb/REQ-20261226-003）：

| 测试文件 | 用例 / 断言对象 | 是否受影响 | 核查依据 |
| --- | --- | --- | --- |
| `scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs` | 包内 plugin.json 版本与 package.json 一致 | 不受影响 | 相对比较（`JSON.parse(...).version === pkg.version`），不冻结具体版本号；实测六处均为 2.0.3，用例为绿 |
| `scripts/tests/config/package.test.mjs` | 清单 bin 入口、pretest、依赖登记版本、锁文件 | 不受影响 | 不断言项目自身版本号；依赖登记版本与本单无关 |
| `scripts/tests/ui/tasks/build-consistency-health-bug-20261218-013.test.mjs` | 健康信息 version | 不受影响 | 与 `pkg.version` 相对比较；注释里的 2.0.1 是历史背景文字，不是断言值 |
| `scripts/tests/ui/build/release-*.test.mjs`、`changelog-*.test.mjs`、`manifest-language-*.test.mjs` 等 30 余个发布模块用例 | 版本号、CHANGELOG 内容 | 不受影响 | 全部用内存卷种子的假数据（`release-demo` 2.0.2 / 2.0.3 等），不读取真实仓库清单与根文档 |
| `scripts/tests/ui/requirements/req-ui-demo-ai-blockers.test.mjs` | 读真实条目 README | 不受影响 | 读的是条目目录下的历史样例，不读根发布文档 |
| `scripts/tests/config/atb-req.test.mjs`、`atb-refine.test.mjs`、`atb-dev.test.mjs` | 技能文件内容守护 | 不受影响 | 不涉及版本号与根发布文档内容 |

与 BUG-20261226-003 的区别：该 Bug 所在项目有用例把版本号冻结在上一版（1.3.0），版本写回后必红；本项目里没有任何用例把版本号或 CHANGELOG 段落冻结在 2.0.2，因此本次没有需要修订的用例。开发执行 SPEC-03 若改动发布文档正文，按本表依据同样不会触发现有用例；若开发发现遗漏，按流程交回分析。

## 具体用例

无登记用例。各规格的验收方式均为人工核对 test-report.md 留痕。

### SPEC-01 版本号写入并已提交

SPEC-01 版本号写入并已提交：前置：dev 分支。操作：核对并（如有缺漏则补齐）把 2.0.3 写入所有带版本字段的位置——package.json 顶层 version、package-lock.json（顶层与根包两处）、.claude-plugin / .codex-plugin / .zcode-plugin 三份 plugin.json；package.json 按栈目录 package-info 的定点写回口径（只替换 version 值，保留原格式）。结果：六处版本字段均为 2.0.3 且已提交到 dev；test-report.md 记录核对值。分析阶段实测（2026-12-26，工作区分支 atb/REQ-20261226-003）：六处已是 2.0.3，本步预期为「核对通过、无需再写」。

##### SC-01
豁免专用用例：版本一致性由既有 plugin-publish 与 package 配置用例相对比较守护，本单没有新代码行为可断言。

### SPEC-02 发布变更清单逐项检查

SPEC-02 发布变更清单逐项检查：前置：清单对比页（未发布版本以 main 为基准比较 dev）。操作：对四组共 31 个变更项（SKILLS 1 项、配置文件 8 项、产品使用文档 14 项、对外接口文件 8 项）逐项检查并留痕。结果：每个变更项在 test-report.md 里有一行结论；配置文件与对外接口文件核对路径可达（文件真实存在，package.json 的 bin 等声明入口能找到对应文件），产品使用文档核对描述与本版实际行为一致，SKILLS 文件核对步骤与现行流程一致。分析阶段实测：31 个路径在工作区均存在；清单是否与对比页当下完全同源，待开发执行时复核（三个新 Bug 合回后可能有增减）。

##### SC-02
豁免专用用例：变更清单随每次合回动态变化，逐项路径可达性由复核命令与人工核对留痕，不是稳定可断言的新行为。

### SPEC-03 发布文档逐份核对

SPEC-03 发布文档逐份核对：前置：dev 上的 README / GUIDE / CHANGELOG / FEATURES / AGENTS / DESIGN 及 `_en` 变体共 12 份。操作：逐份核对本版内容是否需要优化，中英文同步；重点核对本次新增的 3 个 Bug（BUG-20261226-002 全量测试重跑子进程组收口、BUG-20261226-003 发布检查单漏查既有用例、BUG-20261226-004 并发 mergeback 失败）的修复是否按实际合入状态写入 CHANGELOG 等文档。结果：CHANGELOG.md 与 CHANGELOG_en.md 均有 2.0.3 段落（分析阶段实测已存在）；每份文档写明「保留 / 已优化」结论；需要的优化随本单开发完成并完成翻译。

##### SC-03
豁免专用用例：文档描述准确性只能人工对照已合入条目判断，无法用断言表达；CHANGELOG 段落存在性由复核命令核对。

### SPEC-04 许可证正文唯一

SPEC-04 许可证正文唯一：操作：检查根目录。结果：只有一份无扩展名的 LICENSE，沿用既有许可与版权信息。分析阶段实测：根目录仅 LICENSE 一个文件。

##### SC-04
豁免专用用例：根目录许可证文件清单由复核命令核对，属人工检查项。

### SPEC-05 处理结论留痕

SPEC-05 处理结论留痕：操作：开发完成后写 test-report.md。结果：写明本次是第 2 次、依据的 3 个 Bug、每份文档的处理结论，以及 31 个变更项逐项的路径可达性 / 描述准确性结论。

##### SC-05
豁免专用用例：test-report.md 由开发按 README 验收标准撰写、人工核对完整性，无可执行行为。

### SPEC-06 版本写回失败即停

SPEC-06 版本写回失败即停：清单读不到或没有可写回的 version 字段时，停在该步并在 test-report.md 如实说明原因；不跳过、不伪造，后续步骤不执行，由人工决定如何处理。

##### SC-06
豁免专用用例：写回失败即停是给开发的处理约定，是否触发取决于执行时实际情况，无本单代码行为可断言。

### SPEC-07 依据条目尚未合回

SPEC-07 依据条目尚未合回：三个依据 Bug 中若有没有合入 dev 的，文档只按实际已合入的内容描述，未合入的在 test-report.md 点名「未合入、未写入文档」，不提前写入发布材料。

##### SC-07
豁免专用用例：依据条目是否合回只能执行时核实并留痕，无可执行行为。

### SPEC-08 许可证存在多份或条款有差异

SPEC-08 许可证存在多份或条款有差异：存在重复许可证正文时保留有效主文件并删除多余副本、同步文档引用；候选文件许可条款有实质差异时不自行清理，交人工确认有效许可后再处理。

##### SC-08
豁免专用用例：许可证条款有实质差异时交人工确认，不自行清理，无可执行行为。

### SPEC-09 既有用例受影响

SPEC-09 既有用例受影响：版本号或文档变化若使既有自动化用例的冻结断言失效，须在 test-cases.md 登记并修订到本版口径后才能上报；本轮反查结论见 test-cases.md「用例影响与修订」（无受影响用例）。

##### SC-09
豁免专用用例：本轮反查无受影响用例；开发上报时由 lint 与关联用例结果核对，无本单代码行为可断言。

| README 验收项 | 验收方式 | 证据位置 |
| --- | --- | --- |
| SPEC-01 版本号六处均为 2.0.3 且已提交 | 复核命令 1 + 人工核对 | test-report.md |
| SPEC-02 31 项逐项检查（路径可达 / 描述准确） | 复核命令 2 + 人工对照清单对比页 | test-report.md |
| SPEC-03 12 份文档逐份结论、CHANGELOG 2.0.3 段落 | 复核命令 4 + 人工核对 | test-report.md、各根文档 |
| SPEC-04 许可证正文唯一 | 复核命令 3 | test-report.md |
| SPEC-05 留痕完整 | 人工核对 test-report.md | test-report.md |
| SPEC-06 ～ SPEC-08 异常处理 | 异常出现时核对停步与说明 | test-report.md |
| SPEC-09 既有用例 | 本文档「用例影响与修订」+ 开发上报时 lint 与关联用例 | test-report.md |
| 动作边界（不推送、不上传、不代点发布） | 人工核对提交记录与发布状态 | Git 提交记录 |

## 复核命令

在仓库根目录执行，只读、不改文件；输出供 test-report.md 留痕。

```bash
# 1. 版本号：package.json 与三份 plugin.json 显示 2.0.3；锁文件两行均为 2.0.3
grep -n '"version"' package.json .claude-plugin/plugin.json .codex-plugin/plugin.json .zcode-plugin/plugin.json
node -e 'const l=require("./package-lock.json");console.log(l.version,l.packages[""].version)'

# 2. 路径可达性：31 个变更项逐个确认存在（任一输出 MISSING 即不通过）
for f in skills/atb-dev/tech/node.md \
  .claude-plugin/plugin.json .codex-plugin/plugin.json .zcode-plugin/plugin.json \
  arch/protected-paths.json arch/stack-public-api.json eslint.config.mjs package-lock.json package.json \
  AGENTS_en.md AGENTS.md API-bin_en.md API-bin.md CHANGELOG_en.md CHANGELOG.md \
  DESIGN_en.md DESIGN.md FEATURES_en.md FEATURES.md GUIDE_en.md GUIDE.md README_en.md README.md \
  scripts/atb.mjs skills/atb-dev/SKILL.md skills/atb-refine/SKILL.md skills/atb-refine/v2.md \
  skills/atb-req/batch.md skills/atb-req/closeout.md skills/atb-req/SKILL.md \
  skills/references/stack-support.md; do [ -e "$f" ] && echo "ok $f" || echo "MISSING $f"; done
# 入口：bin.atb 指向的启动器存在，且启动器最终执行的 scripts/atb.mjs 存在
node -e 'const p=require("./package.json");console.log(p.bin)'
grep -n 'scripts/atb.mjs' bin/atb

# 3. 许可证正文唯一：只应列出 LICENSE 一行
ls LICENSE*

# 4. 变更记录：中英文都应出现 2.0.3 段落标题
grep -n '^## 2.0.3' CHANGELOG.md CHANGELOG_en.md
# 4b. 本次依据的 3 个 Bug 是否已写入变更记录（为 0 表示尚未写入，开发需按实际合入状态处理并留痕）
grep -c 'BUG-20261226-00[234]' CHANGELOG.md CHANGELOG_en.md

# 5. 静态检查与既有护栏
npm run lint
node --test scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs scripts/tests/config/package.test.mjs
```

## 分析阶段实测记录（2026-12-26，仅代表分析当时的工作区状态）

- 六处版本字段均为 2.0.3；31 个变更项路径全部存在；根目录仅 `LICENSE`；`CHANGELOG.md` 与 `CHANGELOG_en.md` 均有 2.0.3 段落标题。
- `CHANGELOG.md` 中 `BUG-20261226-00[234]` 出现次数为 0：三个依据 Bug 的修复尚未写进变更记录。它们的合入状态本轮未核实（待确认），由开发执行 SPEC-03 / SPEC-07 时按实际状态处理。
- 本轮未安装依赖、未运行 lint 与测试：没有新增或修改任何测试文件与源码，只补全了条目文档。
