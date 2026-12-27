# 测试用例 — REQ-20261218-002 技术栈单文件接入：建立 stack-support 栈目录骨架与语言路由

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

> **REQ-20261218-011 修订（2026-12-18，分析轮）**：人工决策「栈目录改为静态路由，取消动态加载」后，本条目受影响用例处置如下——① lang-router 6 例（SC-01-01、SC-02-01 ～ 04、SC-08-01）修订为仅经 CLI 断言（删除对 lang-router 模块的直接导入与公开接口直调，方法名与文件不变，修订后 6/6 绿）；② 加载器 6 例（SC-06-01、SC-06-02、SC-04-01、SC-05-01 ～ 05-04，文件 `stack-support-load-req-20261218-002.test.mjs`）随动态加载、登记表与可注入伪造目录取消而作废删除，文件已删、下方对应条目引用不保留，承接去向见 REQ-20261218-011 test-cases.md 处置表；③ 本轮修订断言口径的依据与执行记录见 REQ-20261218-011 的 test-cases.md。下方 SPEC-01 / SPEC-03 / SPEC-04 / SPEC-05 / SPEC-06 / SPEC-09 条目内的规格文字已同步 README 修订稿。

## 用例统计

本轮共登记 **14 条红灯用例**（分析阶段登记、实现前必红的有效断言失败，无 `assert.ok(false)` 占位），无既有用例受本单规格影响（见下方影响说明）。各规格维度分布（REQ-20261218-011 修订后：lang-router 6 例仍在本文件；加载器 5 个方法 6 例已作废删除，其行不再指向真实引用）：

| 规格 | 用例编号 | 数量 | 测试文件与方法 |
| ---- | ---- | ---- | ---- |
| SPEC-01 / SPEC-02 / SPEC-03 语言路由（纯 JS） | SC-01-01 | 1 | bin/loop/lang-router-req-20261218-002.test.mjs · testPureJsProjectRoutesToJs |
| SPEC-02 / SPEC-03 语言路由（TS / Swift / 混合 / 清单损坏） | SC-02-01 ～ SC-02-04 | 4 | 同上文件 · testTypeScriptProjectHitsBoth / testSwiftProjectRoutesToSwift / testMixedProjectHitsAll / testBrokenManifestTreatedAsUndeclared |
| SPEC-08 未识别项目 | SC-08-01 | 1 | 同上文件 · testUnrecognizedProjectReturnsEmpty |
| SPEC-06 内置登记表（空表契约） | SC-06-01 | 1 | ~~bin/commands/stack-support-load-req-20261218-002.test.mjs · testBuiltinRegistryIsEmptyArray~~（REQ-20261218-011 作废删除） |
| SPEC-05 / SPEC-06 加载通过（内置空表 + 合规目录） | SC-06-02 | 1 | 同上（REQ-20261218-011 作废删除） |
| SPEC-04 版本校验 | SC-04-01 | 1 | 同上（REQ-20261218-011 作废删除） |
| SPEC-05 加载校验（通过 + 必选方法 / 目录名 / 重复 / 登记表形态） | SC-05-01 ～ SC-05-04 | 4 | 同上（REQ-20261218-011 作废删除） |
| SPEC-07 边界 lint 规则（拦截 + 接线） | SC-07-01、SC-07-02 | 2 | config/eslint.config.test.mjs · test_SC_07_01_栈目录外按清单名与扩展名分流被拦截 / test_SC_07_02_本地规则接线块范围与豁免清单在位 |
| SPEC-09 栈目录不合规启动失败 | SC-05-03、SC-05-04（加载层红灯）；CLI 侧失败路径未覆盖 | — | 加载层用例已随 REQ-20261218-011 作废删除；CLI 侧失败路径现由静态门禁承担且不可注入（REQ-20261218-011 UC-02） |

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

语言路由：`lang-router.mjs` 提供语言识别函数（REQ-20261218-011 起模块导出统一 i_ 前缀：`i_getLanguage(projectRoot)` / `i_getLanguages(projectRoot)`，调用方为生产代码，测试经 CLI 输出观察识别结果），返回当前项目的主技术栈语言名（`js` / `ts` / `swift`），未识别时返回空。另提供 `i_getLanguages(projectRoot)` 返回全部命中的语言。

#### 正常流程

##### SC-01-01 纯 JS 项目识别为 js

对应规格：SPEC-01 / SPEC-02（根目录有 `package.json` 且未声明 typescript → 只命中 js，主栈 js）/ SPEC-03（CLI 标注维持 Node.js）。
准备：lite 内存世界的纯 JS 项目（atb CLI 可用；夹具默认剔除复制清单里的 typescript 依赖，REQ-20261218-011 修订）；操作：`atb loop prompt` 生成提示词；预期：提示词技术栈标注含 Node.js 且不含 TypeScript / Swift（识别为 js 的可观测形态）。
修订（REQ-20261218-011）：原「守护式动态导入模块后直调 getLanguages / getLanguage」断言删除——栈目录导出统一 i_ 前缀后该模块非入口面，测试不得直引；识别结果改经 CLI 标注断言，方法名与文件不变。原红灯原因（模块不存在的存在性断言）已随实现落地转绿。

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
准备与操作同 SC-01-01（typescript 夹具）；预期：提示词标注含 TypeScript 且保留 Node.js 标注（ts 与 js 同时命中的可观测形态）。
修订（REQ-20261218-011）：同 SC-01-01，删除模块直调、改经 CLI 标注断言；原「getLanguages 含 js 与 ts、getLanguage 为 'ts'」的数组级精度转由标注形态承担。

```code-ref-js
{
  "path": "scripts/tests/bin/loop/lang-router-req-20261218-002.test.mjs",
  "method": "testTypeScriptProjectHitsBoth"
}
```

##### SC-02-02 Swift 项目识别为 swift

对应规格：SPEC-02（有 `Package.swift` → 命中 swift）/ SPEC-03（标注含 Swift）。
准备与操作同 SC-01-01（仅 Package.swift 夹具）；预期：提示词标注含 Swift 且不含 TypeScript（未声明 typescript 时 ts 不命中）。
修订（REQ-20261218-011）：同 SC-01-01。

```code-ref-js
{
  "path": "scripts/tests/bin/loop/lang-router-req-20261218-002.test.mjs",
  "method": "testSwiftProjectRoutesToSwift"
}
```

##### SC-02-03 混合项目全部命中且主栈为 swift

对应规格：SPEC-02（混合项目全部命中，主栈取 swift）/ SPEC-03（TypeScript 与 Swift 标注并存）。
准备与操作同 SC-01-01（混合夹具）；预期：提示词同时标注 TypeScript 与 Swift 并保留 Node.js 标注（三门语言全部命中的可观测形态）。
修订（REQ-20261218-011）：同 SC-01-01。

```code-ref-js
{
  "path": "scripts/tests/bin/loop/lang-router-req-20261218-002.test.mjs",
  "method": "testMixedProjectHitsAll"
}
```

#### 异常流程

##### SC-02-04 清单损坏按未声明处理且不抛错

对应规格：SPEC-02（清单读取或解析失败按「未声明」处理，不抛错）/ SPEC-03（清单损坏时提示词仍成功生成）。
准备与操作同 SC-01-01（非法 package.json + 合法 Package.swift）；预期：`atb loop prompt` 退出码 0，引入判定按未声明走 v1 模式，标注不含 TypeScript（损坏清单下 ts 不命中）。
修订（REQ-20261218-011）：同 SC-01-01；损坏清单下识别数组（js / swift）不再可经 CLI 标注观察（v1 判定行无技术栈段），数组级精度转见 REQ-20261218-011 未覆盖范围。

```code-ref-js
{
  "path": "scripts/tests/bin/loop/lang-router-req-20261218-002.test.mjs",
  "method": "testBrokenManifestTreatedAsUndeclared"
}
```

### SPEC-03 现有调用方改走路由

现有调用方改走路由：`litenvi-policy.mjs` 的技术栈识别改为调用语言路由（REQ-20261218-011 起为 i_ 前缀的 `i_getLanguages`），输出给 Agent 的技术栈标注文字不变。

##### SC-03-01 技术栈标注文字维持现状（回归随例守护）

对应规格：SPEC-03（迁移前后输出给 Agent 的技术栈标注文字不变）。
准备与操作：每条语言路由用例（SC-01-01 ～ SC-02-04、SC-08-01）都先经真实 atb CLI 生成 `atb loop prompt`，断言对应夹具类型的技术栈标注维持现状（Node.js / TypeScript / Swift 文字与实现前一致）；实现侧迁移由既有用例 `bin/loop/stack-aware-prompts-req-20261216-008.test.mjs`（不修订、随全量回归）与本组前置步骤双重守护。
预期：提示词标注文字逐类维持现状，语言路由内部命名（js / ts / swift）不泄漏到输出。
说明：SPEC-03 为行为不变回归，无独立红灯；守护断言随 SC-01-01 用例执行。REQ-20261218-011 修订后本组用例整条断言均经 CLI，本规格由其持续守护。

```code-ref-js
{
  "path": "scripts/tests/bin/loop/lang-router-req-20261218-002.test.mjs",
  "method": "testPureJsProjectRoutesToJs"
}
```

### SPEC-04 接口版本号

接口版本号：栈目录内每个栈文件导出 `version`（本期为 `1`；REQ-20261218-011 起模块导出名为 `i_version`）。启动门禁按静态路由表逐项核对，不为 `1` 就报错，错误信息指出是哪个语言、哪个栈文件类型与实际版本（原 `loadStackSupport` 动态校验随动态加载取消，REQ-20261218-011）。

#### 异常流程

##### SC-04-01 版本写错时报错并指出文件与实际版本（已随 REQ-20261218-011 作废）

对应规格：SPEC-04（version 不为 1 报错，错误信息指出哪个文件、实际版本是多少）。
原准备与操作：伪造栈目录（package-info.mjs 的 version 写成 2）后调用 `loadStackSupport`，断言报错含文件名与实际版本；实现期曾红（模块不存在的存在性断言）、合入后转绿。
**REQ-20261218-011 处置：作废删除**（文件 `stack-support-load-req-20261218-002.test.mjs` 已删，引用不保留）——动态加载与伪造目录注入面取消，版本核对由启动门禁按静态路由表逐项承担，失败路径见 REQ-20261218-011 SPEC-07 与 UC-02。

### SPEC-05 启动门禁（REQ-20261218-011 修订为静态核对）

启动门禁（REQ-20261218-011 修订为静态核对）：`atb serve` 启动与 `atb refine next` / `atb loop prompt` 等命令入口保留启动门禁；动态加载与语言登记表取消（`registry.mjs`、`load-stack-support.mjs` 删除）后，门禁改为按路由文件静态路由表逐项核对每个语言栈对象的每个栈文件组——`version` 为 `1` 且必选方法齐全，任一缺失即非 0 退出并指出语言、栈文件类型与方法名。必选方法表（本期已确认）：`package-info` → `getName` / `getVersion` / `setVersion` / `getLitenviDependency` / `getLintDependency` / `getLintConfigFile`；`code-parser` → `locate` / `listMethods` / `extensions`；`lintest-info` → `testOne` / `testFile` / `testAll` / `lintestAll` / `lintestAllWithCoverage` / `parseResults`（`lint` 可选）；其余栈文件类型的必选方法在后续接入条目登记时按同一机制补充。静态路由下坏栈目录不可注入测试，失败路径由开发改动现场即时暴露（REQ-20261218-011 未覆盖范围 UC-02）。

#### 正常流程

##### SC-05-01 空登记表加载通过且合规栈目录返回登记语言（已随 REQ-20261218-011 作废）

对应规格：SPEC-05 / SPEC-06（原口径：`loadStackSupport` 对内置空表与合规栈目录加载通过并返回登记语言清单）。
原准备与操作：伪造合规栈目录后以默认参数与目录参数调用 `loadStackSupport`，断言登记语言清单；实现期曾红、合入后转绿。
**REQ-20261218-011 处置：作废删除**（同 SC-04-01）——入口正常路径守护由 lang-router 组用例（每例先经真实 CLI 生成 loop prompt）与本单 SPEC-04 静态门禁语义承接。

#### 异常流程

##### SC-05-02 必选方法缺失时报错并指出文件与方法（已随 REQ-20261218-011 作废）

对应规格：SPEC-05（必选方法齐全，缺失报错并指出文件）。
原准备与操作：两个伪造栈目录（分别缺 setVersion、缺 locate）各自调用 `loadStackSupport` 断言报错。
**REQ-20261218-011 处置：作废删除**（同 SC-04-01），缺方法报错由静态门禁承担。

##### SC-05-03 目录名不一致与语言重复均报错（已随 REQ-20261218-011 作废）

对应规格：原 SPEC-05（目录名与小写语言名一致且语言不重复）。
原准备与操作：目录名大小写不一致（登记 js、实际目录 JS，含 run-20261218-1196 人工批复的夹具修订）与重复登记 js 的目录各自调用 `loadStackSupport` 断言报错。
**REQ-20261218-011 处置：作废删除**——目录扫描与语言登记表不复存在，文件名与语言分组由静态导入固定，目录名 / 重复语言校验口径作废（该行为已由规格证明取消）。

##### SC-05-04 登记表不是数组时报错（已随 REQ-20261218-011 作废）

对应规格：原 SPEC-05（登记表必须是数组）/ SPEC-09（不合规即报错）。
原准备与操作：`LANGUAGES` 导出为对象的目录调用 `loadStackSupport` 断言报错提及 LANGUAGES。
**REQ-20261218-011 处置：作废删除**（同 SC-04-01）。

### SPEC-06 契约齐全性核对（REQ-20261218-011 修订为静态核对）

契约齐全性核对（REQ-20261218-011 修订为静态核对）：栈目录契约文件的齐全性改由静态路由表承载——路由文件静态导入全部契约文件并按栈文件类型装配栈对象，门禁与评审按路由表逐项核对导出；「新语言登记进表即纳入验收」的登记表机制随 `registry.mjs` 取消，改为「新语言在路由文件增加一行静态导入与一个 case 即纳入验收」。

#### 正常流程

##### SC-06-01 内置登记表存在且为空数组（已随 REQ-20261218-011 作废）

对应规格：原 SPEC-06（语言登记表是栈目录导出的一张表，本单表为空时契约测试通过）/ 原 SPEC-05（空表下入口正常路径不受影响）。
原准备与操作：读取真实仓库 `scripts/lib/stack-support/registry.mjs` 导出，断言 `LANGUAGES` 是数组且长度为 0。
**REQ-20261218-011 处置：作废删除**（同 SC-04-01）——登记表由静态路由表承载，承接去向见 REQ-20261218-011 test-cases.md 处置表。

##### SC-06-02 空表加载机制可用（已随 REQ-20261218-011 作废）

对应规格：原 SPEC-06（内置登记表为空时契约测试通过、机制可用）。
原准备与操作同 SC-05-01。
**REQ-20261218-011 处置：作废删除**（同 SC-04-01）；非空登记表的逐语言契约检查（原未覆盖范围）随登记表机制一并取消，改为新栈文件类型接入时在路由表与门禁必选方法表登记即纳入验收。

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

未识别：语言路由（REQ-20261218-011 起为 `i_getLanguage`）返回空，调用方按现状提示“未识别到支持的技术栈”并走 V1 模式，不报错。

#### 异常流程

##### SC-08-01 未识别项目返回空且不抛错

对应规格：SPEC-08（语言路由返回空，调用方走 V1 模式提示、不报错）。
准备与操作：无清单项目世界（不写 package.json、不含 Package.swift，REQ-20261218-011 修订）经 `atb loop prompt`；预期：命令成功、引入判定按未声明走 v1 模式，技术栈标注不含任何已识别技术栈。
修订（REQ-20261218-011）：原「空目录夹具 + getLanguages 为 [] / getLanguage 为 ''」直调断言改为无清单项目世界经 CLI 观察未识别路径（识别函数改 i_ 前缀后无测试可达入口）；返回值级精度随直调取消。

```code-ref-js
{
  "path": "scripts/tests/bin/loop/lang-router-req-20261218-002.test.mjs",
  "method": "testUnrecognizedProjectReturnsEmpty"
}
```

### SPEC-09 栈目录不合规

栈目录不合规：启动即失败并指出文件和原因，不允许带着不合规的栈目录运行（REQ-20261218-011 起由静态门禁承担，失败路径不可注入测试，见 REQ-20261218-011 未覆盖范围 UC-02）。

#### 异常流程

##### SC-09-01 加载校验失败即报错并指出文件与原因（已随 REQ-20261218-011 作废）

对应规格：SPEC-09（不合规即报错，不允许带着不合规的栈目录运行）。
原加载层失败行为由 SC-05-03 / SC-05-04（登记表形态不合规）与 SC-04-01 / SC-05-02（文件不合规）红灯覆盖，引用随作废删除不保留；CLI 侧入口失败路径本单未覆盖（内置登记表为空且合规，无法让入口真实加载到坏目录）。
**REQ-20261218-011 处置：作废删除**——不合规判定改由静态门禁按路由表逐项核对承担，失败路径不可注入，承接登记见 REQ-20261218-011 SPEC-07 与 UC-02。

## 未覆盖范围

- **命令入口的失败路径**（SPEC-09「启动即失败并指出文件和原因」的 CLI 侧形态）：`atb serve` / `atb refine next` / `atb loop prompt` 在不合规内置栈目录下非 0 退出的行为，本单未登记红灯——内置登记表为空且合规，无法在测试里让入口真实加载到坏目录。**REQ-20261218-011 修订**：静态路由下坏栈目录持续不可注入，该项由启动门禁静态核对与改动现场即时暴露承接（见 REQ-20261218-011 UC-02）。
- **契约测试对非空登记表的逐语言检查**（SPEC-06 原口径的完整形态）：登记表机制已随 REQ-20261218-011 取消，本项不再适用——新栈文件类型在路由文件登记（一行静态导入与一个 case）并补门禁必选方法表即纳入验收。
- **第三方（项目自带）栈目录**：README 明确本单不做，无用例。
