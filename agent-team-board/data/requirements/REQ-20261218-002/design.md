# 设计 — REQ-20261218-002 技术栈单文件接入：建立 stack-support 栈目录骨架与语言路由

> 分析阶段方案（按看板人工作答确认的口径整理，开发阶段可补实施记录，人可随时批注）。

> **REQ-20261218-011 修订注记（2026-12-18）**：本单方案中的动态加载路线被人工决策「栈目录改为静态路由，取消动态加载」取代——`registry.mjs` 登记表、`load-stack-support.mjs` 动态加载器、package.json exports 过渡声明（实施记录 q2）与加载器行内豁免（q3）一并由 REQ-20261218-011 移除，栈目录契约与骨架导出统一 i_ 前缀，启动门禁按静态路由表逐项核对。下方「模块布局」「入口接线」「契约测试」与实施记录 q2 / q3 按历史口径保留作过程记录，现行口径以 REQ-20261218-011 README 为准。

## 背景

技术栈识别现状散在多处：`scripts/lib/litenvi-policy.mjs` 有一份（`f_detectStacks`，识别 node / typescript / swift），其余模块各自按扩展名或清单文件名判断，写错静默按 JS 处理。本单建立 `scripts/lib/stack-support/` 骨架：语言路由、栈目录登记表、加载校验、契约测试机制、边界 lint 规则；各目录内的栈文件与调用方迁移由 REQ-20261218-003 ～ 007 / 010 承担。

## 方案

**开源选型（REQ-20260909-015）**：无合适开源库——栈目录结构、登记表校验与「识别收敛到单一目录」的边界规则都是 ATB 专属约定，不存在可依赖的现成实现；ESLint 规则借助已有的 atb-eslint-plugin 工程模式（自定义规则用官方 ESLint API 编写），不自研 lint 引擎。未引入新的第三方依赖，不创建 licenses.md。

### 模块布局（本单交付）

```
scripts/lib/stack-support/
├── lang-router.mjs          # getLanguage(projectRoot) / getLanguages(projectRoot)
├── registry.mjs             # export const LANGUAGES = []（内置登记表，本单为空）
└── load-stack-support.mjs   # export function loadStackSupport(stackDir = 内置目录)
```

- **lang-router**：识别规则与现行 `litenvi-policy.mjs` 的 `f_detectStacks` 结果一致，只是改用语言名 `js` / `ts` / `swift`（node → js、typescript → ts）：根目录有 `package.json` → 命中 `js`，且清单声明 `typescript` 依赖 → 同时命中 `ts`；有 `Package.swift` 或 `.xcodeproj` / `.xcworkspace` → 命中 `swift`；混合项目全部命中，`getLanguage` 按 `swift` → `ts` → `js` 取第一个命中；清单读取或解析失败按「未声明」处理，不抛错；未识别返回空。文件读取经 lite-fs（与 litenvi-policy 同口径）。
- **registry**：栈目录根部导出语言登记表 `LANGUAGES`，数组每项 `{ language, files }`。本单内置表为空数组；后续条目接入栈文件时往表里登记。第三方（项目自带）栈目录将来各自带自己的 registry，本单不做。
- **loadStackSupport(stackDir = 内置目录)**：动态导入 `stackDir/registry.mjs`，校验：`LANGUAGES` 是数组；language 不重复且与同名小写目录一致；目录内每个登记文件 `version === 1`（SPEC-04）且必选方法齐全（`typeof === 'function'`，必选方法表见 README SPEC-05）。全部通过返回 `{ stackDir, languages }`；任一不合规抛错，错误信息含文件相对路径、实际值与原因（SPEC-05 / SPEC-09）。错误与校验规则是栈目录加载的唯一事实源，契约测试（SPEC-06）复用它，不另写第二套判断。

### 入口接线

`atb serve` 启动与 `atb refine next` / `atb loop prompt` 等命令入口在装配提示词前调用 `loadStackSupport()`（内置目录），失败即非 0 退出并透出错误信息（SPEC-09）。本单内置登记表为空、内置目录合规，入口正常路径不受影响；入口失败路径在本轮红灯用例中不覆盖（见 test-cases.md 未覆盖范围），由开发实现时接线、后续登记表非空后由契约测试与既有命令用例回归兜底。

### 调用方迁移（SPEC-03）

`litenvi-policy.mjs` 的技术栈识别改为调用 `getLanguages`，内部把语言名映射回现行标注（js → node、ts → typescript、swift → swift），输出给 Agent 的技术栈标注文字不变（回归由既有用例 `bin/loop/stack-aware-prompts-req-20261216-008.test.mjs` 与本单护栏用例守护）。

### SPEC-07 本地 lint 规则

- 规则名 `atb-local/no-stack-detection-outside-stack-support`，在本仓库本地实现，以项目内 plugin 对象（`atb-local`）注入 `eslint.config.mjs`（先例：`atb/no-business-imports-in-lib` 按同一方式按 files 显式接线，但那条规则来自公共插件；本规则不经插件发版）。
- 拦截面：`files: ['scripts/lib/**/*.{js,mjs,cjs}']` + `ignores: ['scripts/lib/stack-support/**']`；命中「测试文件扩展名（`.swift` / `.ts` / `.tsx` / `.mts` / `.cts`）字面量或正则用于分流」与「栈清单文件名（`Package.swift` / `.xcodeproj` / `.xcworkspace`）字面量用于识别」。`package.json` 与 `.mjs` / `.js` 不属拦截面（README SPEC-07 已说明理由）。
- 现有违规经 `allowedFiles` 选项豁免（清单以实现时真实 lint 输出为准，初查约 19 个文件含标记字面量，其中 litenvi-policy.mjs 为 SPEC-03 迁移后仍保留的识别点——迁移是否保留该处识别由开发按最小改动决定，保留则在豁免清单登记）；后续条目逐个消除并缩减清单。

### 契约测试（SPEC-06）

通用契约测试读取栈目录 `registry.mjs` 的 `LANGUAGES`，对每个登记语言跑同一套检查（登记表结构、目录名、version、必选方法——复用 `loadStackSupport` 的校验，用假进程、不依赖真实工具链）。新语言登记进表即纳入验收。本单表为空，契约测试对空表通过、机制可用。

## 风险与边界

- 本单只搭骨架，不改任何既有识别行为：SPEC-03 迁移前后 `atb refine next` / `atb loop prompt` 输出的技术栈标注文字必须逐字一致，回归护栏在红灯用例之外单独守护。
- 入口失败路径（不合规内置目录下 `atb serve` 等非 0 退出）本单不可在不动仓库源码的前提下触发（内置表为空且合规），登记为未覆盖范围，不虚构覆盖。
- 识别结果语言名与现行标注名不同（js/ts/swift vs node/typescript/swift），映射只在 litenvi-policy 一处做，防映射逻辑扩散。

## 实施记录（开发阶段，run-20261218-1200）

本轮从停放现场（atb/parked/REQ-20261218-002，fecfc7a59）复工：骨架、迁移、接线与既有用例修订已在停放前完成，本轮按 hold-answers.md 三条人工答复补齐收尾，全部落在工作区。

- **q1（目录名不一致用例 SC-05-03 的夹具平台差异；决策留痕按测试标题旧编号称 SC-05-02）**：目录名不一致夹具改为「把已建好的 js 整目录改名为 JS」，栈目录顶层只有 JS、登记表仍登记 js（macOS 与 Linux 都可区分）；加载器校验按 readdirSync 返回的真实目录名做区分大小写精确比对（`f_exactEntry`，不用 existsSync / stat）。修订依据已写进 test-cases.md 用例影响说明。
- **q2（导出面整理）**：① package.json 声明 exports 子路径 `./stack-support/lang-router.mjs` / `./stack-support/load-stack-support.mjs` / `./stack-support/registry.mjs`（栈目录公开接口成为入口面文件，公开名无前缀不变；与 REQ-20261218-004 合回时 exports 取并集）；② `scripts/lint/atb-local-plugin.mjs` 具名导出改包内协作命名 `i_atbLocalPlugin`、去掉未被引用的默认导出，eslint.config.mjs 同步改引用。
- **q3（行内豁免）**：`load-stack-support.mjs` 加载登记表与栈文件的两处 `requireModule` 各加一行 `eslint-disable-next-line atb/no-business-imports-in-lib`，行尾注明人工批准依据与移除条件（待 atb-eslint-plugin 补豁免口径并升级依赖后移除，届时另立条目）。
- **验证**：`npm run lint` 0 错 0 警；本单关联用例 `lang-router-req-20261218-002`（6 过）、`stack-support-load-req-20261218-002`（6 过，另空跑 3 轮稳定）、`config/eslint.config.test.mjs`（32 过，含修订后的两条既有用例与护栏）全绿。
- **开发期发现的既有问题（非本单引入，基线提交 d4921f65c 复核同红）**：① `stack-aware-prompts-req-20261216-008` 的 SC-04 恒红——夹具复制真实清单自带 typescript，「未声明 typescript」前提失效，已登记 BUG-20261218-002；② `config/package.test.mjs` SC-PACK-01 红——打包 skills 文档再次出现完整单号，已登记 BUG-20261218-003。两条都不属本单规格与用例范围（本单 SPEC-03 回归以自身用例前置步骤守护，结论：迁移前后各夹具类型的技术栈标注文字逐字一致），不在本单修。
