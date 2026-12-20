# 测试用例 — REQ-20261218-002 技术栈单文件接入：建立 stack-support 栈目录骨架与语言路由

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

## 用例统计

本轮共登记 **14 条红灯用例**（分析阶段登记、实现前必红的有效断言失败，无 `assert.ok(false)` 占位），无既有用例受本单规格影响（见下方影响说明）。各规格维度分布：

| 规格 | 用例编号 | 数量 | 测试文件与方法 |
| ---- | ---- | ---- | ---- |
| SPEC-01 / SPEC-02 / SPEC-03 语言路由（纯 JS） | SC-01-01 | 1 | bin/loop/lang-router-req-20261218-002.test.mjs · testPureJsProjectRoutesToJs |
| SPEC-02 / SPEC-03 语言路由（TS / Swift / 混合 / 清单损坏） | SC-02-01 ～ SC-02-04 | 4 | 同上文件 · testTypeScriptProjectHitsBoth / testSwiftProjectRoutesToSwift / testMixedProjectHitsAll / testBrokenManifestTreatedAsUndeclared |
| SPEC-08 未识别项目 | SC-08-01 | 1 | 同上文件 · testUnrecognizedProjectReturnsEmpty |
| SPEC-06 内置登记表（空表契约） | SC-06-01 | 1 | bin/commands/stack-support-load-req-20261218-002.test.mjs · testBuiltinRegistryIsEmptyArray |
| SPEC-05 / SPEC-06 加载通过（内置空表 + 合规目录） | SC-06-02 | 1 | 同上文件 · testLoadPassesEmptyRegistryAndValidStackDir |
| SPEC-04 版本校验 | SC-04-01 | 1 | 同上文件 · testWrongVersionFailsWithFileName |
| SPEC-05 加载校验（通过 + 必选方法 / 目录名 / 重复 / 登记表形态） | SC-05-01 ～ SC-05-04 | 4 | 同上文件 · testLoadPassesEmptyRegistryAndValidStackDir / testMissingRequiredMethodFails / testDirNameMismatchAndDuplicateLanguageFail / testNonArrayRegistryFails |
| SPEC-07 边界 lint 规则（拦截 + 接线） | SC-07-01、SC-07-02 | 2 | config/eslint.config.test.mjs · test_SC_07_01_栈目录外按清单名与扩展名分流被拦截 / test_SC_07_02_本地规则接线块范围与豁免清单在位 |
| SPEC-09 栈目录不合规启动失败 | SC-05-03、SC-05-04（加载层红灯）；CLI 侧失败路径未覆盖 | — | 同上文件 · testDirNameMismatchAndDuplicateLanguageFail / testNonArrayRegistryFails |

**环境边界与装配**：

- 语言路由与栈加载用例（bin 分区两文件）：真实 atb CLI（模拟 Agent 经宿主终端工具执行 `atb loop prompt`，经安装快照入口）在 lite 内存世界执行，世界装配沿用 `bin/loop/stack-aware-prompts-req-20261216-008.test.mjs` 的既有口径（lite-fs 内存卷 + 虚拟子进程 + git 沙盒 + 真实仓库排除直通）。识别夹具是 lite-fs 内存卷里的项目目录（package.json / Package.swift 文本，不依赖真实工具链）；每例先驱动一次 `atb loop prompt` 同时守护 SPEC-03 回归（技术栈标注文字维持现状、空登记表下入口正常路径不受影响），再对 `getLanguages` / `getLanguage` / `loadStackSupport` 公开接口断言。栈加载用例的伪造栈目录必须在真实磁盘上（`loadStackSupport` 经真实 ESM 动态导入栈文件），在 `fs.t_mock` 前经 lite-fs 直通创建并从内存世界排除。
- SPEC-07 用例（config 分区，登记在既有根配置守护文件 `eslint.config.test.mjs` 内）：按 `REQ-20261210-001` 先例用真实 ESLint 引擎（`ESLint.lintText`）对字符串探针（挂 `scripts/lib` 下虚拟探针路径）做真实检查，探针是 lint 的输入数据、不落盘；接线证据读根配置 `eslint.config.mjs` 真实产出。
- 红灯形态：14 例全部红在首个存在性 / 接线断言（ERR_ASSERTION）——模块或规则未实现经守护式动态导入与零诊断探针转成断言失败，不是模块加载错误、不是等待超时。实现后红灯点推进到各规格的具体行为断言。

**护栏用例（不登记、不计入红灯）**：

- `config/eslint.config.test.mjs · test_Guardrail_栈目录内与豁免清单内不报`：stack-support 目录内同型探针不报、豁免清单内现有文件（litenvi-policy.mjs 原文）不报——当前即绿（规则未实现时零诊断），防实现后误报。
- bin 两文件内无独立护栏用例：SPEC-03 回归与入口正常路径守护已并入每条红灯用例的前置 CLI 步骤（实现前后均须通过）。

**用例影响与变更依据**：检索既有用例逐类核对——① 技术栈标注现状由 `bin/loop/stack-aware-prompts-req-20261216-008.test.mjs` 守护（SPEC-03 回归，本单不改其输出，该文件不修订，本单用例另带同口径前置步骤）；② `config/eslint.config.test.mjs` 中两条「自有追加」工厂比较守护用例受 SPEC-07 接线影响，已修订（见下方影响表）；③ CLI / 页面其余用例不涉及技术栈识别口径变化，不修订。

**本单目录名不一致夹具修订（SC-05-03；待人工决策 q1 答复——决策留痕与复现证据沿用测试标题旧编号记作 SC-05-02，证据 run-20261218-1196/sc05-02-case-insensitive-evidence.md）**：目录名不一致夹具原「先建 js 再建 JS」，在 macOS 等大小写不敏感文件系统上塌缩为同一个目录——顶层列表只有 js、栈文件也写进 js，加载校验不抛错，用例红在预期 1 的 assert.throws（断言意图本身无误，是夹具构造在两类文件系统上行为不一致）。按人工答复修订夹具、保留意图：把已建好的 js 整目录改名为 JS，栈目录顶层只有 JS、登记表仍登记 js——磁盘真实目录名在 macOS 与 Linux 上都区分大小写可判定；实现侧配套按文件系统返回的真实目录名做区分大小写精确比对（`load-stack-support.mjs` 的 `f_exactEntry`，不用 existsSync / stat 这类在 macOS 上大小写不敏感的存在性判断）。第 1 期望「目录名与登记语言不一致须报错」与第 2 期望「重复语言登记报错」的断言与报错口径均不变，修订只动夹具构造，不属改用例换通过。

**既有用例影响表（REQ-20261218-002 交回分析修订，run-20261218-1182）**：SPEC-07 要求在根配置 `eslint.config.mjs` 以独立块接线本地规则 `atb-local/no-stack-detection-outside-stack-support`。该接线块是根配置自有追加，会破坏下表两条既有用例「移除既有自有追加后与工厂产出完全一致」的 deepEqual 断言（交回分析证据：run-20261218-1182/return-analysis-evidence.md，临时插入合规接线块实验 29 pass / 3 fail，其中两条即本表用例）。修订内容：把该接线块扩入两条用例共用的 `f_ownAdditionsRemoved`「自有追加」豁免集合（按 REQ-20261210-001、REQ-20261214-014 两次修订先例，接线块形态由本单 SC-07-02 用例单独守护），断言意图不放松——根配置除既有自有追加与本单接线块外仍须与工厂产出完全一致。断言消息与用例注释同步更新并写明修订依据。

| 受影响用例 | 名称 | 文件 · 方法 | 影响 | 修订 |
| ---- | ---- | ---- | ---- | ---- |
| REQ-20261208-005 SC-4.1 | no-undef 接线来自插件工厂且 ATB 无自有分片 | `scripts/tests/config/eslint.config.test.mjs` · `test_SC_4_1_no_undef接线来自插件工厂且ATB无自有分片` | deepEqual 比较口径须豁免本单接线块 | `f_ownAdditionsRemoved` 增加该规则块豁免，注释与断言消息写明修订依据 |
| REQ-20261210-001 SC-05 | 接线是唯一自有追加且公共配置不承担 | `scripts/tests/config/eslint.config.test.mjs` · `test_SC_05_接线是唯一自有追加且公共配置不承担` | 同上（预期 2 的 deepEqual） | 同上 |

**分区与入口记录**：`scripts/tests/bin/loop/` 与 `scripts/tests/bin/commands/` 两文件按 bin 分区（每例实际调用 package.json bin 声明的 atb 命令，经 `i_createMockAgent` helper 链）；`scripts/tests/config/eslint.config.test.mjs` 为根 eslint.config.mjs 的约定守护文件（config 分区）。测试文件沿用仓库既有 `.test.mjs` 形态（`npm test` 以 `*.test.mjs` 递归发现、ESLint 按现行配置检查；领取提示中的 TypeScript 生成约定按「测试形态与目录布局沿用 tech/node.md 既有口径，不因扩展名改变」执行，仓库清单未声明公共模块导出，无 export 分区可用）。

**执行命令**：

```bash
node --test scripts/tests/bin/loop/lang-router-req-20261218-002.test.mjs
node --test scripts/tests/bin/commands/stack-support-load-req-20261218-002.test.mjs
node --test scripts/tests/config/eslint.config.test.mjs
npx eslint scripts/tests/bin/loop/lang-router-req-20261218-002.test.mjs scripts/tests/bin/commands/stack-support-load-req-20261218-002.test.mjs scripts/tests/config/eslint.config.test.mjs --max-warnings 0
```

**本轮实际执行记录**（分析阶段，按上方命令真实执行）：

- `lang-router-req-20261218-002.test.mjs`：6 红（SC-01-01、SC-02-01 ～ SC-02-04、SC-08-01，均 ERR_ASSERTION，红在 lang-router.mjs 存在性断言）。
- `stack-support-load-req-20261218-002.test.mjs`：6 红（SC-06-01、SC-06-02、SC-04-01、SC-05-02 ～ SC-05-04，其中 SC-05-01 与 SC-06-02 同例，均 ERR_ASSERTION，红在 registry.mjs / load-stack-support.mjs 存在性断言）。
- `eslint.config.test.mjs`：2 红（SC-07-01、SC-07-02，ERR_ASSERTION，红在规则零诊断与零接线块）+ 1 护栏绿灯 + 既有 29 例全绿（连跑 3 轮稳定）。
- 三文件 eslint 检查 0 错 0 警。
- **交回分析复核（run-20261218-1182 → run-20261218-041702-ae02）**：按影响表修订 `f_ownAdditionsRemoved` 后复跑——基线仍为 2 红（SC-07-01 / SC-07-02）+ 30 绿；再按交回证据同一实验复现（临时在根配置插入满足 SC-07-02 形状的接线块与最小 atb-local 插件注册）：SC-4.1 与 REQ-20261210-001 SC-05 均通过，唯一红灯为预期的 SC-07-01（实验规则体为空实现），冲突消除；实验块已还原，工作区无遗留改动。
- **裁决轮复核（run-20261218-1192 证据 → run-20261218-042429-ed35 修订）**：按裁决把 SC-07-01 第三断言改为按数组首元素判级的 robust 写法后复跑本文件——仍为 2 红（SC-07-01 / SC-07-02，均 ERR_ASSERTION，红在规则未实现零诊断与零接线块）+ 其余 30 例全绿；再以临时插入数组形态 `['error', { allowedFiles }]` 接线块与最小 atb-local 插件注册（空规则体）的实验复现：SC-07-02 全部通过，SC-07-01 的接线判级断言（含修订后的首元素判级）通过、唯一红灯为预期的探针零诊断（空规则体不产生诊断，需开发实现真实规则）——即同一数组形态接线可同时满足两条用例的全部接线断言，矛盾消除。实验块已还原，工作区无遗留改动（除本单文档与用例修订）。
- **开发轮实施与验证（run-20261218-1200，从停放现场 fecfc7a59 复工）**：按 hold-answers.md 补齐 q1（目录名不一致夹具 SC-05-03 改「js 整目录改名为 JS」，见上方夹具修订说明）、q2（package.json 声明栈目录三个 exports 子路径；atb-local-plugin.mjs 导出整理为 `i_atbLocalPlugin`、去默认导出，根配置同步引用）、q3（load-stack-support.mjs 两处 requireModule 行内豁免，注明人工批准依据与移除条件）后复跑——`npm run lint` 0 错 0 警；`lang-router-req-20261218-002.test.mjs` 6 过（SC-01-01、SC-02-01 ～ 04、SC-08-01 全绿，红灯点推进到各规格行为断言）；`stack-support-load-req-20261218-002.test.mjs` 6 过（SC-06-01、SC-06-02、SC-04-01、SC-05-02 ～ 04 全绿，其中 SC-05-01 与 SC-06-02 同例，含修订后的 SC-05-03 夹具），另空跑 3 轮均 6 过 0 挂（夹具平台稳定性复核）；`config/eslint.config.test.mjs` 32 过 0 挂（14 红灯中的 SC-07-01 / SC-07-02 转绿，护栏与两条修订既有用例同绿）。
- **开发轮回归与既有问题复核（同轮）**：SPEC-03 回归按用例前置步骤逐夹具核对——纯 JS / TS / Swift / 混合 / 清单损坏 / 未识别六类世界下 `atb loop prompt` 技术栈标注文字与实现前逐字一致（Node.js / TypeScript / Swift / 并存 / Node.js），语言路由内部命名（js / ts / swift）未泄漏到输出。另跑既有守护文件 `bin/loop/stack-aware-prompts-req-20261216-008.test.mjs`（3 过 1 挂）与 `config/package.test.mjs`（8 过 1 挂）：两处红灯在基线提交 d4921f65c（本单开工前）同样复现，属既有问题、非本单引入——分别登记 BUG-20261218-002（stack-aware SC-04 夹具复制真实清单自带 typescript）与 BUG-20261218-003（打包 skills 文档再次出现完整单号），不在本单修。
- **交回分析复核与编号对齐（run-20261218-070517-59aa）**：核实开发轮夹具修订确为 hold q1 人工批准方向（js 整目录改名为 JS、顶层只有 JS、登记表仍登记 js，加载器按 readdir 真实目录名区分大小写精确比对，两条断言与报错口径不变）；q2（exports 三个子路径声明、`i_atbLocalPlugin` 整理并同步根配置）与 q3（两处 `requireModule` 行内豁免、注释原文与作答一致）亦逐项核对无出入，修订纳入分析基线，开发轮可按新基线重新上报。另对齐编号口径：`stack-support-load` 4 个测试标题与统计表 SPEC-09 行、夹具修订说明、上方两条执行记录改用现行编号（目录名不一致为 SC-05-03；决策留痕与证据文件名保留旧称 SC-05-02 并已加注说明），code-ref 引用块与方法名未动。复跑：`npm run lint` 0 错 0 警；`lang-router` 6 过、`stack-support-load` 6 过（含修订夹具）、`eslint.config.test` 32 过。本轮无新登记红灯用例（14 例 code-ref 均为领取时已有）。

## 具体用例

### SPEC-01 语言路由

语言路由：`lang-router.mjs` 提供 `getLanguage(projectRoot)`，返回当前项目的主技术栈语言名（`js` / `ts` / `swift`），未识别时返回空。另提供 `getLanguages(projectRoot)` 返回全部命中的语言。

#### 正常流程

##### SC-01-01 纯 JS 项目识别为 js

对应规格：SPEC-01 / SPEC-02（根目录有 `package.json` 且未声明 typescript → 只命中 js，主栈 js）/ SPEC-03（CLI 标注维持 Node.js）。
准备：lite 内存世界的纯 JS 项目（atb CLI 可用）与同型识别夹具；操作：`atb loop prompt` 生成提示词后调用 `getLanguages` / `getLanguage`；预期：提示词技术栈标注含 Node.js，`getLanguages` 为 `['js']`，`getLanguage` 为 `'js'`。
红灯原因：`scripts/lib/stack-support/lang-router.mjs` 不存在，模块可加载存在性断言失败（ERR_ASSERTION）。

```code-ref-js
{
  "path": "scripts/tests/bin/loop/lang-router-req-20261218-002.test.mjs",
  "method": "testPureJsProjectRoutesToJs"
}
```

### SPEC-02 识别规则

识别规则（与现行 `litenvi-policy.mjs` 的识别结果一致）：

- 根目录有 `package.json` 且未声明 `typescript` 依赖 → `js`
- 根目录有 `package.json` 且声明了 `typescript` 依赖 → `ts`（同时 `js` 也命中）
- 根目录有 `Package.swift` 或 `.xcodeproj` / `.xcworkspace` → `swift`
- 混合项目（如同时有 `package.json` 与 `Package.swift`）全部命中；`getLanguage` 返回的主栈按 `swift` → `ts` → `js` 的顺序取第一个命中的
- 清单文件读取或解析失败按“未声明”处理，不抛错

#### 正常流程

##### SC-02-01 TS 项目命中 js 与 ts 且主栈为 ts

对应规格：SPEC-02（声明 typescript → 同时命中 ts 与 js，主栈按 swift → ts → js 取 ts）/ SPEC-03（标注含 TypeScript）。
准备与操作同 SC-01-01（typescript 夹具）；预期：提示词标注含 TypeScript，`getLanguages` 含 js 与 ts，`getLanguage` 为 `'ts'`。
红灯原因：lang-router.mjs 不存在（ERR_ASSERTION）。

```code-ref-js
{
  "path": "scripts/tests/bin/loop/lang-router-req-20261218-002.test.mjs",
  "method": "testTypeScriptProjectHitsBoth"
}
```

##### SC-02-02 Swift 项目识别为 swift

对应规格：SPEC-02（有 `Package.swift` → 命中 swift）/ SPEC-03（标注含 Swift）。
准备与操作同 SC-01-01（仅 Package.swift 夹具）；预期：提示词标注含 Swift，`getLanguages` 为 `['swift']`，`getLanguage` 为 `'swift'`。
红灯原因：lang-router.mjs 不存在（ERR_ASSERTION）。

```code-ref-js
{
  "path": "scripts/tests/bin/loop/lang-router-req-20261218-002.test.mjs",
  "method": "testSwiftProjectRoutesToSwift"
}
```

##### SC-02-03 混合项目全部命中且主栈为 swift

对应规格：SPEC-02（混合项目全部命中，主栈取 swift）/ SPEC-03（TypeScript 与 Swift 标注并存）。
准备与操作同 SC-01-01（混合夹具）；预期：提示词同时标注 TypeScript 与 Swift，`getLanguages` 恰含 js / swift / ts，`getLanguage` 为 `'swift'`。
红灯原因：lang-router.mjs 不存在（ERR_ASSERTION）。

```code-ref-js
{
  "path": "scripts/tests/bin/loop/lang-router-req-20261218-002.test.mjs",
  "method": "testMixedProjectHitsAll"
}
```

#### 异常流程

##### SC-02-04 清单损坏按未声明处理且不抛错

对应规格：SPEC-02（清单读取或解析失败按「未声明」处理，不抛错）/ SPEC-03（清单损坏时提示词仍成功生成）。
准备与操作同 SC-01-01（非法 package.json + 合法 Package.swift）；预期：`atb loop prompt` 退出码 0，识别不抛错，`getLanguages` 为 `['js','swift']`（ts 不命中），`getLanguage` 为 `'swift'`。
红灯原因：lang-router.mjs 不存在（ERR_ASSERTION）。

```code-ref-js
{
  "path": "scripts/tests/bin/loop/lang-router-req-20261218-002.test.mjs",
  "method": "testBrokenManifestTreatedAsUndeclared"
}
```

### SPEC-03 现有调用方改走路由

现有调用方改走路由：`litenvi-policy.mjs` 的技术栈识别改为调用 `getLanguages`，输出给 Agent 的技术栈标注文字不变。

##### SC-03-01 技术栈标注文字维持现状（回归随例守护）

对应规格：SPEC-03（迁移前后输出给 Agent 的技术栈标注文字不变）。
准备与操作：每条语言路由红灯用例（SC-01-01 ～ SC-02-04、SC-08-01）都先经真实 atb CLI 生成 `atb loop prompt`，断言对应夹具类型的技术栈标注维持现状（Node.js / TypeScript / Swift 文字与实现前一致）；实现侧迁移由既有用例 `bin/loop/stack-aware-prompts-req-20261216-008.test.mjs`（不修订、随全量回归）与本组前置步骤双重守护。
预期：提示词标注文字逐类维持现状，语言路由内部命名（js / ts / swift）不泄漏到输出。
红灯原因：SPEC-03 为行为不变回归，无独立红灯；守护断言随 SC-01-01 用例执行（当前即绿，实现后防迁移改字）。

```code-ref-js
{
  "path": "scripts/tests/bin/loop/lang-router-req-20261218-002.test.mjs",
  "method": "testPureJsProjectRoutesToJs"
}
```

### SPEC-04 接口版本号

接口版本号：栈目录内每个登记的栈文件导出 `version`（本期为 `1`）。`loadStackSupport` 加载时校验，不等于 `1` 就报错，错误信息指出是哪个文件、实际版本是多少。

#### 异常流程

##### SC-04-01 版本写错时报错并指出文件与实际版本

对应规格：SPEC-04（version 不为 1 报错，错误信息指出哪个文件、实际版本是多少）。
准备：伪造栈目录，package-info.mjs 的 version 写成 2；操作：调用 `loadStackSupport`；预期：抛错且错误信息含 `package-info.mjs` 与实际版本 `2`；空表下 `atb loop prompt` 仍正常退出。
红灯原因：load-stack-support.mjs 不存在（ERR_ASSERTION）。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/stack-support-load-req-20261218-002.test.mjs",
  "method": "testWrongVersionFailsWithFileName"
}
```

### SPEC-05 加载校验

加载校验：栈加载校验由 stack-support 公开的加载函数 `loadStackSupport(stackDir = 内置目录)` 承担；`atb serve` 启动与 `atb refine next` / `atb loop prompt` 等命令入口调用它，校验失败即非 0 退出并在输出中指出文件与原因。校验内容：栈目录根部 `registry.mjs` 导出语言登记表 `LANGUAGES`（数组，每项 `{ language, files }`——language 为语言名、files 为该语言登记的栈文件类型名），登记表必须是数组且语言不重复；每个登记语言在栈目录下有同名（小写语言名）目录，目录内每个登记文件 `version` 为 `1` 且必选方法齐全。必选方法表（本期已确认）：`package-info` → `version` + `getName` / `getVersion` / `setVersion` / `getLitenviDependency` / `getLintDependency` / `getLintConfigFile`；`code-parser` → `version` + `locate` / `listMethods` / `extensions`；其余栈文件类型的必选方法在后续接入条目登记时按同一机制补充。内置登记表本单为空数组，空表直接通过。

#### 正常流程

##### SC-05-01 空登记表加载通过且合规栈目录返回登记语言

对应规格：SPEC-05 / SPEC-06（`loadStackSupport` 对内置空表与合规栈目录加载通过并返回登记语言清单）。
准备：伪造合规栈目录（登记 js，package-info / code-parser 带 version=1 与全部必选方法，真实磁盘、排除出内存世界）；操作：`atb loop prompt` 后分别以默认参数与目录参数调用 `loadStackSupport`；预期：命令退出码 0，内置目录 `languages` 为 `[]`，合规目录 `languages` 为 `['js']`。
红灯原因：load-stack-support.mjs 不存在（ERR_ASSERTION）。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/stack-support-load-req-20261218-002.test.mjs",
  "method": "testLoadPassesEmptyRegistryAndValidStackDir"
}
```

#### 异常流程

##### SC-05-02 必选方法缺失时报错并指出文件与方法

对应规格：SPEC-05（语言已登记的文件里必选方法齐全，缺失报错并指出文件）。
准备：两个伪造栈目录（分别缺 setVersion、缺 locate）；操作：各自调用 `loadStackSupport`；预期：均抛错，错误信息分别含对应栈文件名与缺失方法名。
红灯原因：load-stack-support.mjs 不存在（ERR_ASSERTION）。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/stack-support-load-req-20261218-002.test.mjs",
  "method": "testMissingRequiredMethodFails"
}
```

##### SC-05-03 目录名不一致与语言重复均报错

对应规格：SPEC-05（目录名与小写语言名一致且语言不重复，不合规报错）。
准备：目录名与语言名大小写不一致的栈目录（登记 js、实际目录 JS）；登记表重复登记两条 js 的栈目录；操作：各自调用 `loadStackSupport`；预期：均抛错并说明原因。
红灯原因：load-stack-support.mjs 不存在（ERR_ASSERTION）。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/stack-support-load-req-20261218-002.test.mjs",
  "method": "testDirNameMismatchAndDuplicateLanguageFail"
}
```

##### SC-05-04 登记表不是数组时报错

对应规格：SPEC-05（登记表必须是数组）/ SPEC-09（不合规即报错，不允许带着不合规的栈目录运行）。
准备：registry.mjs 把 `LANGUAGES` 导出为对象的栈目录；操作：调用 `loadStackSupport`；预期：抛错且错误信息提及 `LANGUAGES`。
红灯原因：load-stack-support.mjs 不存在（ERR_ASSERTION）。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/stack-support-load-req-20261218-002.test.mjs",
  "method": "testNonArrayRegistryFails"
}
```

### SPEC-06 契约测试

契约测试：新增一份通用的栈目录契约测试，读取栈目录的登记表 `LANGUAGES`，对已登记的每个语言跑同一套检查（用假进程，不依赖真实工具链）——语言登记表就是那张表，新语言加进表里即纳入验收。本单内置登记表为空时契约测试通过、机制可用。

#### 正常流程

##### SC-06-01 内置登记表存在且为空数组

对应规格：SPEC-06（语言登记表是栈目录导出的一张表，本单表为空时契约测试通过）/ SPEC-05（空表下入口正常路径不受影响）。
准备：lite 内存世界；操作：`atb loop prompt` 后读取真实仓库 `scripts/lib/stack-support/registry.mjs` 的导出；预期：命令退出码 0，`LANGUAGES` 是数组且长度为 0。
红灯原因：registry.mjs 不存在（ERR_ASSERTION）。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/stack-support-load-req-20261218-002.test.mjs",
  "method": "testBuiltinRegistryIsEmptyArray"
}
```

##### SC-06-02 空表加载机制可用

对应规格：SPEC-06（本单内置登记表为空时契约测试通过、机制可用）。
准备与操作同 SC-05-01（内置空表 + 伪造合规目录两端验证 `loadStackSupport` 公开行为）；预期：内置空表加载通过、合规目录返回登记语言，机制端到端可用；非空登记表的逐语言契约检查属后续接入条目验收范围（见「未覆盖范围」）。
红灯原因：load-stack-support.mjs 不存在（ERR_ASSERTION）。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/stack-support-load-req-20261218-002.test.mjs",
  "method": "testLoadPassesEmptyRegistryAndValidStackDir"
}
```

### SPEC-07 边界 lint 规则

边界 lint 规则：新增 lint 规则 `atb-local/no-stack-detection-outside-stack-support`，在本仓库本地实现（不经 atb-eslint-plugin 提供、不新增插件条目），以项目内 plugin 对象注入并接线进 `eslint.config.mjs`。守的边界：`scripts/lib/` 内、`scripts/lib/stack-support/` 以外不允许出现按测试文件扩展名（`.swift` / `.ts` / `.tsx` / `.mts` / `.cts`）或栈清单文件名（`Package.swift` / `.xcodeproj` / `.xcworkspace`）判断技术栈的代码；`package.json` 文件名与 `.mjs` / `.js` 扩展名不属拦截面（清单读取与 ATB 自身 JS 形态有大量与技术栈识别无关的合法用途，识别统一收敛到 lang-router）。现有违规在规则 options 的豁免清单（`allowedFiles`）登记，由后续条目逐个消除。

#### 正常流程

##### SC-07-01 栈目录外按清单名与扩展名分流被拦截

对应规格：SPEC-07（`scripts/lib/` 内、`stack-support/` 以外按栈清单文件名或测试文件扩展名判断技术栈的代码报错）。
准备：字符串探针（第 2 行按 `Package.swift` 清单名分流、第 4 行按 `.ts` 扩展名分流）；操作：真实 ESLint 引擎按仓库配置对挂 `scripts/lib` 路径的探针做真实检查；预期：两行各得一条 error 级 `atb-local/no-stack-detection-outside-stack-support` 诊断，且根配置真实以 error 级接线该规则。
**断言修订（裁决轮，run-20261218-1192）**：原第三断言按接线值 `=== 'error'`（字符串形态）判级，与 SC-07-02 要求的数组形态 `['error', { allowedFiles }]` 互斥（数组 `=== 'error'` 恒为 false，字符串 `'error'[0]` 为 `'e'`，两种形态无法同时满足，证据见 runtime/dispatch/runs/run-20261218-1192/sc07-contradiction-evidence.md）。人工裁决以数组形态为准：SPEC-07 规格要求规则带 `allowedFiles` 豁免清单，SC-07-02 是更完整守护且与规格一致。据此把本用例第三断言修订为按数组首元素判级的等价 robust 写法（数组取 `[0]`、兼容字符串形态），断言意图「规则存在且为 error 级」不放松；SC-07-02 不动。修订后两条红灯可由同一数组形态接线满足（复核实测见下方执行记录）。
红灯原因：规则未实现、未接线，探针零诊断、根配置零接线块（ERR_ASSERTION）。

```code-ref-js
{
  "path": "scripts/tests/config/eslint.config.test.mjs",
  "method": "test_SC_07_01_栈目录外按清单名与扩展名分流被拦截"
}
```

##### SC-07-02 本地规则接线块范围与豁免清单在位

对应规格：SPEC-07（规则在本仓库本地实现、接线进 eslint.config.mjs；现有违规登记豁免清单）。
准备与操作：读根配置 `eslint.config.mjs` 真实产出的接线块；预期：接线块恰好一个、以 error 接线、files 覆盖 scripts/lib、ignores 排除 stack-support、options 的 `allowedFiles` 是数组且含 `scripts/lib/litenvi-policy.mjs`。
红灯原因：规则未接线，接线块为零（ERR_ASSERTION）。

```code-ref-js
{
  "path": "scripts/tests/config/eslint.config.test.mjs",
  "method": "test_SC_07_02_本地规则接线块范围与豁免清单在位"
}
```

#### 异常流程（护栏，不登记）

护栏 `test_Guardrail_栈目录内与豁免清单内不报`（同文件，当前即绿）：stack-support 目录内同型探针与豁免清单内 litenvi-policy.mjs 原文零该规则诊断，防实现后误报，不作为本单红灯证据。

### SPEC-08 未识别

未识别：`getLanguage` 返回空，调用方按现状提示“未识别到支持的技术栈”并走 V1 模式，不报错。

#### 异常流程

##### SC-08-01 未识别项目返回空且不抛错

对应规格：SPEC-08（`getLanguage` 返回空，调用方走 V1 模式提示、不报错）。
准备与操作同 SC-01-01（空目录夹具）；预期：提示词成功且标注维持 Node.js，`getLanguages` 为 `[]`，`getLanguage` 为 `''`。
红灯原因：lang-router.mjs 不存在（ERR_ASSERTION）。

```code-ref-js
{
  "path": "scripts/tests/bin/loop/lang-router-req-20261218-002.test.mjs",
  "method": "testUnrecognizedProjectReturnsEmpty"
}
```

### SPEC-09 栈目录不合规

栈目录不合规：启动即失败并指出文件和原因，不允许带着不合规的栈目录运行。

#### 异常流程

##### SC-09-01 加载校验失败即报错并指出文件与原因

对应规格：SPEC-09（不合规即报错，不允许带着不合规的栈目录运行）。
加载层失败行为由 SC-05-03 / SC-05-04（登记表形态不合规）与 SC-04-01 / SC-05-02（文件不合规）红灯覆盖；CLI 侧入口失败路径（不合规内置目录下 `atb serve` 等非 0 退出）本单未覆盖——内置登记表为空且合规，不篡改仓库源码无法让入口真实加载到坏目录（见「未覆盖范围」），由开发按 design 接线、登记表非空后回归兜底。
红灯原因：加载层红灯复用 SC-05-04 用例；CLI 侧失败路径登记为未覆盖范围，不虚构红灯。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/stack-support-load-req-20261218-002.test.mjs",
  "method": "testNonArrayRegistryFails"
}
```

## 未覆盖范围

- **命令入口的失败路径**（SPEC-09「启动即失败并指出文件和原因」的 CLI 侧形态）：`atb serve` / `atb refine next` / `atb loop prompt` 在不合规内置栈目录下非 0 退出的行为，本轮未登记红灯——内置登记表本单为空且内置目录合规，不篡改仓库源码无法在测试里让入口真实加载到坏目录；加载校验的失败行为本身已由 SC-04-01 / SC-05-02 ～ SC-05-04 在 `loadStackSupport` 公开接口上红灯覆盖，入口接线由开发实现，登记表非空后由契约测试与既有命令用例回归兜底。
- **契约测试对非空登记表的逐语言检查**（SPEC-06 的完整形态）：本单登记表为空，非空语言登记进表属后续接入条目（REQ-20261218-003 ～ 007）的验收范围，本轮只验证空表下机制可用（SC-06-01 / SC-05-01）与登记表契约形状。
- **第三方（项目自带）栈目录**：README 明确本单不做，无用例。
