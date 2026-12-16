# 测试用例 — REQ-20261216-018 清单对比的文件识别规则改为：技术栈默认规则读项目配置 + 接入者补充声明，补充项跨版本沿用

> v2（已引入 litenvi）开发口径：本单经人工接受后直接移入计划、未经 AI 分析轮，分析阶段未登记红灯用例；开发阶段按 v2 要求补齐并登记全部用例（18 例，登记时实现已完成、用例为绿——开发新增用例登记即绿属正常口径）。用例黑盒驱动真实看板服务与页面（litenvi 内存环境）：服务层用例直接请求生产 HTTP 接口，界面用例经真实页面操作。每例登记 code-ref-js 引用（path + method，测试回调具名）。
>
> 2026-12-16 交回分析修订轮：开发侧发现 REQ-20261215-004 的两个既有用例与本单已确认规格冲突（见文末「与既有用例的冲突说明」），由分析按规格修订后复测全绿；本单 18 例登记引用未改动（与领取记录逐字一致），本轮无新增红灯用例。
>
> 2026-12-17 分析轮（续跑收尾）：dev-17 合回时同步 dev 冲突（REQ-20261216-016 布局改版与本单改同一批文件），工作区三个实现文件残留未解决冲突标记、用例全部无法运行（见「用例统计」的运行状态说明与 design.md「合回冲突与整合交接」）。人工已决策（选②）：冲突解决归开发轮——开发在原工作区按 design.md 整合契约消除冲突后，以本文档登记的 18 例为验收合同复测并重新上报；分析侧不续跑复测，本轮只收尾交接文档，未新增用例、未改动测试文件与登记引用。

## 用例统计

- **总数：18 例**（服务端契约 13 例 + 页面契约 5 例；护栏用例不登记、不写进本文档）。
- 按测试文件：
  - `scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs`（13 例）：识别规则与补充声明的服务端契约（SPEC-01 ～ SPEC-04、SPEC-06 ～ SPEC-09 与异常流程）。
  - `scripts/tests/ui/build/release-diff-add-files-req-20261216-018.test.mjs`（5 例）：「添加文件」面板、补充标记与移出、未识别提示的页面契约（SPEC-01、SPEC-05 ～ SPEC-08 与异常流程）。
- **用例影响**：新增 18 / 保留 0 / 修改 0；修订既有用例 2（REQ-20261215-004 的 SC-01 / SC-02，由分析按本单规格修订，明细见文末「与既有用例的冲突说明与修订留档」）。
- **验证记录（2026-12-16，工作区）**：`npm run lint` 0 错误 0 警告；本单 18 例单跑全绿；界面用例（release-diff-add-files）单跑循环 3 遍全部通过；与相邻同族文件（release-info-tabs-req-20261215-004、release-diff-rules）并行跑一次 24/24 全绿。
- **修订轮验证记录（2026-12-16，分析）**：修订后的 `release-diff-req-20261215-004.test.mjs` 2/2 单跑全绿；与本单三个清单对比用例文件（release-diff、release-diff-rules、release-diff-add-files）并行跑一次 20/20 全绿；`npm run lint` 0 错误 0 警告。
- **运行状态（2026-12-17 分析轮，重要）**：dev-17 合回 dev 时同步冲突（run-20261216-1134 账本），停放现场在 `scripts/lib/release-inspect.mjs`、`scripts/web/actions/build.mjs`、`scripts/web/build.js` 残留未解决冲突标记；冲突未解决前看板服务无法启动，本单 18 例与关联既有用例全部在装配阶段失败（2026-12-17 实测 release-diff-rules 13 例 0/13，失败点全在 `f_ensureServer` 服务启动）——这是装配阻塞，不是红灯，也不代表实现回退。上面两条 2026-12-16 验证记录只对停放前的实现有效。冲突成因、两边必须同时保住的行为清单与整合契约见 design.md「合回冲突与整合交接（2026-12-17 分析轮）」；解决冲突需改业务源码，超出分析授权，人工已于 2026-12-17 决策选②——冲突解决与复测归开发轮：开发在原工作区按 design.md 整合契约消除冲突后，以上方登记的 18 例为验收合同复测跑绿并重新上报，分析侧不再续跑复测。
- **运行状态（2026-12-17 开发轮复测，冲突已解决）**：三文件冲突标记已全部消除（整合明细见 design.md「开发轮冲突整合与复测」），本登记 18 例 + 既有修订 2 例＝ 20/20 绿；`npm run lint` 0 错 0 警；页面用例（release-diff-add-files）单跑循环 3 遍全绿、四文件并行 26/26 绿。登记引用与用例代码本轮未改动。遗留跨单冲突（不属本单合同）：016 布局用例 SC-01 与 BUG-20261216-018 的 3 例仍按旧白名单断言，待分析按各单规格修订（明细见 design.md 同节）。

## 具体用例

### SPEC-01 三个来源，按优先级合并

三个来源，按优先级合并。 每个分类的路径集合 = ① 技术栈默认规则从项目配置文件里读出来的 + ② 用户在清单对比页面手动添加的。同一个路径两边都命中时只算一次，分类以用户添加时指定的为准。识别不出来、也没被手动添加的变更文件照旧不列入（内部实现、测试等）。

用例从两侧钉住：服务端验证「同一文件默认规则与补充都命中时只出现一次、分类以补充为准」，页面验证「添加后立即出现在对应分组」。识别不出来也没补充的文件不进三组，但会进「添加文件」面板的候选清单（extra），供用户手动归类。

```code-ref-js
{"path":"scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs","method":"testMergePrefersManualCategory"}
```

```code-ref-js
{"path":"scripts/tests/ui/build/release-diff-add-files-req-20261216-018.test.mjs","method":"testAddPanelAddsCheckedFile"}
```

##### SC-01 三来源合并且用户分类优先

场景：JS 项目 dev 相对 main 改 package.json（默认规则归配置）、新增 tools/gen-docs.mjs（默认规则不识别）；先把 package.json 补充为产品文档、tools/gen-docs.mjs 补充为公开接口，再请求清单对比。
输入：两条补充声明（POST /api/build/release-diff/declare）。
预期：package.json 只出现一次且在产品文档变更；配置变更为空；tools/gen-docs.mjs 在公开接口变更；补充清单逐条带路径与分类。

##### SC-14 添加文件面板勾选候选并添加到指定分组

场景：清单对比页签点右上「添加文件」，面板列出未归类候选，勾选 tools/gen-docs.mjs、选「产品文档变更」、点「添加」。
输入：勾选一个候选 + 分类单选。
预期：面板出现候选与三个分类单选；添加后该文件进产品文档变更分组并带「补充」标记与「移出」按钮，面板收起。

### SPEC-02 按技术栈选默认规则

按技术栈选默认规则。 看板根据项目里存在的清单文件判断技术栈，再套用对应的默认规则。一份项目同时命中多种时（例如根目录有 `package.json`、子目录里有 `Package.swift`），几种规则都适用。

用例构造根目录 package.json + 子目录 Package.swift 的多栈项目，验证两套规则同时生效、子目录清单的路径带包目录前缀。

```code-ref-js
{"path":"scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs","method":"testMultiStackRulesApplyTogether"}
```

##### SC-08 多栈并存时两种默认规则都适用

场景：根 package.json 声明 bin（bin/demo），子目录 sub/Pkg/Package.swift 声明可执行目标 app（Sources/App）；dev 相对 main 改 bin/demo、新增 sub/Pkg/Sources/App/Run.swift、改 sub/Pkg/Package.swift。
输入：两种清单文件并存的项目。
预期：bin/demo 与 sub/Pkg/Sources/App/Run.swift 都进公开接口变更；sub/Pkg/Package.swift 进配置变更（带包目录前缀）；stack 标记 js 与 swift 同时为 true。

### SPEC-03 JS / TS 项目的默认规则

JS / TS 项目的默认规则。 读 `package.json`：

用例分三面钉住：① bin / main / exports 指向的文件进公开接口、配置候选名单进配置变更；② 产品文档优先取 files 里列出的 Markdown；③ 没有 files 或其中没有文档时回退 npm 默认（README* / CHANGELOG* / LICENSE*）与现行七类文档名。

```code-ref-js
{"path":"scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs","method":"testJsDefaultRulesApiAndConfig"}
```

```code-ref-js
{"path":"scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs","method":"testJsDocsPreferFilesField"}
```

```code-ref-js
{"path":"scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs","method":"testJsDocsFallbackChain"}
```

##### SC-02 JS 默认规则读 bin main exports 与配置名单

场景：package.json 声明 bin（bin/cli）、main（lib/main.js）、exports（./dist/index.js）；dev 相对 main 改 bin/cli、新增 dist/index.js、package-lock.json、eslint.config.mjs、.prettierrc.yml、tsconfig.json、.mcp.json 与内部实现 src/inner.js。
输入：JS 清单与一组混合变更。
预期：bin/cli 与 dist/index.js 进公开接口变更；五个配置候选进配置变更；src/inner.js 不入三组、留在 extra。

##### SC-03 JS 文档优先取 files 里的 Markdown

场景：files = ["README.md", "docs/guide.md", "dist", "!secret.md"]；dev 相对 main 改 README.md、新增 docs/guide.md 与 GUIDE.md。
输入：files 已给文档的清单。
预期：README.md 与 docs/guide.md 进产品文档变更；GUIDE.md 虽属七类文档名但不在 files 里，不再回退命中，留在 extra。

##### SC-04 无 files 文档时回退 npm 默认与七类文档名

场景：package.json 无 files；dev 相对 main 改 README.md、CHANGELOG.md、AGENTS.md，新增 LICENSE.txt。
输入：无 files 文档的清单。
预期：四个文件都进产品文档变更（README* / CHANGELOG* / LICENSE* 命中 npm 默认，AGENTS.md 命中七类文档名回退）。

### SPEC-04 SwiftPM 项目的默认规则

SwiftPM 项目的默认规则。 读 `Package.swift`：

用例分三面钉住：① 可执行目标目录与库产品对应目录进公开接口，Package.swift / Package.resolved 进配置变更，README / CHANGELOG / LICENSE 进产品文档；② 声明 atb-lintest 依赖时 .atb-lintest.yml / .swiftlint.yml 计入配置变更；③ 未声明时不计入。

```code-ref-js
{"path":"scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs","method":"testSwiftPmDefaultRules"}
```

```code-ref-js
{"path":"scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs","method":"testAtbLintestDepAddsLintConfigs"}
```

```code-ref-js
{"path":"scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs","method":"testNoLintestDepKeepsConfigsOut"}
```

##### SC-05 SwiftPM 默认规则读目标目录与库产品

场景：Package.swift 声明 executableTarget tool（path Sources/Tool）、库 target Lib 与 .product(name: "Lib", targets: ["Lib"])；dev 相对 main 改 Package.swift、新增 Package.resolved、Sources/Tool/main.swift、Sources/Lib/Core.swift、README.md、CHANGELOG.md、LICENSE 与未纳入 target 的 Sources/Extra/x.swift。
输入：SwiftPM 清单与一组混合变更。
预期：Sources/Tool/main.swift 与 Sources/Lib/Core.swift 进公开接口变更；Package.swift（M）与 Package.resolved（A）进配置变更；README / CHANGELOG / LICENSE 进产品文档；Sources/Extra/x.swift 留在 extra。

##### SC-06 声明 atb-lintest 时 lint 配置计入配置变更

场景：Package.swift 带 .package(url: ".../atb-lintest.git")；dev 相对 main 新增 .atb-lintest.yml 与 .swiftlint.yml。
输入：声明了 atb-lintest 依赖的清单。
预期：两个 lint 配置文件都进配置变更。

##### SC-07 未声明 atb-lintest 时 lint 配置不进配置变更

场景：Package.swift 不含 atb-lintest 依赖；dev 相对 main 新增同名两个配置文件。
输入：未声明依赖的清单。
预期：配置变更为空；两个文件留在 extra。

### SPEC-05 在清单对比页面添加文件

在清单对比页面添加文件。 清单对比页签右上有「添加文件」按钮，点开是一个面板，分两步：

用例钉住：页面侧的面板两步操作（勾选候选 / 手填路径 + 选分类）、分组旁「＋」预选分类、无未归类文件时的空态提示；服务端侧的输入校验（绝对路径 / 含 .. 拒绝、空清单拒绝、分类校验）与「仓库中暂无此路径」的如实标注。该功能只在清单对比页面提供，设置模块不做（本单未在设置模块新增任何入口）。

```code-ref-js
{"path":"scripts/tests/ui/build/release-diff-add-files-req-20261216-018.test.mjs","method":"testAddPanelAddsCheckedFile"}
```

```code-ref-js
{"path":"scripts/tests/ui/build/release-diff-add-files-req-20261216-018.test.mjs","method":"testGroupPlusPreselectsCategory"}
```

```code-ref-js
{"path":"scripts/tests/ui/build/release-diff-add-files-req-20261216-018.test.mjs","method":"testEmptyStateAndManualInput"}
```

```code-ref-js
{"path":"scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs","method":"testDeclareValidationAndMissingPath"}
```

##### SC-14 添加文件面板勾选候选并添加到指定分组

场景：见 SPEC-01 的 SC-14（同一用例从面板操作侧钉住本条规格的两步流程）。
输入：勾选候选 + 分类单选 + 点「添加」。
预期：见 SC-14 说明。

##### SC-15 分组旁加号预选该组分类

场景：点公开接口变更分组标题旁的「＋」。
输入：分组入口。
预期：面板打开且「公开接口变更」单选已选中，其余分类未选中。

##### SC-11 补充声明校验与未入库路径标注

场景：分别提交绝对路径、含 .. 段、空清单与非法分类的补充，再补充一个仓库里不存在的 future.txt。
输入：四组非法输入 + 一组未入库路径。
预期：非法输入全部 400（报错说明只能填仓库根相对路径 / 至少一个路径 / 分类不合法）；future.txt 添加成功且 exists=false；本次无变更的三组不出现该文件。

##### SC-18 面板空态与手填路径的未入库标注

场景：没有未归类文件时打开面板，手填 docs/manual.md 选「产品文档变更」添加，再次打开面板读历史。
输入：手填路径 + 分类。
预期：面板显示「本次变更的文件都已归类」空态并保留手填输入框；添加后面板收起、三组不出现该文件；历史列表有 docs/manual.md（产品文档变更）并标注「仓库中暂无此路径」与「已添加（跨版本沿用）」说明。

### SPEC-06 添加的文件跨版本沿用

添加的文件跨版本沿用。 手动添加的路径按项目保存，不绑定某个版本。在任一版本里添加过的文件，之后的版本默认都带上；只有在页面上主动移出才失效。默认规则读出来的路径随项目配置变化而变化，不需要人工维护。

用例钉住补充声明的生命周期：跨版本沿用、重新添加等于改分类、移出后失效。

```code-ref-js
{"path":"scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs","method":"testDeclareLivesAcrossVersions"}
```

##### SC-12 补充跨版本沿用、改判与移出

场景：在 2.0.2 期间把 tools/gen.mjs 补充为公开接口 → 新建 3.0.0 版本读取对比 → 改判为产品文档再读取 → 移出后再读取。
输入：补充 / 改判 / 移出三步操作。
预期：3.0.0 同样列出该文件在公开接口变更（跨版本沿用）；改判后两个版本都按产品文档展示；移出后补充清单清空、文件回到 extra。

### SPEC-07 页签显示来源，并在这里移出

页签显示来源，并在这里移出。 左侧文件列表里，手动添加的文件带一个「补充」标记，悬停显示「手动添加 · 所属分类」；鼠标移到该行出现「移出」按钮，点了就从补充清单里删除，回到默认规则的归类（通常是不再列出）。默认规则命中的不额外标记，也不能在这里移除。

用例从页面钉住标记文案与移出交互；移出后回到默认归类的数据结果由 SC-12（服务端）承接。

```code-ref-js
{"path":"scripts/tests/ui/build/release-diff-add-files-req-20261216-018.test.mjs","method":"testManualMarkAndRemove"}
```

##### SC-16 补充标记悬停说明与行上移出

场景：先经生产接口把 tools/gen.mjs 补充为公开接口，打开清单对比读标记，再点行上「移出」。
输入：一条补充声明 + 一次移出点击。
预期：该行带「补充」标记、悬停说明为「手动添加 · 公开接口变更」；移出后标记与「移出」按钮消失（该文件回默认归类，不再列出）。

### SPEC-08 识别不到技术栈时如实提示

识别不到技术栈时如实提示。 项目里没有 `package.json` 也没有 `Package.swift` 时，清单对比页签顶部提示「未识别到项目配置文件，三类只列出你手动添加的文件」，不再静默显示「无变更」。

用例从服务端与页面两侧钉住：接口返回 recognized=false 与指定提示文案，页面如实展示；手动补充后该文件照常进对应分组。

```code-ref-js
{"path":"scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs","method":"testUnknownStackShowsHint"}
```

```code-ref-js
{"path":"scripts/tests/ui/build/release-diff-add-files-req-20261216-018.test.mjs","method":"testUnknownStackHintShown"}
```

##### SC-09 未识别技术栈时如实提示并只列手动添加

场景：项目里没有 package.json 与 Package.swift，dev 相对 main 改 README.md；先请求清单对比，再把 README.md 补充为产品文档后重新请求。
输入：无配置文件的项目 + 一条补充声明。
预期：补充前三类全空、README.md 留在 extra、stack.recognized=false 且 hint 为指定文案；补充后 README.md 出现在产品文档变更。

##### SC-17 未识别技术栈时页签顶部提示

场景：无配置文件项目的清单对比页签。
输入：打开页签与面板。
预期：页签顶部出现「未识别到项目配置文件，三类只列出你手动添加的文件。」；面板候选列出未归类的 README.md。

### SPEC-09 现有规则的去向

现有规则的去向。 写死的路径表删除，改为上面的默认规则。本仓库自己（ATB）需要的额外路径（插件清单 `.claude-plugin` / `.codex-plugin` / `.zcode-plugin`、`commands/`、`hooks/hooks.json` 等）由 ATB 仓库在清单对比页面手动添加一次，作为 SPEC-06 的第一个实例。

用例钉住旧白名单路径不再默认归类：ATB 特有路径（commands/、hooks/hooks.json、插件清单、skills/、根 API 文档）在没有补充声明的项目里不再自动进任何分组。ATB 自身仓库所需的补充由人工在页面上添加一次（合回后的人工步骤，见 design.md）。

```code-ref-js
{"path":"scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs","method":"testLegacyWhitelistGone"}
```

##### SC-13 旧白名单路径不再默认归类

场景：最小 JS 项目，dev 相对 main 新增 hooks/hooks.json、commands/release.md、scripts/atb.mjs、skills/a/SKILL.md、.claude-plugin/plugin.json 与 API-bin.md。
输入：六个旧白名单路径的变更。
预期：六个文件都不出现在三组里，全部留在 extra（需要时由用户手动补充）。

## 异常流程用例

以下用例对应 README「异常流程」的无编号规格（配置文件解析失败、手填路径非法、添加面板空态已并入上方 SPEC 小节）。

```code-ref-js
{"path":"scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs","method":"testBrokenManifestsKeepManualDeclarations"}
```

##### SC-10 清单解析失败时规则不生效并保留手动结果

场景：package.json 为损坏 JSON、Package.swift 为无 tools-version 声明的文本；dev 相对 main 改 Package.swift、新增 bin/x.js 与 Sources/x.swift；请求清单对比后把 bin/x.js 补充为公开接口再请求。
输入：两份损坏清单 + 一条补充声明。
预期：notices 同时含两条解析失败提示；三份变更文件都留在 extra（该栈默认规则整体未应用）；补充声明不受解析失败影响，bin/x.js 出现在公开接口变更。

## 与既有用例的冲突说明与修订留档

本单已确认规格（SPEC-01 / SPEC-05 / SPEC-09）改变了清单对比接口的响应契约与分类行为，REQ-20261215-004 登记的两个既有用例断言的是删除前的写死路径表行为，与本单规格直接冲突、开发阶段实测双双失败；已确认用例保护禁止开发修改旧用例，2026-12-16 交回 AI 分析阶段按本单规格修订完成。修订只动这两例的预期与断言，方法名保持不变（REQ-20261215-004 用例文档的 code-ref 引用照常可解析），两类分组断言本体（配置 / 产品文档分组）与新规格一致、原样保留：

| 用例编号与名称 | 实际文件/方法 | 对应规格变化 | 受影响的断言 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| REQ-20261215-004 SC-01 清单对比按三类分组列出发布文件 | `scripts/tests/ui/build/release-diff-req-20261215-004.test.mjs` › `testReleaseDiffGroupsShippedChanges` | SPEC-09 删除写死路径表：commands/ 不再默认进公开接口（这类路径由各仓库手动补充）；SPEC-05 要求响应带 extra（未归类候选） | ①「公开接口变更 = commands/release.md（A）」；②「内部实现与测试在整个响应中不可见」 | ① 改为断言 api 组为空、commands/release.md（A）留在 extra；② 改为断言两文件不进三组、与 commands/release.md 一起如实列在 extra（过滤看板自产的发布检查需求文档后断言）。原因：旧断言描述的是已删除的写死白名单行为，且 extra 是 SPEC-05 面板的数据源、未归类文件理应可见 | `node --test scripts/tests/ui/build/release-diff-req-20261215-004.test.mjs`（2/2 绿） |
| REQ-20261215-004 SC-02 仅内部实现改动时三类均为空 | 同文件 › `testReleaseDiffEmptyWhenOnlyInternalChanges` | SPEC-05：未归类文件进 extra（添加面板候选），不再对整个响应不可见；「三组为空」的本体预期不变 | 「响应里不得出现 scripts/lib/inner.mjs」 | 改为断言三组仍全空 + inner.mjs 以 `M` 状态如实出现在 extra。原因：同上——未归类不再等于不可见，三组为空的界面表现（「无变更」）不变 | 同上（同文件一次运行覆盖） |

反查说明：除该文件外，已反查其余清单对比相关用例（release-info-tabs-req-20261215-004、本单 release-diff-rules / release-diff-add-files），均不依赖旧分类行为，不受影响；修订后四个文件并行跑 20/20 全绿（修订轮验证记录见「用例统计」节）。
