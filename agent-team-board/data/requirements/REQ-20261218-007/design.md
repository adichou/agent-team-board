# 设计 — REQ-20261218-007 技术栈单文件接入：release-info 统一打包命令与上架目标

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

发布链路里所有按「`package.json` + npm」写死的环节（版本写回、依赖检查、版本查重、打包、上传）要改从栈目录取；同时给「没有发布能力的栈」一个明确的开始前拦阻，不再中途报错或静默跳过。分析轮人工作答定了两条口径：未支持上架目标在流程开始前拦下（不在第⑫步落账后失败）；`target()` 只选上传通道，是否上传仍按 `publishConfig.registry` 判定。

上游静态路由改造（REQ-20261218-011）已合入主分支 fix-timer：`lang-router.mjs` 静态导入各栈文件并按语言 switch 分发（`i_stackOf` / `i_getLanguages` / `i_getLanguage`），契约文件导出统一 i_ 前缀、栈对象方法保持裸名，动态加载器与登记表已删除，启动门禁在命令入口（`scripts/atb.mjs` `f_ensureStackSupport`）按路由表静态核对。本条目文档在 2026-12-18 的分析轮已按该口径修订（原写于动态加载口径，开发交回分析）。

## 方案

（技术选型、接口设计、影响面）

**开源选型（REQ-20260909-015）**：本单为仓库内自研结构改动，不引入新的第三方库（沿用既有 litenvi-node 门面与栈目录静态路由骨架），不创建 licenses.md。

### 文件与接口（静态路由口径）

- 新增 `scripts/lib/stack-support/js/release-info.mjs` 与 `scripts/lib/stack-support/ts/release-info.mjs`：契约导出统一 i_ 前缀——`i_version`（为 `1`）、`i_pack()`（`{ command: 'npm', args: ['pack'] }`）、`i_target()`（`'npm'`）。ts 复用 js 实现（同一 `package.json` 事实源，与 lintest-info 的做法一致）。文件私有实现（f_）按访问级别规则不带前缀导出。
- `scripts/lib/stack-support/lang-router.mjs`（路由登记）：为 js / ts 各加一行静态导入（`i_version` / `i_pack` / `i_target`，ts 用别名防冲突），并在 `i_stackOf` 的 `js` 与 `ts` case 里把栈对象各加一组 `'release-info': { version, pack, target }`（方法名保持裸名，REQ-20261218-011 SPEC-01 / SPEC-02 口径）。新增栈文件类型的接入方式就是「栈目录加文件 + 路由加一行静态导入 + case 内加一组」，无运行时目录扫描、动态 `require` / `import()` 或语言登记表。
- `scripts/atb.mjs`（启动门禁登记）：`f_REQUIRED_STACK_METHODS` 增加 `'release-info': ['pack', 'target']`——`i_stackOf` 的生产消费方（`f_ensureStackSupport`）由此按静态路由表逐语言核对 `release-info` 组的 `version` 为 `1` 与必选方法齐全（REQ-20261218-002 SPEC-05「其余栈文件类型的必选方法在后续接入条目登记时按同一机制补充」的落地）。
- Swift 目录本单不提供 `release-info.mjs`（纯 SwiftPM 项目走 SPEC-04 拦阻）。

### 发布链路改动（scripts/lib/build-publish.mjs 为主）

- **开始前拦阻（新）**：`i_start` 在重置动作清单后、执行第①步前，经 `i_getLanguages` 取项目命中栈（顺序 swift → ts → js），逐个栈经 `i_stackOf` 取栈对象的 `release-info` 组（静态路由；无「加载」动作——路由是纯函数查表）。全部命中栈都没有 `release-info` 组 → 运行直接置失败、错误信息「当前技术栈未配置发布，无法发布」、十三步全部保持 pending、走既有确认锁回退（`f_rollbackConfirm`）；`target()` 不在已实现通道集合（本期仅 `'npm'`）→ 同一位置失败、错误信息「该上架目标暂不支持上传」。两条路径都不落账第⑫步（`f_releasedStep` 不会执行，条目自动完成不会触发）。
- **②③ 步改 package-info**（上游 REQ-20261218-003 开发中、已实现待合回——本项接线以 003 合回 dev 为前提，003 未合回时先落地上文其余改动）：`f_depsCheckStep` 的依赖清单与 `f_remoteVersionStep` / `f_versionCheckStep` 的名称、版本读取改调 package-info（经栈对象裸名方法；行为等价替换；main 分支清单读取仍走 git show + package-info 的解析能力或保持现状，开发时以最小改动为准，行为不变即可）。
- **⑥⑨ 步改 release-info.pack**：`f_packToRunDir` 的 `['pack', '--json', '--pack-destination', dest]` 改由栈对象 `release-info.pack()` 提供命令模板（`--json --pack-destination` 参数由调用方按产物核对需要追加，模板给基础命令 `{ command: 'npm', args: ['pack'] }`）。
- **⑤⑧ 步改 lintest-info.lintestAll**：经栈对象 `lintest-info.lintestAll()` 调用（REQ-20261218-005 已合入），本单只完成接线。
- **⑬ 步按 target 选通道**：`f_publishStep` 先按栈对象 `release-info.target()` 结果选通道（npm 通道即现有 `f_publishNpmStep` / 跳过分支），随后沿用清单判定：`run.npm?.registry` 缺失照旧跳过并显示「未配置 npm 仓库（package.json 缺 publishConfig.registry），按本地版本包完成，不上传」，文案与行为都不变（人工作答 q2）。
- **发布检查的版本写回**：写回动作按现行口径在发布检查环节由指引驱动（release-stability 生成文案），本单把其中「写 `package.json` 等清单版本字段」的工具口径改为 `package-info.setVersion`；写回失败即停（SPEC-06）。

### 影响面

- 改动入口：`i_start`（新拦阻）、`f_publishStep` / `f_packToRunStep` / `f_depsCheckStep` / `f_remoteVersionStep`（等价替换）。已按被改入口反查全部调用方测试，核查结论见条目 test-cases.md「既有用例影响核查」：JS 项目与混合项目用例不受影响；两条新拦阻为新分支，无既有用例走到。
- 提示文案为服务端运行记录错误原文，界面原样展示；涉及的界面包装词条若新增，在 `scripts/web/i18n.js` 中英文同步。
- 用例断言口径（静态路由下）：测试不得直接导入栈目录模块（契约导出为 i_ 前缀，`atb/no-out-of-level-access`）——本单用例全部经发布页真实接口（`/api/build-publish/*`）断言；`release-info` 契约的模块级断言不再设立（处置见 test-cases.md 处置表与未覆盖范围 UC-03）。

## 风险与边界

- 栈能力取用在 `i_start` 里做：`i_create`（创建运行草稿）不受拦阻影响，失败信息统一走运行记录，与既有失败展示一致。静态路由是同步纯查表，不引入新的异步或失败形态。
- `target()` 与任务设置里 `releaseTargets` 配置的关系：配置只保留「是否配置 npm 发布识别」（设置页 npm 锁定），上传通道一律由 `target()` 决定；App Store 配置的「按本地版本包完成」分支本单不动（README 边界已写明）。
- 内置 js / ts 的 `target()` 恒为 `npm`，SPEC-05 分支对内置栈不可达——该规格是未来新增栈的契约，可执行用例按豁免处理（见 test-cases.md SC-3）。
- lint 规则 `atb-local/no-stack-detection-outside-stack-support`（REQ-20261218-002，fix-timer 已接线）下，发布链路不得再按扩展名 / 清单名自行判断技术栈，一律经 `lang-router`。
- 开发复工前提：先同步来源分支 fix-timer（取得静态路由栈目录；本工作区停放在 011 合入前的合并点上），003 未合回时按上文「②③ 步」的次序说明处理。

## 开发记录（run-20261218-1225）

> 复工时认领即由系统完成 fix-timer 同步合并（HEAD 含 011 / 003 / 004 的全部合回提交），003 已合回，上文「②③ 步」按其合回后的接线实施。

### 已落地

- **契约文件**：新增 `scripts/lib/stack-support/js/release-info.mjs`（`i_version = 1`、`i_pack()` 返回 `{ command: 'npm', args: ['pack'] }`、`i_target()` 返回 `'npm'`）与 `ts/release-info.mjs`（逐个具名再导出 js 实现，与 ts/package-info 同做法）。
- **路由登记**：`lang-router.mjs` 为 js / ts 各加一行静态导入（`i_version` 以别名防与 lintest-info / package-info 撞名），`i_stackOf` 对应 case 各装配一组 `'release-info': { version, pack, target }`（裸名方法）；swift case 不装配该组。
- **启动门禁登记**：`scripts/atb.mjs` `f_REQUIRED_STACK_METHODS` 增加 `'release-info': ['pack', 'target']`——js / ts 两组纳入逐语言核对（version 为 1、方法齐全），swift 无该组自然跳过；`node scripts/atb.mjs list` 实测门禁通过。
- **开始前拦阻（SPEC-04 / SPEC-05）**：`build-publish.mjs` 新增 `f_releaseStackOf(root)`（命中栈按主栈优先序 swift → ts → js 回退取第一个带 release-info 组的栈对象，同时携带同组 package-info 供②③步复用）与 `f_failBeforeSteps`；`i_start` 在动作清单重置后、第①步执行前拦截——全部命中栈都没有 release-info 报「当前技术栈未配置发布，无法发布」，`target()` 不在已实现通道集合（`f_UPLOAD_TARGETS = ['npm']`）报「该上架目标暂不支持上传」；两路运行直接失败、十三步保持 pending、确认锁回退（第⑫步不落账）。`i_create` 不受影响；`i_start` 仅发布接口一处调用方，定时发布等入口不触及。
- **②③步改 package-info**：`f_depsCheckStep` 的 dev 依赖清单改经栈对象 `getDependencies`（扁平清单按分组还原后喂 `i_changedDeps`，差集与遍历顺序不变；清单缺失按「无 package.json」处理）；`f_remoteVersionStep` 包名改 `getName`；`f_versionCheckStep` 的 package.json 存在性（`hasManifest`）与版本（`getVersion`）改经栈对象，锁文件与插件清单核对不在契约内、保持直读。损坏清单在第①步即按核对失败停下，②③不会拿到损坏清单，失败判定与现状一致。
- **⑥⑨步改 release-info.pack**：`f_packToRunDir` 的命令改由栈对象 `pack()` 提供（模板 `{ command: 'npm', args: ['pack'] }`），`--json --pack-destination` 由调用方追加；执行走新的 `f_packExec`（与 f_npmExec 同一 execFile 门面、同一超时与输出上限），JS / TS 的实际命令与失败文案（「npm pack 失败：…」）逐字节一致。
- **⑬步按 target 选通道**：`f_publishStep` 先按栈对象 `target()` 选通道——集合外目标抛「该上架目标暂不支持上传」（防御分支，开始前拦阻后对内置栈不可达，且保证「发布不算完成」）；npm 通道沿用既有判定（任务设置上架目标非 npm 的跳过分支、`publishConfig.registry` 缺失跳过分支文案与行为都不变）。
- **发布检查的版本写回（SPEC-06）**：`release-stability.mjs` 发布检查需求说明「把版本号写入 dev」一条补齐工具口径——package.json 顶层 version 字段按 package-info 定点写回（setVersion：只替换 version 字符串值、保留文件原格式），写回失败即停、不得跳过或伪造；动作清单第①步核对失败即停为既有口径不变。
- **用例**：无新增用例（分析轮唯一红灯 SC-2 实现后转绿；本单其余规格由既有发布回归守护，处置见 test-cases.md）。

### ⑤⑧步（dev / main 全量测试）接线的实施口径

分析轮计划「⑤⑧ 改经栈对象 lintestAll 调用」。实施时核对上游先例与回归基线后按等价口径落地：REQ-20261218-005 已把「发布前 main 全量」的 Swift 通路迁入栈目录（`build-main-test.mjs` 经 `lintest-info` 判定 V1 / V2 并构造全量命令），同批迁移的「批次全量」消费方（`batch.mjs`）Node 通路也保持 `npm test` 门面不变——栈目录承接的是「命令知识」，执行门面不随迁移改变。本单若把 dev / main 全量测试的执行命令换成 `lintestAll` 模板直调（node 直调替代 `npm test`），会改变命令账本形态并击穿既有发布用例的 npm 命令边界打桩（release-run-steps SC-01 / SC-02 以 `npm test` 打桩断言 TAP 与重跑形态，属已确认用例、不可改），违背 SPEC-03「行为不变」；故 ⑤⑧ 维持现状执行通路（Swift V2 已走栈目录、Node 通路保持 npm 门面），不在本单强改，留待测试命令门面统一的后续条目处理。

### 验证结果

- 红灯复核：同步 fix-timer 后、实现前 `node --test scripts/tests/ui/build/release-stack-support-req-20261218-007.test.mjs` 1 例 0 绿 1 红（现行实现第①步报「版本号尚未写入 dev：package.json 缺失（无法核对版本号）」，与分析轮登记一致）。
- 实现后同一文件 1 例全绿；既有发布回归四件套 + 本单用例合跑 11 例全绿：`release-run-steps-req-20261215-004`（十三步全流程 / 失败重跑）、`release-publish-auth-req-20261215-004`（凭证失效 / EOTP / 网页验证）、`release-remote-links-req-20261214-013`（推送链接）、`swift-release-maintest-req-20261216-012`（混合项目 Swift V2 main 全量）。
- `npm run lint`：0 错误 0 警告（真实 ESLint，`eslint . --max-warnings 0`）。
- 开发过程一次自纠：①步替换初版残留 `manifest` 局部变量引用（ReferenceError 致全流程失败），已修正为 `hasManifest` 后复测全绿。
