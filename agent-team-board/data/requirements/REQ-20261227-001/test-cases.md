# 测试用例 — REQ-20261227-001 2.0.3 发布检查第 3 次

> 本条目是发布检查记录单（看板自动创建、标题形如「2.0.3 发布检查第 3 次」）。它以**人工检查**为验收方式，
> 本轮分析按发布检查类条目口径声明无红灯用例，文档中不登记任何 code-ref 引用块。
> 无红灯声明只豁免「新登记红灯用例」，不豁免既有用例的反查义务——反查结论见「用例影响与修订」。

## 用例统计

- 自动化用例总数：0（本轮无新增登记用例，文档中没有 code-ref 引用块）。
- 不登记红灯用例的原因：本单是版本从不稳定变为稳定时看板自动创建的检查记录单，描述经人工收窄为一项动作——把 litenvi-node 与 atb-eslint-plugin 改为 1.4.0。该动作的升级本体已由 REQ-20261226-006 合入 dev 并在它自己的条目里完成验证（全新目录 `npm ci`、lint、关联用例），本单剩余工作是核对（依赖声明、登记键、锁文件、发布文档计数）与结论留痕。每一步的验收对象都是可直接核对的事实（清单字段值、锁文件条目、CHANGELOG 计数、test-report.md 内容），人工照 README「验收标准」逐条勾选即可判断；为它写用例只会复述核对命令的固定结果，不构成本单新行为的有效红灯。发布检查类条目的「每项规格至少一个用例引用」要求随无红灯声明一并豁免。
- 用例影响：本轮无新增、无修改、无删除。既有用例反查结论为「无受影响用例」，依据见下节。
- 既有护栏（不属于本单登记，归属各自原条目，仅供开发与人工核对参考）：`scripts/tests/config/package.test.mjs`（清单依赖声明、登记键与锁文件守护，REQ-20261226-006 升级时已随升级修订为 1.4.0）、`scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs`（包内三份 plugin.json 与 npm 包版本一致）、`scripts/tests/ui/tasks/build-consistency-health-bug-20261218-013.test.mjs`（健康信息 version 与 package.json 一致）。

## 用例影响与修订（既有用例反查结论）

反查对象是本单规格可能改动的两样东西：**依赖版本相关文件**（`package.json`、`package-lock.json`——本单预期只核对、不改）与**发布文档内容**（CHANGELOG 计数更新，可能补写要点）。反查方法：在 `scripts/tests/` 全量检索读取真实仓库清单或根文档的用例（读真实 CHANGELOG、冻结依赖版本断言、相对比较版本号），逐个核对断言是「相对比较」「与本单口径一致的冻结值」还是「会被本单改动打破的值」。

结论：**没有受影响的既有用例，无需修订。**逐项依据如下（2026-12-27 实测，工作区分支 atb/REQ-20261227-001，与 dev 最新提交一致）：

| 测试文件 | 用例 / 断言对象 | 是否受影响 | 核查依据 |
| --- | --- | --- | --- |
| `scripts/tests/config/package.test.mjs` | 清单依赖声明、「//」登记键两行、锁文件条目冻结 1.4.0（SC-01 ～ SC-03 等） | 不受影响 | REQ-20261226-006 升级时已把断言修订为 1.4.0 并随升级合入 dev（实测 `REGISTERED_VERSION = '1.4.0'`，第 371 ～ 379 行逐字断言 1.4.0）；本单核对口径与之完全一致、不动依赖，用例保持绿 |
| `scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs` | 包内 plugin.json 版本与 package.json 一致 | 不受影响 | 相对比较（`JSON.parse(...).version === pkg.version`），不冻结具体版本号 |
| `scripts/tests/ui/tasks/build-consistency-health-bug-20261218-013.test.mjs` | 健康信息 version | 不受影响 | 与 `pkg.version` 相对比较，不冻结版本号 |
| `scripts/tests/ui/tasks/manifest-language-downstream-req-20261218-014.test.mjs`、`scripts/tests/ui/build/release-check-auto-accept-req-20261218-013.test.mjs`、`scripts/tests/ui/requirements/product-docs-req-20261215-005.test.mjs`（全量检索命中的 3 个含 CHANGELOG 字样的用例） | CHANGELOG 字符串 | 不受影响 | 全部用内存卷夹具自带的 CHANGELOG 字符串（如 `'# 更新记录\n\n- 2.0.0：初始版本。\n'`）或文档清单常量，不读取真实根 CHANGELOG；本单改真实文档计数不影响它们 |
| 其余 `scripts/tests/ui/build/release-*`、`changelog-*`、`manifest-language-*` 等发布模块用例 | 版本号、CHANGELOG 内容 | 不受影响 | 全部用内存卷种子的假数据（`release-demo` 等），不读取真实仓库清单与根文档（与第 2 次检查 REQ-20261226-003 的反查结论一致，本轮抽样复核未发现例外） |

开发执行 SPEC-03 若更新 CHANGELOG 计数或补写升级要点，按本表依据不会触发现有用例；若开发发现遗漏，按流程交回分析。

## 具体用例

无登记用例。各规格的验收方式均为人工核对 test-report.md 留痕。

### SPEC-01 依赖声明与登记键为 1.4.0

SPEC-01 依赖声明与登记键为 1.4.0：前置：dev 检出的条目工作区。操作：核对 `package.json` 的 `dependencies.litenvi-node` 与 `devDependencies.atb-eslint-plugin` 逐字为 `1.4.0`（纯 x.y.z 精确版本，不带 `^`、`~`、`latest`，不是 `file:` / `link:`），且「//」登记键「当前写法登记」两行 `dependencies.litenvi-node=1.4.0`、`devDependencies.atb-eslint-plugin=1.4.0` 与真实依赖分组逐字一致。结果：四处一致，并在 test-report.md 记录核对值。分析阶段实测（2026-12-27，工作区分支 atb/REQ-20261227-001，与 dev 最新提交一致）：四处均已是 1.4.0，本步预期为「核对通过、无需再改」。

##### SC-01

豁免专用用例：清单声明、登记键与锁文件的一致性由既有 config 守护用例（`package.test.mjs`）真实断言且已随 REQ-20261226-006 修订，本单是核对动作，没有新代码行为可断言。

### SPEC-02 锁文件一致且无本地链接残留

SPEC-02 锁文件一致且无本地链接残留：操作：核对 `package-lock.json`——`packages[""]` 的两条生态依赖声明与清单逐字一致；`packages` 里没有以 `../` 开头的键、没有 `link: true` 的条目；顶层 `node_modules/litenvi-node` 与 `node_modules/atb-eslint-plugin` 条目版本均为 1.4.0；插件自带嵌套 `node_modules/atb-eslint-plugin/node_modules/litenvi-node` 1.2.0 保留，不算残留。结果：全部满足并留痕。分析阶段实测：`../` 键 0 个、`link` 条目 0 个、两处声明与顶层条目均 1.4.0、嵌套 1.2.0 在。

##### SC-02

豁免专用用例：锁文件形态由既有守护用例（`package.test.mjs` 锁文件用例）断言，本单复核结果由复核命令与人工核对留痕，不是稳定可断言的新行为。

### SPEC-03 发布文档与本次变更一致

SPEC-03 发布文档与本次变更一致：逐份核对 README、GUIDE、CHANGELOG、FEATURES、AGENTS、DESIGN 及 `_en` 变体共 12 份发布文档中与「依赖升级」相关的内容。①其余 10 份不写依赖版本号，核对后无需修改（分析阶段实测：只有 AGENTS.md 提到「已引入 litenvi-node」，无版本号）；②`CHANGELOG.md` 与 `CHANGELOG_en.md` 2.0.3 段落的「共合入 25 项需求与 71 项缺陷修复」计数已过时——REQ-20261226-006 合入后本版需求为 26 项（排除 REQ-20261226-001、REQ-20261226-003 两份检查单本身），缺陷仍为 71 项；以看板版本计划详情页当前显示复核后，随本单把两处计数更新为 26/71 并中英同步；③1.4.0 升级要点是否写入 2.0.3 变更记录由人工定夺（REQ-20261226-006 留给人工的决定），开发在 test-report.md 写明「当前未写入」的事实与写入 / 不写入各自的影响，人工验收时给结论；人工要求写入时随本单补写并完成翻译。

##### SC-03

豁免专用用例：文档描述准确性只能人工对照已合入条目与看板页面判断，无法用断言表达；计数更新有无触发现有用例的反查依据见上文「用例影响与修订」（无用例读真实根 CHANGELOG）。

### SPEC-04 处理结论留痕

SPEC-04 处理结论留痕：开发完成后写 test-report.md：本次是第 3 次、范围经人工收窄（描述整体替换，git 留痕 bbc773062）、SPEC-01 ～ SPEC-03 逐项核对结论、CHANGELOG 计数更新前后的值、升级要点的人工结论，以及异常是否触发的说明。

##### SC-04

豁免专用用例：test-report.md 由开发按 README 验收标准撰写、人工核对完整性，无可执行行为。

### SPEC-05 核对发现不一致即修复或如实留痕

SPEC-05 核对发现不一致即修复或如实留痕：依赖声明、登记键或锁文件任一与 1.4.0 口径不符时，按 `package.json`「//」登记键「升级依赖版本」一节的五步在本单工作区修复（`npm install <包名>@1.4.0 --save-exact`，不得只手改清单）；看板版本计划详情页计数取不到、或与运行时状态核算对不上时，如实记录两处数字并交人工定夺，不编造数字、不跳过。

##### SC-05

豁免专用用例：是否触发取决于执行时的实际状态（分析阶段实测均为已满足），触发后的修复路径沿用 REQ-20261226-006 已验证的五步做法，无本单新代码行为可断言。

### SPEC-06 既有用例受影响

SPEC-06 既有用例受影响：开发按 SPEC-03 更新 CHANGELOG 计数或补写升级要点前，反查确认无用例读取真实根 CHANGELOG（依据见 test-cases.md「用例影响与修订」）；开发过程中若发现新的受影响用例，先修订到与实际行为一致再上报，不弱化断言。

##### SC-06

豁免专用用例：本轮反查无受影响用例（依据见「用例影响与修订」表）；开发上报时由 lint 与关联用例结果核对，无本单代码行为可断言。

| README 验收项 | 验收方式 | 证据位置 |
| --- | --- | --- |
| SPEC-01 依赖声明与登记键 1.4.0 | 复核命令 1 + 人工核对 | test-report.md |
| SPEC-02 锁文件形态 | 复核命令 2 + 人工核对 | test-report.md |
| SPEC-03 计数 26/71、要点人工结论、其余文档保留 | 复核命令 4、5 + 人工对照看板页面 | test-report.md、CHANGELOG 中英 |
| SPEC-04 留痕完整 | 人工核对 test-report.md | test-report.md |
| SPEC-05 ～ SPEC-06 异常处理 | 异常出现时核对修复与留痕 | test-report.md |
| 动作边界（不推送、不上传、不代点发布、不改版本字段与源码） | 人工核对提交记录与发布状态 | Git 提交记录 |

## 复核命令

在仓库根目录执行，只读、不改文件；输出供 test-report.md 留痕。

```bash
# 1. 依赖声明与登记键：两条声明应为 1.4.0，两行登记各应命中一次
node -e 'const p=require("./package.json");console.log("litenvi-node:",p.dependencies["litenvi-node"],"atb-eslint-plugin:",p.devDependencies["atb-eslint-plugin"])'
grep -c 'dependencies.litenvi-node=1.4.0' package.json
grep -c 'devDependencies.atb-eslint-plugin=1.4.0' package.json

# 2. 锁文件形态：两处声明与顶层条目 1.4.0，嵌套 1.2.0 保留，../ 键与 link 条目应为 0
node -e 'const l=require("./package-lock.json");console.log("声明",l.packages[""].dependencies["litenvi-node"],l.packages[""].devDependencies["atb-eslint-plugin"]);console.log("顶层",l.packages["node_modules/litenvi-node"].version,l.packages["node_modules/atb-eslint-plugin"].version);console.log("嵌套",l.packages["node_modules/atb-eslint-plugin/node_modules/litenvi-node"].version);console.log("../键",Object.keys(l.packages).filter(k=>k.startsWith("../")).length,"link",Object.values(l.packages).filter(v=>v.link===true).length)'

# 3. 版本字段仍为 2.0.3（上下文复核：依赖升级不应动版本字段）
grep -n '"version"' package.json .claude-plugin/plugin.json .codex-plugin/plugin.json .zcode-plugin/plugin.json
node -e 'const l=require("./package-lock.json");console.log(l.version,l.packages[""].version)'

# 4. CHANGELOG 计数与升级要点：与看板版本计划详情页当前合入数对照后更新为一致值
grep -n '共合入' CHANGELOG.md CHANGELOG_en.md
# 4b. 升级要点是否写入：两处都应无输出（0 = 2.0.3 段落内无 litenvi-node 提及、全文无 1.4.0）；
#     注意 litenvi-node 在 2.0.2 段落另有一处底座迁移表述，不能拿全文计数判断
grep -c '1\.4\.0' CHANGELOG.md CHANGELOG_en.md
awk '/^## 2\.0\.3/{f=1} /^## 2\.0\.2/{f=0} f' CHANGELOG.md | grep -c 'litenvi-node'
awk '/^## 2\.0\.3/{f=1} /^## 2\.0\.2/{f=0} f' CHANGELOG_en.md | grep -c 'litenvi-node'

# 5. 其余发布文档不含依赖版本号（应无输出，即核对为「保留」）
grep -n 'litenvi-node@[0-9]\|atb-eslint-plugin@[0-9]\|1\.4\.0' README.md GUIDE.md FEATURES.md AGENTS.md DESIGN.md README_en.md GUIDE_en.md FEATURES_en.md AGENTS_en.md DESIGN_en.md

# 6. 既有护栏（本单不改代码，应全绿）
npm run lint
node --test scripts/tests/config/package.test.mjs
```

## 分析阶段实测记录（2026-12-27，工作区分支 atb/REQ-20261227-001，与 dev 最新提交 bbc773062 一致，仅代表分析当时的状态）

- SPEC-01 事实：`dependencies.litenvi-node` 与 `devDependencies.atb-eslint-plugin` 均逐字为 `1.4.0`；登记键「当前写法登记」两行与真实分组逐字一致。
- SPEC-02 事实：锁文件 `../` 键 0 个、`link: true` 条目 0 个；`packages[""]` 两声明与清单一致；顶层两包条目均 1.4.0；插件嵌套 litenvi-node 1.2.0 保留（atb-eslint-plugin 自身声明的私有依赖，不算残留）。
- 上下文事实：package.json、三份 plugin.json 与锁文件两处的版本字段均为 2.0.3，依赖升级未动版本字段。
- SPEC-03 事实：CHANGELOG 中英 2.0.3 段落均存在；「共合入 25 项需求与 71 项缺陷修复」写于第 2 次检查时。按运行时状态文件核算（排除 REQ-20261226-001、REQ-20261226-003 两份检查单本身）：REQ-20261226-006 合入后本版需求为 26 项、缺陷仍为 71 项，需求计数需更新。注意：本地版本计划数据文件的条目快照止于 12-25 合入，未含 12-26 之后的合入，计数以看板版本计划详情页当前显示为准复核。1.4.0 升级要点未写入：两份 CHANGELOG 全文均无「1.4.0」，2.0.3 段落内无 litenvi-node 提及（全文唯一的 litenvi-node 在 2.0.2 段落的测试底座迁移表述），写入与否待人工定夺（REQ-20261226-006 留给人工）。
- 其余 10 份发布文档（README / GUIDE / FEATURES / AGENTS / DESIGN 及 `_en` 变体，API-bin 不在标准核对清单内）实测不含依赖版本号表述，核对结论为「保留」。
- 既有用例反查：无用例读取真实根 CHANGELOG（检索命中的 3 个用例全部使用内存夹具字符串）；`package.test.mjs` 冻结断言已随 REQ-20261226-006 修订为 1.4.0 并合入，与本单口径一致。无受影响用例。
- 本轮未安装依赖、未运行 lint 与测试：没有新增或修改任何测试文件与源码，只补全条目文档；相关证据以 REQ-20261226-006 已留痕的验证结论（全新目录 `npm ci` 成功、lint 0 错 0 警、关联用例全过）与本单复核命令为准。
