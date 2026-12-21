# 设计 — BUG-20261221-009 被识别为 TypeScript 但测试是 .mjs 的项目：分析阶段登记不了红灯用例，无红灯声明又与编号规格映射互斥

> 由 Agent 在分析阶段补全（2026-12-21），人可随时批注。

## 引入来源（源单）

- 引入来源：BUG-20261217-017（引入「用例技术栈一致性门槛」：凭清单 typescript 依赖把项目判为 TS，拒绝 JS 系扩展名的新登记引用——判定不看项目实际测试文件形态，是路线 A 被堵的直接来源；单号经 `atb show` 核验存在）。
- 组合条件（非直接引入，但共同构成死锁，一并归因）：
  - REQ-20261125-001（引入红灯用例登记门槛与 `--no-red-tests` 声明：声明时用例文档不得有引用块）；
  - REQ-20261201-001（引入规格映射核对：每项编号规格至少一个 code-ref 用例引用，豁免行只豁免专用用例说明块）。

单凭 017 的门槛（路线 A 堵死）本可走无红灯声明；单凭映射要求（路线 B 堵死）本可正常登记引用。两条规则叠加后两条 done 路线互锁。BUG-20261220-001 已给拒绝提示补了 atb.language 声明出路，但「声明尚未写入」的场景（恰是声明类需求自身）仍被锁死，本单在此之上把判定与组合规则补齐。

## 根因分析

代码级定位（2026-12-21，工作区 dev 基线 000e460a0）：

1. **门槛判定只看依赖清单**：`scripts/lib/refine-verification.mjs` `f_references()` 里 `const tsProject = i_getLanguages(root).includes('ts')`。未声明语言时 `i_getLanguages`（`scripts/lib/stack-support/lang-router.mjs`）按「清单声明 typescript 依赖」追加 ts——声明 typescript 只说明项目能处理 TS（解析器、构建工具、类型检查都可能是引入动机），不代表项目自身用 TS 写测试。判定没有参考项目实际的测试文件形态。
2. **无红灯声明禁止引用块**：同文件 `i_verifyRefineTests()`——`if (blocks.length) throw new Error('--no-red-tests 声明与已有 code-ref-js / code-ref-swift 引用冲突…')`。
3. **映射核对无条件要求引用**：`scripts/lib/refine-spec-mapping.mjs` `i_verifySpecMapping()`——`if (!entry.refs) problems.push('规格 X 没有用例引用…')`；「豁免专用用例：理由」只放行「没有专用用例说明块」，不放行「没有用例引用」。核对点有两处：refine done（`refine-store.mjs` 的工作区路径 `f_commitWorktreeAnalysisRound` 与看板路径 `f_verifyBoardSpecMapping`）和开发上报（`report-spec-mapping.mjs` `i_checkReportSpecMapping`，被 `atb report` 与批量 run receipt 调用）。
4. **死锁组合**：TS 识别项目登记 .mjs 引用被拒（路线 A）→ 改无红灯声明须删光引用块 → 编号规格逐项报「没有用例引用」（路线 B）→ 只能 `refine hold` 挂起。`.ts` 改写在未声明 TS 加载器的项目里跑不了裸 `node --test`（Node 22 不加载 .ts），不是出路。
5. **报错不点名组合冲突**：路线 A 的报错只谈「应用 .test.ts」；路线 B 的 `--no-red-tests` 冲突报错只说「去掉声明按常规核验」，不提删引用块后会撞上映射要求——执行者要把两条路各试一遍才能确认被锁死。

## 方案

**开源选型（REQ-20260909-015 白名单口径）**：本单为 ATB 自身核验规则的判定修正，无新增外部依赖，不引入开源库。

### 定案 1：技术栈门槛改看项目自身测试文件形态（EXPECT-01 / EXPECT-03）

`f_references()` 的 `tsProject` 判定改为：显式声明 `atb.language` 为 `ts` 时恒为 true；显式声明 `js` 时恒为 false；未声明时按「项目自身范围（排除 node_modules、.git 与看板运行时目录等第三方/非项目自身目录）是否存在 `.test.ts`（含 `.test.tsx/.mts/.cts`）文件」判定——存在即视为实际使用 TS 测试（门槛照旧触发），不存在即放行 JS 系引用。检测在领取回执生成约定同源的语言路由之上补充文件形态信号，不改变语言路由本身（领取提示与栈标注不动）。拒绝提示在未声明场景保留 020-001 的声明出路提示，并写明判定依据（实际存在 .ts 测试文件）。

### 定案 2：无红灯声明与规格映射允许并存（EXPECT-02）

- `i_verifySpecMapping` 增加无红灯形态入参：调用方声明本次为「无红灯声明收尾」时，跳过「每项规格至少一个用例引用」检查，其余检查（同编号条目、完整规格文字一致、专用用例块或有效豁免行、编号重复、多余条目）全部保持。
- refine done 侧：`i_finishRefineRun` 把本次 `noRedTests` 标志传入工作区与看板两条映射核对路径。
- 开发上报侧：`i_checkReportSpecMapping` 依据该条目分析阶段落账的无红灯声明（refine 运行记录）套用同一豁免——开发新增了已登记用例（引用块出现）时豁免自然不生效，走常规核对。
- 冲突报错（`i_verifyRefineTests` 的引用冲突分支）改为同时写明两条出路：①去掉声明按常规红灯核验（登记引用将执行 lint 与红灯）；②去掉引用块按无红灯声明收尾（编号规格的用例引用要求随声明豁免）。

### 定案 3：文档同步（验收 5）

atb-refine 的 v2.md 与 atb-req「用例登记与上报核对」节补一段这类项目的做法：未声明语言、实际测试是 .mjs 的项目按常规登记 .mjs 红灯用例（门槛只拦实际使用 TS 测试的项目）；确无红灯的项目用无红灯声明收尾，编号规格在声明下豁免引用要求。随本单文档组提交。

### 不做（范围边界）

- 不改语言路由与领取输出的 TypeScript 生成约定提示：它是引导文字，不构成登记门槛；SPEC-01 落地后不再阻塞收尾，文案调整留待有真实误导反馈再立项（UC-02）。
- 不改显式声明 js / ts 分支的判定（REQ-20261218-014 已确认的行为，UC-01）。
- 不处理「.ts 用例在未声明 TS 加载器的项目里无法被裸 node --test 加载」的运行器问题：本单落地后这类项目直接按 .mjs 登记红灯用例，无需改写 .ts（UC-03）。

## 风险与边界

- 「实际存在 .ts 测试文件」的扫描须排除第三方依赖目录，否则 node_modules 里第三方包自带的 .ts 测试文件会造成误判（把纯 JS 项目当 TS 项目）。用例夹具的 node_modules 是指向宿主仓的符号链接，天然覆盖该风险。
- 修订两个既有用例文件的夹具（BUG-20261217-017 两例、BUG-20261220-001 一例）：它们的假项目同为「未声明 + 无 .ts 测试文件」形态，新判定下会放行；给夹具补一个真实 `.ts` 测试文件即可让门槛场景继续成立，断言不动。详见 test-cases.md「受影响清单」。
- 映射豁免只认「理由合规且核验通过的无红灯声明」，不开放人工/开发侧绕过：引用块仍在时声明照旧被拒。
- 开发上报豁免依赖分析阶段落账的声明留痕；分析在旧版本完成（无声明记录）的存量条目不追溯，开发阶段按现行口径补登记用例或人工移入计划。

## 实施记录（2026-12-21，开发轮 dev-10，工作区 atb/BUG-20261221-009）

### 改动清单

- **定案 1（EXPECT-01 / EXPECT-03）** — `scripts/lib/refine-verification.mjs`
  - 新增私有 `f_hasTsTestFiles(root)`：递归扫描项目自身范围（排除 node_modules、.git 与看板目录 agent-team-board）是否存在 `.test.ts` / `.test.tsx` / `.test.mts` / `.test.cts` 测试文件；目录读取失败按「不存在」处理，符号链接目录不跟随（不越出项目根、依赖目录不误判）。
  - `f_references()` 的 TS 判定改为：显式声明 atb.language=ts 恒为 TS、显式声明 js 恒不为 TS（REQ-20261218-014 分支不变）；未声明时按上述文件形态扫描判定。未声明场景的拒绝提示写明判定依据「项目自身实际存在 .ts 测试文件」并保留 atb.language 声明出路；显式声明 ts 的报错文字不变。
- **定案 2（EXPECT-02）**
  - `scripts/lib/refine-spec-mapping.mjs`：`i_verifySpecMapping` 新增 `noRedDeclared` 入参——声明时豁免「每项规格至少一个用例引用」，其余要求保持；「没有专用用例」问题行在条目范围内没有引用块时如实说明（不再误报「登记内容不可解析」）。
  - `scripts/lib/refine-verification.mjs`：`--no-red-tests` 与引用块冲突的报错同时写明两条出路（去掉声明按常规核验 / 去掉引用块按无红灯声明收尾）。
  - `scripts/lib/refine-store.mjs`：`f_commitWorktreeAnalysisRound` 与 `f_verifyBoardSpecMapping` 接收并传入 `noRedDeclared`（取声明核验通过后的 `declaration.noRedTests`）；`i_latestAnalysisTestResult` 下沉为独立模块（见下），原位再导出保持既有导入面不变。
  - `scripts/lib/refine-analysis-result.mjs`（新建）：`i_latestAnalysisTestResult` 的独立实现——report-spec-mapping 直接导入 refine-store 会成依赖环（refine-store → core → batch → report-spec-mapping，被 lint 规则 atb/no-import-cycles 拦截），按「下沉共同实现到独立模块」抽到本叶子模块（只依赖 core-base 与 litenvi fs）。
  - `scripts/lib/report-spec-mapping.mjs`：`i_checkReportSpecMapping` 按分析阶段落账声明（`i_latestAnalysisTestResult` 的 declared 形态）套用同一豁免，存量条目（无声明记录）不追溯；豁免形态的通过文案注明「用例引用要求按分析阶段登记的无红灯声明豁免」。
- **定案 3（验收 5 文档化）** — `skills/atb-req/SKILL.md`「用例登记与上报核对」前两条补该类项目口径与豁免说明；`skills/atb-refine/v2.md`「分析产出红灯用例并登记」新增一条该类项目的做法（含 .ts 改写不可行、两条收尾路线不再互锁）。

### 验证（命令、范围、退出码与结果，均在条目工作区执行）

- lint：`npx eslint scripts/lib/{refine-verification,refine-spec-mapping,refine-store,refine-analysis-result,report-spec-mapping}.mjs scripts/tests/bin/tasks/refine-{mjs-redlight,nored-mapping}-bug-20261221009.test.mjs --max-warnings 0` → 0 错误 0 警告（中途曾因 report-spec-mapping → refine-store 依赖环被 atb/no-import-cycles 拦截，按提示下沉后通过）。
- 本单 4 例：`node --test scripts/tests/bin/tasks/refine-mjs-redlight-bug-20261221009.test.mjs scripts/tests/bin/tasks/refine-nored-mapping-bug-20261221009.test.mjs` → SC-01 / SC-03 / SC-04 绿（3 pass / 1 fail）。
- **SC-02 红在用例自身笔误（非业务缺陷）**：`refine-nored-mapping-bug-20261221009.test.mjs` 的 SC-02 调用 `refine done` 漏传 `--json`（同文件 SC-01 带了），断言却 `JSON.parse` 回执——实现落地后命令退出码 0、输出「✓ 已收尾完善运行 …（done）」，用例红在 `JSON.parse` 人工可读输出（SyntaxError）。业务行为已达成（回执 done、autoPlan 跳过转入计划、条目保持 accepted）。按合同开发不自行改已确认用例，本轮交回分析修订（补 `--json` 即可；SC-02 引用块原文不变，修订后属领取时已有登记、不要求红灯）。证据落盘运行目录 `sc02-evidence.md`。
- 护栏（夹具已由分析阶段补真实 .ts 测试文件，断言未动）：`node --test refine-stack-mismatch-bug-2026121717 / refine-stack-gate-bug-20261220001 / manifest-language-req-20261218-014` → 11/11 绿。
- 触及模块的既有用例：`node --test spec-mapping-no-dedicated-case-req-20260916-008 / dev-report-spec-mapping-req-20261201-003 / refine-verification-req-20261124-002` → 64/64 绿（常规形态通过文案不变，豁免文案只在声明形态出现）。
- UC-04（EXPECT-02 开发上报侧，分析阶段未设红灯）开发自验：一次性脚本驱动真实 `i_checkReportSpecMapping`（不入仓库套件）——有落账声明 → `kind=pass` 且文案注明声明豁免；无声明对照 → `kind=blocked`、拦「规格 EXPECT-01 没有用例引用」。符合定案 2。
- i18n：本单不涉及界面文案（scripts/web/i18n.js 未改动）。

### 遗留与交接

- SC-02 待分析侧补 `--json` 后即绿；实现、护栏与文档均已就绪，现场随停放保留。
- UC-04 已按开发合同自验通过；如分析轮认为应升级为套件用例，按「开发新增用例必须登记」合同补登记即可。
