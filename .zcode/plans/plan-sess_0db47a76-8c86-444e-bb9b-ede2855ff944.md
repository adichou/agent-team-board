# 22 个 testing-* 用例改造成 Blackbox 用例

## Context

`scripts/tests/testing-*-req-20261007-001.test.mjs`（22 个文件，REQ-20261007-001 皮下 TDD 基建合同）是白盒形态：11 个直接 import `scripts/lib/testing-*.mjs` 内部函数，11 个依赖 litenvi VM 世界（`buildMockEnvironment`/`SourceTextModule`）被 run-all.mjs 的迁移期排除规则挡在 `npm test` 之外。按用户确认的口径改造：

- **纯 Core 合同退役删除**（8 个，测的模块无产品入口——确认核验流程 `confirm-store.mjs#runProjectTests` 直跑 npm test，不接探针/注册器/观察器）：testing-coverage、testing-counts、testing-tool-adapter、testing-registrar、testing-observer、testing-observer-contract、testing-results、testing-results-boundary。lib 源码不动。
- **路由组走 lite 黑盒世界**（openBoard + `fixture.environment.http.request` 直调进程内真实服务）。
- 其余经真实入口改造成 Blackbox：真实 state-guard 进程（hook/freeze/command）、真实探针预加载进程（probes）、真实 server 启动进程（R8）。

产出：`scripts/tests/blackbox/testing/` 新目录 7 个用例文件，删除 22 个顶层旧文件；不改任何生产源码；run-all.mjs 无需改（按内容标记动态发现）。

## 新文件规划（scripts/tests/blackbox/testing/）

全部沿用仓库用例注释格式（「场景：」一行 + 输入/预期标注 + 单号 REQ-20261007-001 + 来源文件映射），node:test 组织，**保留原稳定用例 ID**（LOCK-xx / DOC-xx / CASE-xx / R-x / COV-08P…）写入测试名。顶部 `import 'litenvi-node/network-guard.cjs'`。

### 1. `testing-freeze.test.mjs` — 冻结账本写保护（真实守卫进程）
- 来源：testing-freeze 全部、testing-boundaries 的 LOCK-03 判定部分
- 形态：spawn 真实 `scripts/state-guard.mjs`（file/bash 模式）+ 真实临时目录 + lib `createFrozenBaseline` 播种账本；断言 exit 0/2 + stderr 文案
- LOCK-01 写前拒绝（冻结文件/账本/证据路径）、LOCK-02 symlink/父目录/删除、LOCK-03 动态写目标未知判「判定」、LOCK-04 新测试允许/登记后拒绝/其他条目证据、LOCK-09 冻结内容变化拒绝
- 播种合同小节（直调 lib，随播种面保留）：createFrozenBaseline 编号/清单/范围负例；assertFrozenBaseline 跨项目归属拒绝（无守卫可观测面，保留直测）；COV 部分（analyzeChangedCoverage/istanbul）随纯 Core 口径退役

### 2. `testing-hook.test.mjs` — 守卫适配器（真实 state-guard 进程）
- 来源：testing-hook 全部、testing-project-boundary（LOCK-SCOPE）、testing-unconfigured（LOCK-COMPAT）
- file/bash/patch 三模式写前拦截、patch Add/Move to、`cat >` 自写拒绝、路径归一（nested cwd 绝对路径）、账本损坏保守拒绝、账本/目录/看板缺失放行、无看板项目不接管（unknown 通道）、存量未配置项目保持原守卫流程

### 3. `testing-command.test.mjs` — 冻结命令授权（真实守卫 bash 模式）
- 来源：testing-command、testing-command-entry、testing-command-runtime、testing-command-scope（4 合 1）
- 受控命令放行 / `;` `>` `\n` `|` 反引号 `--skip` 弱化拒绝 / 旧基线无授权 / 命令清单与内容绑定负例 / 实际入口绑定（非 node 入口、未冻结脚本、工作目录错绑、空格引用）/ 运行时工具漂移与缺失 / 相对工具路径 / 裸 node / 项目外运行时与父目录写保护 / 只读 git 白名单（--ext-diff/--textconv/--pre 拒绝、status/diff/cat/rg 放行）/ 空账本不接管

### 4. `testing-policy.test.mjs` — 规范文档同步（lite 世界，POST /api/tasks/quality）
- 来源：testing-policy-doc 全部（生成器纯函数与形态容错重铸为 payload 变体 + 落盘文件内容断言）
- DOC-01 首次生成/人工保留、DOC-02 幂等 unchanged 与开关重生成不残留、DOC-03 冲突原文不动（人工文档/被编辑区块/缺标记）与失败回滚、DOC-04/05 版本与配置漂移（经 policyDoc 状态 + 再保存 unchanged/changed 观测）、缺省 meta/空配置/GitHub 来源/未解析版本/空命令数组

### 5. `testing-evidence.test.mjs` — 证据读取与门禁（lite 世界，GET /api/testing/evidence、/api/testing/report）
- 来源：testing-evidence 全部可经 API 观测部分、testing-routes 的 R3
- 完整证据组合展示（用例行/方法关联/红绿两阶段/全量计数/developVerified/analysisRed）、空态、部分缺失与损坏 JSON、旧 runId stale、门禁 off/passed/unmeasured/failed、HTML 只读 404、BUG- 前缀与非法编号 400、种子畸形证据验证展示回退
- 退役子断言：`testCasesPresentation(null)` 等 API 不可达的纯函数回退形态

### 6. `testing-routes.test.mjs` — 路由与服务回归（lite 世界直调 HTTP）
- 来源：testing-routes 的 R1/R2/R4/R5/R6/R7
- R1 quality 保存+规范同步+MEIT 本地库校验与拒绝+非法布尔；R2 validate 核验（本地 ok/GitHub 需确认/非法来源）；R4 未注册/未初始化/非法条目 400；R5 静态/405/跨站 403/AtbError 400/ghost 500/health 透传；R6 空体/无 meit 局部保存/非法命令数组回落/report 非法条目；R7 重铸为真实 HTTP（缺 project 400、projects 非数组判未注册、坏 JSON 体回退空体保存成功）
- 头注释登记结构性缺口：注册表不可读（HOME 指向缺失文件）在 lite 世界不可复现（homedir 为真实主目录），随 VM 世界装配退役
- R4/R7 的模块直连断言（handleTestingApiRoutes 直调、fake req/res）全部退役为非黑盒

### 7. `testing-server.test.mjs` + `testing-probes.test.mjs` — 真实进程用例（不 import lite-board）
- testing-server.test.mjs：R8 缺省环境变量启动 ×2（剥离 ATB_* spawn 真实 server.mjs，端口占用双形态、ATB_SHUTDOWN_FORCE_MS 时限）
- testing-probes.test.mjs：COV-08P（ESM/VM/子进程三上下文探针采集——断言报告文件数量与原始计数形态：target 函数计数>0、absent 为 0，不再经 mergeInstrumentedCoverage/analyzeChangedCoverage 消费）、COV-09P（测后变更/缺配置失败）、COV-09P-AUDIT（捕获映射违规仍失败，不归档探针）；保留 Node 24 registerHooks 能力守卫（响亮 skip，非通过）

## Harness 最小扩展（scripts/tests/blackbox/lite-board.mjs）

`httpRequest` 增加第 4 个可选参数 `headers`（`...(headers)` 无条件展开，**零新增分支**），回包对象补 `headers: res.headers` 字段——跨站 403 需 Origin 头、report 需断言 content-type。向后兼容（既有调用不传即原语义），既有 blackbox 用例零影响。

## 删除

22 个顶层 `scripts/tests/testing-*-req-20261007-001.test.mjs` 全部删除（`rm`，当前分支 subcutaneous-refact 走 REQ-20261008-001 分支豁免，无需认领锁；不用 git rm 以避开守卫解析盲区）。已确认无其他文件引用它们；ledger（blackbox-migration-ledger.json）中无这批文件的记录，无需改台账。

## 退役保护清单（随本改造失去用例守护，lib 源码保留）

- testing-coverage / counts / tool-adapter：analyzeChangedCoverage、mergeInstrumentedCoverage 全部分支合同
- testing-registrar：registerCaseBaseline / appendRegisteredCases / verifyRegisteredSources 全部合同
- testing-observer ×2 / testing-results ×2：observeNodeTests 事件合同、validateCaseManifest / verifyAnalysisResults / verifyDevelopmentResults 合同
- 边角：assertFrozenBaseline 收口侧直测大部分转守卫可观测断言；COV-09 类损坏计数负例；R7 注册表不可读形态；API 不可达的纯函数回退形态

## 验证

1. 逐文件跑新用例：`node --experimental-vm-modules --test scripts/tests/blackbox/testing/<file>`（lite 世界文件与进程文件同法）
2. 冒烟既有 lite 用例 2 个（如 setting/settings、requirements/requirements-list）确认 harness 扩展无回归
3. `node scripts/tests/blackbox.test.mjs` 整套聚合（新增 7 文件，确认 perFile 30s 预算内与聚合摘要）
4. `npm test` 全量（后台跑，如实报告结果与分支上既有无关红）
5. 不做任何 git commit / atb report（遵守全局不自动提交与分支豁免口径，收口由人工/后续流程处理）
