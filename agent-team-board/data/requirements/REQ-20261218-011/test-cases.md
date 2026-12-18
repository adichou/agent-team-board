# 测试用例 — REQ-20261218-011 技术栈单文件接入：栈目录改为静态路由，取消动态加载

> 分析轮（litenvi v2）：只登记本单新行为的红灯用例；护栏用例不登记。本单是模块装配方式的结构性重构，对外行为不变——除 exports 守护 1 例红灯外，其余规格无合规可测入口，豁免理由见各规格条目；受影响的 18 例已确认用例在本轮直接修订或处置（见下方处置表），不把用例修改留到开发阶段。

## 用例统计

- 本轮新登记红灯用例：**1 条**（SC-06-01，`scripts/tests/config/package.test.mjs` · `testManifestDeclaresNoExportsFace`）——实现前真实红（ERR_ASSERTION：主分支清单仍声明 6 条 stack-support exports 子路径），REQ-20261218-011 实现后转绿。
- 其余规格：无专用可执行用例（各规格条目内写豁免行），引用块按映射核验通道要求复用 SC-06-01 登记，见各条目内的引用登记说明。
- 受影响既有用例：**18 例**（REQ-20261218-002 的 lang-router 6 例与加载器 6 例、REQ-20261218-005 的 lintest-info 6 例）——修订 6 例、作废删除 6 例、转移删除 6 例，处置表见下。
- 关联条目文档修订：REQ-20261218-002 / 003 / 004 / 005 的 README 与 test-cases.md 已按本单口径同步修订（SPEC-08），002 的 test-cases.md 同步更新受影响条目与引用去向。
- 本轮实际执行（工作区 /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-011，基线为主分支 fix-timer）：
  - `npm run lint`：0 错 0 警（修订 lang-router 用例、新增 exports 守护用例、删除两份作废用例文件后）。
  - `node --test scripts/tests/bin/loop/lang-router-req-20261218-002.test.mjs`：6/6 绿（修订后仅经 CLI 断言，方法名与文件不变）。
  - `node --test scripts/tests/config/package.test.mjs`：8 绿 + 2 红——SC-06-01 为本单预期红灯（ERR_ASSERTION，exports 段在位）；另一红为 BUG-20261218-003 既有失败（打包 skills 文档出现完整单号，基线复核同红，与本单无关）。

### 受影响既有用例处置表（18 例）

| 原用例（条目 · 编号） | 原文件 · 方法 | 原断言入口 | 处置 | 依据 |
| ---- | ---- | ---- | ---- | ---- |
| REQ-20261218-002 · SC-01-01、SC-02-01 ～ SC-02-04、SC-08-01（6 例） | `scripts/tests/bin/loop/lang-router-req-20261218-002.test.mjs`（方法名不变：testPureJsProjectRoutesToJs / testTypeScriptProjectHitsBoth / testSwiftProjectRoutesToSwift / testMixedProjectHitsAll / testBrokenManifestTreatedAsUndeclared / testUnrecognizedProjectReturnsEmpty） | 守护式动态导入 lang-router.mjs 后直调 `getLanguages` / `getLanguage` 断言返回值 | **修订保留**：删除模块直调，改经真实 `atb loop prompt` 的退出码、引入判定行与技术栈标注断言；SC-08-01 改用无清单项目世界；世界夹具默认剔除复制自真实清单的 typescript 依赖（修正「未声明 typescript」前提，同 BUG-20261218-002 在相邻夹具上的既有问题）。修订后 6/6 绿 | SPEC-08（lang-router 导出改 i_ 前缀后非入口面，测试不得直引生产 i_ 导出） |
| REQ-20261218-002 · SC-06-01、SC-05-01（=SC-06-02）、SC-04-01、SC-05-02、SC-05-03、SC-05-04（6 例，5 个方法） | `scripts/tests/bin/commands/stack-support-load-req-20261218-002.test.mjs`（本轮已删除） | 在真实磁盘伪造栈目录（登记表 + 栈文件）后直调 `loadStackSupport`，断言报错信息 | **作废删除**：动态加载、语言登记表、目录名大小写校验、可注入伪造目录随静态路由取消，行为不复存在；入口正常路径守护并入 lang-router 组与本单 SPEC-04 语义（启动门禁静态核对），版本与必选方法核对改由门禁按路由表逐项核对 | SPEC-05 / SPEC-07（该行为已由规格证明取消） |
| REQ-20261218-005 · SC-01 ～ SC-06（6 例） | `scripts/tests/bin/stack/lintest-info-req-20261218-005.test.mjs`（本轮已删除） | 动态导入 `{js,ts,swift}/lintest-info.mjs` 取裸名导出（`version`、`testOne`、`parseResults` 等）直调 | **转移删除**：契约导出统一 i_ 前缀后该断言入口违反 `atb/no-out-of-level-access`，且模板行为在本单实现后仍无生产使用方（调用方迁移在使用方接入条目），无合规可测入口；模板行为断言（命令形态、TAP 解析、TS 运行器推导、Swift 目标与插件切换、方法名转义与根内路径安全）转入未覆盖范围 UC-01 | SPEC-02 / SPEC-08（访问入口被本单取消，替代验证在使用方接入条目，非弱化或放弃） |

### 执行命令

```bash
node --test scripts/tests/bin/loop/lang-router-req-20261218-002.test.mjs
node --test scripts/tests/config/package.test.mjs
npx eslint scripts/tests/bin/loop/lang-router-req-20261218-002.test.mjs scripts/tests/config/package.test.mjs --max-warnings 0
npm run lint
```

## 场景登记

- SCEN-01 包入口面收缩：exports 段移除后清单不再声明栈目录入口，包内协作一律包内相对导入（对应：SPEC-06 SC-06）
- SCEN-02 契约文件改 i_ 前缀后，模板行为的直接断言入口取消，覆盖待使用方接入后承接（处置：UC-01）
- SCEN-03 静态路由下启动门禁的失败路径不可注入，改由门禁静态核对与改动现场即时暴露（处置：UC-02）

## 具体用例

### SPEC-01 静态路由与按语言分发

静态路由与按语言分发：`scripts/lib/stack-support/` 以静态 import 固定导入 js / ts / swift 三个栈目录现存的全部契约文件（本单为三份 `lintest-info.mjs`；后续接入条目按同一口径追加），在路由文件内按语言名（`js` / `ts` / `swift`）用 switch 固化分发，提供按语言返回该语言栈对象的包内路由接口（i_ 前缀导出，调用方为生产代码）；栈对象按栈文件类型分组，每组含 `version` 与该文件全部契约方法，**方法名保持裸名**（如 `testOne`、后续的 `getName`），只有契约文件的模块导出名加 i_ 前缀（如 `i_testOne`）；未登记语言返回空，调用方按未识别处理，不抛错。新增语言只需新增栈目录文件，并在路由文件增加一行静态导入与一个 case；不得出现运行时目录扫描、动态 `require` / `import()` 或语言登记表。

豁免专用用例：静态路由是包内模块装配方式，运行时无独立可观测行为——对外表现为「命令入口行为不变」，由 SPEC-04 的启动门禁、REQ-20261218-002 修订后用例（CLI 标注回归，引用见该条目 test-cases.md）与全量测试承载；路由返回的栈对象在本单实现后仍无生产使用方（使用方接入在 REQ-20261218-006 / 007 / 008 与调用方迁移），无合规可红灯断言入口，不硬凑（见 UC-01）。

引用登记说明：规格映射核验要求每项规格条目至少一个用例引用；本单唯一新登记红灯用例是 SC-06-01（SPEC-06），以下引用块为核验通道要求的复用登记，不作为本规格的行为验证。

```code-ref-js
{
  "path": "scripts/tests/config/package.test.mjs",
  "method": "testManifestDeclaresNoExportsFace"
}
```

### SPEC-02 契约文件导出统一 i_ 前缀

契约文件导出统一 i_ 前缀：栈目录契约文件（本单为 `js/ts/swift/lintest-info.mjs`，既有 i_ 协作函数如 `i_swiftModeOf` 保持不变）的全部模块导出统一加 i_ 前缀（`version`、`lint`、`testOne`、`testFile`、`testAll`、`lintestAll`、`lintestAllWithCoverage`、`parseResults` 对应改 `i_` 前缀），文件私有实现（f_）不变；路由文件静态导入这些 i_ 导出并装配成裸名方法的栈对象——静态生产使用方由此成立，`atb/no-unused-exports` 与 `atb/no-wrong-access-level` 不再报错。后续接入条目（REQ-20261218-003 / 004 / 007）的契约文件按同一口径登记进路由。

豁免专用用例：导出级别与未使用导出由 ESLint 强制承载（`atb/no-wrong-access-level`、`atb/no-unused-exports`、`atb/no-out-of-level-access`），`npm run lint` 0 错 0 警即验收证据，不另设行为用例把源码检查搬回业务测试；栈对象行为无独立可观测入口（理由同 SPEC-01，见 UC-01）。

引用登记说明：同 SPEC-01，复用 SC-06-01 登记核验通道，不作为本规格的行为验证。

```code-ref-js
{
  "path": "scripts/tests/config/package.test.mjs",
  "method": "testManifestDeclaresNoExportsFace"
}
```

### SPEC-03 语言路由与调用方同步（行为不变）

语言路由与调用方同步（行为不变）：`lang-router.mjs` 的识别函数随导出整理改 i_ 前缀（如 `i_getLanguages` / `i_getLanguage`），`litenvi-policy.mjs` 的引用同步调整；项目技术栈识别规则与输出给 Agent 的技术栈标注文字完全不变。其余现有调用方（`case-run`、`confirm-store`、`batch`、`cron-tasks` 等经既有 i_ 协作函数取用栈能力的代码）本单不迁移，仍按现状直接引用契约文件的 i_ 协作函数；改经路由栈对象由使用方接入条目（REQ-20261218-006 / 007 / 008 与调用方迁移）承担。

豁免专用用例：本规格是行为不变回归——技术栈标注文字维持现状由 REQ-20261218-002 的已确认用例承载（本轮已修订为仅经 CLI 断言并在其条目文档登记，方法名未变、引用仍解析），其余调用方迁移不在本单范围，不重复登记绿灯用例。

引用登记说明：同 SPEC-01，复用 SC-06-01 登记核验通道，不作为本规格的行为验证。

```code-ref-js
{
  "path": "scripts/tests/config/package.test.mjs",
  "method": "testManifestDeclaresNoExportsFace"
}
```

### SPEC-04 启动门禁改静态核对

启动门禁改静态核对：`atb serve` 启动与 `atb refine next` / `atb loop prompt` 等命令入口保留启动门禁，改为按静态路由表逐项核对每个语言栈对象的每个栈文件组：`version` 为 `1`、必选方法齐全（必选方法表按栈文件类型登记：`lintest-info` → `testOne` / `testFile` / `testAll` / `lintestAll` / `lintestAllWithCoverage` / `parseResults`，`lint` 可选——swift 栈文件无 `lint` 不报错；`package-info`、`code-parser` 等新栈文件类型接入时按 REQ-20261218-002 已确认的必选方法表在同一机制下登记）。替代原按目录动态校验必选方法的逻辑——路由表本身就是那张表。

豁免专用用例：门禁的通过路径（命令入口正常）与失败路径（缺方法 / 版本不符时非 0 退出并指名）在静态路由下都无法从测试注入——契约文件在真实仓库内、静态导入不可替换，伪造坏栈目录的注入面随动态加载取消；通过路径由修订后的 REQ-20261218-002 用例与既有命令用例全量回归守护，失败路径转 UC-02 由改动现场与评审核对，不虚构红灯。

引用登记说明：同 SPEC-01，复用 SC-06-01 登记核验通道，不作为本规格的行为验证。

```code-ref-js
{
  "path": "scripts/tests/config/package.test.mjs",
  "method": "testManifestDeclaresNoExportsFace"
}
```

### SPEC-05 移除动态加载器、登记表与行内豁免

移除动态加载器、登记表与行内豁免：删除 `scripts/lib/stack-support/load-stack-support.mjs`（含其中 2 行人工特批的 `atb/no-business-imports-in-lib` 行内豁免）与 `registry.mjs`（语言登记表职责由静态路由表承载，新增语言不再有第三处登记点）。随动态加载取消，目录名大小写一致性、语言重复、登记表形态、可注入伪造目录等动态校验口径一并作废——文件名与语言分组由静态导入固定。

豁免专用用例：本规格是结构删除与校验口径作废，无运行时新行为——「文件不再存在」「无行内豁免」属源码形态检查，按本仓测试分工不由业务测试断言（不把变更固化为源码禁令），由 lint 0 错 0 警（动态 require 与行内豁免消失后 `atb/no-business-imports-in-lib` 自然通过）与评审核对承载；原加载器 6 例的作废依据见处置表。

引用登记说明：同 SPEC-01，复用 SC-06-01 登记核验通道，不作为本规格的行为验证。

```code-ref-js
{
  "path": "scripts/tests/config/package.test.mjs",
  "method": "testManifestDeclaresNoExportsFace"
}
```

### SPEC-06 清单不声明包入口面

清单不声明包入口面：移除 package.json 现有的 exports 段（6 个 `./stack-support/...` 子路径声明全部删除），且不新增 `main` 或其他入口面声明；栈目录文件不再对外公开为包入口。本仓当前没有按包名深导入本包的使用方（钩子按路径执行），移除不影响任何调用方；恢复深导入需求须另立条目评估并同步修订守护用例。

##### SC-06-01 清单不声明 exports 入口面

- 对应规格：SPEC-06（移除 exports 段且不新增 main 或其他入口面声明）。
- 前置数据：仓库真实 package.json（实现前仍声明 6 条 `./stack-support/...` exports 子路径）。
- 入口操作：config 分区守护读真实清单，断言 `exports` 与 `main` 均未声明。
- 独立观测：清单字段断言（ERR_ASSERTION 附实际 exports 内容），不只断言「移除成功」。
- 实现前红灯：主分支清单 exports 段在位，断言失败（ERR_ASSERTION）；REQ-20261218-011 实现后转绿。
- 修订依据：本例为 SCEN-01 的专用守护；恢复深导入需求时须另立条目并同步修订本例期望（用例注释已注明）。

```code-ref-js
{
  "path": "scripts/tests/config/package.test.mjs",
  "method": "testManifestDeclaresNoExportsFace"
}
```

### SPEC-07 门禁核对不通过即命令中止

门禁核对不通过即命令中止：启动门禁发现任一栈文件组缺 `version` 或必选方法时，命令非 0 退出并指出语言、栈文件类型与方法名，不允许带着不齐全的栈目录运行（承接 REQ-20261218-002 SPEC-09 的「启动即失败」语义）。静态路由下测试无法注入坏栈目录（契约文件在真实仓库内、静态导入不可替换），失败路径不再作为可注入用例覆盖，改由开发改动现场即时暴露：改坏任一契约文件，`npm run lint`（导出改动）或任一命令入口（方法缺失）立即失败。

豁免专用用例：失败路径在静态路由下不可注入（理由同 SPEC-04），转 UC-02，不虚构红灯。

引用登记说明：同 SPEC-01，复用 SC-06-01 登记核验通道，不作为本规格的行为验证。

```code-ref-js
{
  "path": "scripts/tests/config/package.test.mjs",
  "method": "testManifestDeclaresNoExportsFace"
}
```

### SPEC-08 受影响已确认用例的修订口径与关联条目文档同步

受影响已确认用例的修订口径与关联条目文档同步：REQ-20261218-002 的 lang-router 6 例修订为仅经 CLI 可观测入口断言（删除对 lang-router 模块的直接导入与公开接口直调，识别结果经 `atb loop prompt` 退出码、判定行与技术栈标注断言，文件名与方法名不变）；其加载器 6 例随动态加载取消作废删除（伪造栈目录、目录名大小写、登记表形态等注入面不再存在）；REQ-20261218-005 的 lintest-info 6 例的直接断言入口（动态导入契约文件取裸名导出）随 i_ 前缀统一取消，用例删除、断言转入未覆盖范围，待使用方接入条目（REQ-20261218-006 / 007 / 008 与调用方迁移）经使用方从命令行、页面等入口断言；测试不得访问生产侧 i_ 导出（`atb/no-out-of-level-access`），不硬凑可测入口。同步修订 REQ-20261218-002、003、004、005 条目文档中与动态加载、exports、必选方法表相关的规格描述与设计记录，并把 REQ-20261218-003、REQ-20261218-004 的开发复工前提改为「REQ-20261218-011 合回后进行」。

豁免专用用例：本规格的验证载体就是修订与处置本身——修订后的 6 例已在 REQ-20261218-002 条目 test-cases.md 登记并实测 6/6 绿，作废与转移的 12 例已在本文档处置表逐例留档；文档同步修订是纯文档工作，无运行时可观测行为，由评审核对。

引用登记说明：同 SPEC-01，复用 SC-06-01 登记核验通道，不作为本规格的行为验证。

```code-ref-js
{
  "path": "scripts/tests/config/package.test.mjs",
  "method": "testManifestDeclaresNoExportsFace"
}
```

## 未覆盖范围

- **UC-01 lintest-info 模板行为断言转移**：REQ-20261218-005 原 6 例覆盖的模板行为（`testOne` / `testFile` / `testAll` / `lintestAll` / `lintestAllWithCoverage` 命令形态、`parseResults` 真实形状 TAP 解析与零匹配、TS 运行器按声明优先推导与缺 tsx 点名、Swift 目标推导与 atb-lintest 插件切换、方法名正则转义与项目根外路径拒绝）在本单实现后暂无可测入口——契约导出 i_ 前缀后测试不得直引，模板又尚无生产使用方。承接方式：待使用方接入条目（REQ-20261218-006 / 007 / 008 与调用方迁移）让命令入口真实消费路由栈对象后，经使用方从命令行、页面等入口断言（各条目按其规格登记）。行为本身未被取消，本单不删规格只转移验证位置。（结论：不做——断言入口的取消是人工决策（2026-12-18 取消动态加载、导出统一 i_ 前缀）的直接结果，承接位置已定为使用方接入条目经使用方断言，本单不硬凑可测入口、不虚设红灯）
- **UC-02 启动门禁失败路径**：SPEC-07 的非 0 退出并指名行为无法从测试注入（坏栈目录不可伪造）。承接方式：门禁核对逻辑随实现落地，由开发改动现场即时暴露（改坏任一契约文件，lint 或任一命令入口立即失败）与评审核对；后续若出现可注入面（如第三方栈目录接入），另立条目补用例。（结论：不做——静态路由下坏栈目录不可注入是结构事实而非测试欠账，失败路径由静态门禁与改动现场即时暴露承接，不虚构红灯）
