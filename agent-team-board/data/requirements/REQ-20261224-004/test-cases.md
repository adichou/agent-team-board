# REQ-20261224-004 用例

## 用例统计

共登记红灯用例 10 例：本单新登记 5 例（CLI 收口通道 3 例 + 看板确认卡 2 例），既有用例按本单规格修订转红 5 例（closeout-guard-packagejson-bug-20261224-003 三例、closeout-guard-packagejson-bug-20261223-003 一例、eslint-review-bug-20261224-001 一例）。按主分组各计一次：SPEC-01 两例（SC-01、SC-07）、SPEC-02 五例（SC-02 与修订组 SC-03）、SPEC-03 两例（SC-04、SC-05）、SPEC-04 一例（SC-06；锁文件单独改动与普通条目「不触发确认」的不变方向属既有行为护栏，由既有合回用例回归承担，见未覆盖范围 UC-02）。跨组关联：SC-01 同时覆盖 SPEC-03 的确认合回出口，SC-05 同时覆盖 SPEC-04 的看板锁文件呈现。另有两份既有用例按规格修订但保持绿灯、不登记：mergeback-depdebug-restore-bug-20261218-005 SC-01 / SC-02（夹具改经锁文件单独改动触发依赖安装，避开确认闸，恢复场景回归保持可达）。

复用项目已安装的 `litenvi-node`。CLI 收口通道经模拟 Agent 驱动生产 `atb.mjs`（内存卷 + 真 Git，npm 在命令边界记账）；看板确认卡经真实看板控件操作（真实服务进程处理确认动作）。全部断言只走公开入口与独立观测面（Git 账本、npm lint 记账、条目状态、确认记录）。

### 场景登记

- SCEN-01 改根 / 子目录 package.json 的手动上报，dev 零写入、条目保持开发中、确认详情列出清单差异（对应：SPEC-02 SC-02）
- SCEN-02 改测试脚本 / 登记键 / 依赖声明并改松守卫键的条目同样挂起（对应：SPEC-02 SC-03）
- SCEN-03 package.json 条目确认前 lint 零执行（对应：SPEC-03 SC-04）
- SCEN-04 看板确认后验证按工作区版清单执行并落已合入（对应：SPEC-01 SC-01）
- SCEN-05 看板填原因退回修改，全程未跑验证、dev 零写入、工作区保留（对应：SPEC-03 SC-05）
- SCEN-06 清单与锁文件同改，确认详情受保护改动只列清单、锁文件随普通改动带入（对应：SPEC-04 SC-06）
- SCEN-07 普通条目（不含 package.json）照旧自动合回（处置：UC-02）

### 执行命令

- CLI 收口通道（新登记）：`node --test scripts/tests/bin/agent/manifest-confirm-closeout-req-20261224-004.test.mjs`
- 看板确认卡（新登记）：`node --test scripts/tests/ui/tasks/manifest-confirm-review-req-20261224-004.test.mjs`
- 既有用例修订（转红 / 修订）：`node --test scripts/tests/bin/agent/closeout-guard-packagejson-bug-20261224-003.test.mjs`、`node --test scripts/tests/bin/agent/closeout-guard-packagejson-bug-20261223-003.test.mjs`、`node --test scripts/tests/ui/tasks/eslint-review-bug-20261224-001.test.mjs`、`node --test scripts/tests/bin/tasks/mergeback-depdebug-restore-bug-20261218-005.test.mjs`
- 静态检查：`npm run lint`（0 错误 0 警告）

### 既有用例影响

- `scripts/tests/bin/agent/closeout-guard-packagejson-bug-20261224-003.test.mjs` 三例（方法 `test_SC01_StagingKeepsWorkspaceTestScripts` / `test_SC02_StagingKeepsWorkspaceRegistryKey` / `test_SC03_GuardLintStaysDevWhileTestScriptsKept`）：原断言「改清单的条目自动合回 + 验证期合成版保留工作区字段」与本单「package.json 先人工确认、取消暂换」直接冲突——SPEC-02/03 生效后这些条目在验证前挂起，原预期不可达。修订为钉住挂起形态（dev 零写入、确认前 lint / 登记用例零执行、条目开发中、工作区保留），方法名保留以兼容源单登记引用；fixture 与工作区改动输入不变。修订后转红，登记为本单红灯用例（SPEC-02 SC-03 组）。
- `scripts/tests/bin/agent/closeout-guard-packagejson-bug-20261223-003.test.mjs` SC-01（`test_SC01_MergebackKeepsDependencyDecls`）：同上——「新增依赖条目自动合回 + 暂换保留依赖声明」被确认闸取代；确认后验证按工作区版清单执行、依赖声明必然在场。修订为挂起断言，登记为本单红灯用例（SPEC-02 SC-03 组）。
- `scripts/tests/ui/tasks/eslint-review-bug-20261224-001.test.mjs` 确认合回用例（`testReviewUsesWorkspaceEslintConfig`）：工作区同时改 ESLint 配置与 package.json（加依赖）——挂起点从「验证后拦截」提前到「验证前」；确认后验证读到的清单由「合成版（dev scripts.lint + 工作区依赖）」改为「工作区版整体」。修订断言：确认前 lint 零执行、确认后 scripts.lint 为工作区版；ESLint 配置读取与 dev 落地断言保留。登记为本单红灯用例（SPEC-01 SC-01 关联）。同文件退回修改用例只改 ESLint 配置、不动 package.json，不受影响（沿用验证后拦截既有顺序）。
- `scripts/tests/bin/tasks/mergeback-depdebug-restore-bug-20261218-005.test.mjs` SC-01 / SC-02（`testSyncMergebackRestoresDebugLinks` / `testSyncMergebackRestoreFailureNamed`）：原夹具在工作区 bump package.json 版本号触发合回后依赖安装——SPEC-02 生效后该改动在 CLI（loop mergeback）通道转人工确认、无确认入口，合回不可达，恢复场景回归会失效。修订夹具：基线增加 package-lock.json，工作区改为 bump 锁文件版本号（SPEC-04：锁文件单独改动不触发确认），依赖安装照旧经 `i_dependenciesChanged` 触发，恢复与失败留痕断言全部保留。修订后保持绿灯，不登记（护栏）。
- 同文件 SC-03（`testAsyncMergebackRestoresDebugLinks`）保持不改：看板确认通道本就以「确认并继续」重入合回，与确认闸天然兼容，仅注释与装配说明更新口径。
- 反查口径：按被改入口（合回流程 `f_mergeBack` / `f_mergeBackAsync` 与收口确认声明）检索全部 `scripts/tests/` 下在工作区改动 package.json 的用例——命中上述四份文件；`board-cred-doc-guard-bug-20261217-023`（只测 Bash 提交守卫、不走收口）、`mergeback-symlink-history-bug-20261212-012`（符号链接夹具，清单本身无改动）、`confirm-retry-block-bug-20261224-006` / `confirm-continue-async-bug-20261210-001` / `closeout-timeout-bug-20261213-004`（工作区只改 ESLint 配置或普通文件）核对不受影响。

### 用例影响与修订记录

- 2026-12-24 分析登记轮：十例按本单规格登记为预期红灯——SC-02 / SC-06 因现状无任何拦截自动合回；SC-04 因现状验证先于拦截执行；SC-01 因现状合成版把 scripts.lint 按 dev 版生效且验证先于确认；SC-03 组因现状自动合回无挂起；SC-05 因现状无确认卡且 lint 在确认前已执行。
- 2026-12-25 开发交回分析修订（run-20261225-1411，第 1 次交回）：SC-01 的差异摘要预期行数由「+2 −1」更正为「+3 −2」——原登记漏算了夹具在 dependencies 追加 demo-lib 新键时上一行 cron-parser 因补逗号被改写（+1 −1），scripts.test 改写（+1 −1）与新依赖行（+1）合计真实差异 +3 −2，真实 git numstat 与袋降 diffstat 两条路径复核同值（证据：runtime/dispatch/runs/run-20261225-1411/sc01-diffstat-evidence.md）；同步更正用例文件 SC-01 注释与断言、本文件 SC-02 说明。用例编号、方法与引用块全部不变，红灯登记总数保持 10 例；其余用例开发轮已实测全绿。

### 未覆盖范围

- UC-01 确认闭环的既有机制（指纹过期拦截、确认任务取消 / 超时 / 并发互斥、复验进度展示）沿用 REQ-20261220-004 与 BUG-20261210-001 的覆盖，本单不新增机制，不重复注入竞态与超时场景。（结论：不处理——本单范围是 package.json 的确认判定与验证顺序，确认通道机制零改动）
- UC-02 普通条目（不含 package.json）与仅改锁文件的条目「照旧自动合回、不触发确认」的回归由既有用例护栏承担：mergeback-depdebug-restore SC-01 / SC-02（修订后走锁文件路径）、protected-paths-closeout-req-20261220-004 清单命中场景、closeout-timeout 等普通收口用例；本单不新增行为、无可登记红灯，故该不变边界并入 SPEC-04 的护栏说明、不设专用红灯用例。（结论：护栏覆盖，不另设用例）
- UC-03 清单命中与 package.json 内置确认同时命中的复合拦截呈现（原因同时点名两类来源）：沿既有 eslintNote 同型扩展实现，本单红灯用例只覆盖内置确认主路径与清单命中既有路径，复合呈现由开发实现后随全量回归核对。（结论：实现要求见 README SPEC-02，不设专用用例）
- UC-04 非 git / 历史认领等无工作区快照的收口路径：本就无合回前验证与受保护拦截（与 ESLint 配置内置确认同口径），不在本单范围。（结论：范围外）

## 具体用例

### SPEC-01 取消 package.json 验证期暂换，验证全程用工作区版

验证全程不再暂换或合成 package.json；确认合回后，合回前验证（lint 与登记用例）读到的清单等于工作区版整体，dev 落地清单与工作区一致。

##### SC-01 确认合回后验证按工作区版清单执行并落已合入

无清单项目，基线提交规范清单与锁文件；工作区改松 `scripts.lint` 并新增依赖。上报后确认前 lint 零执行；看板展开 package.json 差异、确认合回后，lint 在工作区执行且读到的清单 scripts.lint 为工作区版、依赖保留工作区声明；条目落已合入、dev 清单为工作区版、历史留痕确认合回。

```code-ref-js
{"path":"scripts/tests/ui/tasks/manifest-confirm-review-req-20261224-004.test.mjs","method":"test_SC01_ConfirmThenVerifyUsesWorkspaceManifest"}
```

##### SC-07 与 ESLint 配置共存时确认后验证读整份工作区清单

既有用例修订（BUG-20261224-001 确认合回用例）：受保护清单命中的项目，工作区同时改 ESLint 配置与 package.json（加依赖）。确认前 lint 零执行；确认后 lint 读到工作区配置与整份工作区清单（scripts.lint 为工作区版，不再按 dev 版合成覆盖），dev 落工作区配置。

```code-ref-js
{"path":"scripts/tests/ui/tasks/eslint-review-bug-20261224-001.test.mjs","method":"testReviewUsesWorkspaceEslintConfig"}
```

### SPEC-02 package.json 内置转人工确认，不依赖受保护路径清单

改动集含 basename 恰为 package.json 的文件（任意层级）时，任一合回通道都不自动合回：生成与受保护拦截同型的待人工确认记录，来源标注 package.json 内置确认，受保护改动列出命中文件与差异摘要，其余改动整体确认。

##### SC-02 改 package.json 的条目上报转人工确认且详情列出清单差异

无清单项目，工作区改根清单（+3 −2：scripts.test 与 cron-parser 补逗号两行改写各 +1 −1、新依赖行 +1）、新增子目录清单 tools/cli/package.json 与普通文件后上报。dev 无新提交、条目保持开发中；确认详情原因与来源标注点名 package.json、受保护改动列根与子目录清单及 +3 −2 摘要、普通改动列 src/feature.js、不虚构清单路径；工作区保留。

```code-ref-js
{"path":"scripts/tests/bin/agent/manifest-confirm-closeout-req-20261224-004.test.mjs","method":"test_SC01_ManifestChangeSuspendsForConfirm"}
```

##### SC-03 改测试脚本 / 登记键 / 依赖声明并改松守卫键的条目同样挂起

既有用例修订组（BUG-20261224-003 三例 + BUG-20261223-003 一例）：改 scripts 非守卫键、改 "//" 登记键、改松 scripts.lint 并改测试脚本、新增依赖并改松守卫键四种工作区改动，上报后同样在验证前转人工确认——dev 零写入、确认前 lint 与登记用例零执行、条目保持开发中、待确认清单列出本条目、工作区现场保留。

```code-ref-js
{"path":"scripts/tests/bin/agent/closeout-guard-packagejson-bug-20261224-003.test.mjs","method":"test_SC01_StagingKeepsWorkspaceTestScripts"}
```

```code-ref-js
{"path":"scripts/tests/bin/agent/closeout-guard-packagejson-bug-20261224-003.test.mjs","method":"test_SC02_StagingKeepsWorkspaceRegistryKey"}
```

```code-ref-js
{"path":"scripts/tests/bin/agent/closeout-guard-packagejson-bug-20261224-003.test.mjs","method":"test_SC03_GuardLintStaysDevWhileTestScriptsKept"}
```

```code-ref-js
{"path":"scripts/tests/bin/agent/closeout-guard-packagejson-bug-20261223-003.test.mjs","method":"test_SC01_MergebackKeepsDependencyDecls"}
```

### SPEC-03 先确认、后验证

人工确认发生在合回前验证之前：命中即挂起，确认前不跑 lint 与登记用例、不写 dev、不产生验证报告；退回修改全程不跑验证；确认合回后按工作区版清单验证并走后续全部核验。「确认合回出口：确认后才验证并落已合入」由 SPEC-01 的 SC-01 同一用例覆盖（该例断言确认前 lint 零执行、确认后 lint 在工作区执行并落已合入），此处不重复登记。

##### SC-04 确认前 lint 零执行

无清单项目，工作区改松 scripts.lint 并新增依赖后上报。lint 记账为空（现状验证先跑 lint 再拦截，红灯来源）、dev 无新提交、条目保持开发中、待确认清单列出本条目、工作区改松声明原样保留待人工核对。

```code-ref-js
{"path":"scripts/tests/bin/agent/manifest-confirm-closeout-req-20261224-004.test.mjs","method":"test_SC02_NoVerificationBeforeConfirm"}
```

##### SC-05 看板退回修改出口：全程未跑验证、dev 零写入、工作区保留

无清单项目，基线提交清单与锁文件，工作区同改两者。确认卡来源提示点名 package.json、锁文件在普通改动清单且无查看差异入口；空原因提交退回被拦截且不发请求；填原因二次确认退回后条目保持开发中、历史记录原因、工作区清单原样、dev 提交数不变、lint 全程零执行。

```code-ref-js
{"path":"scripts/tests/ui/tasks/manifest-confirm-review-req-20261224-004.test.mjs","method":"test_SC02_ReturnForModificationSkipsVerification"}
```

### SPEC-04 锁文件随清单自动带入、不改 package.json 的条目行为不变（用户期望 EXPECT-04 / EXPECT-05）

锁文件自身不触发确认；与清单同改时确认详情受保护改动只列 package.json，锁文件列普通改动并随整体合回；仅改锁文件与不含 package.json 的普通条目照旧自动合回、确认次数不变（不变方向属既有行为护栏，回归见 UC-02）。看板确认卡的锁文件呈现（受保护改动表只有 package.json 可展开差异、锁文件在普通改动清单）由 SPEC-03 的 SC-05 同一用例关联验证，此处不重复登记。

##### SC-06 锁文件随清单确认整体带入不单独确认

基线一并提交锁文件；工作区同改 package.json（新增依赖）与 package-lock.json（版本号）后上报。dev 无新提交、条目保持开发中；确认详情受保护改动列 package.json 而不含锁文件、普通改动分段列锁文件（现状验证自动合回且无确认记录，红灯来源）。

```code-ref-js
{"path":"scripts/tests/bin/agent/manifest-confirm-closeout-req-20261224-004.test.mjs","method":"test_SC03_LockFileRidesWithManifestConfirm"}
```

仅改锁文件与普通条目照旧自动合回为不变行为护栏：mergeback-depdebug-restore-bug-20261218-005 SC-01 / SC-02 修订后经锁文件单独改动照旧自动合回并触发依赖安装（保持绿灯，不登记，见既有用例影响）；普通条目场景由 protected-paths-closeout、closeout-timeout 等既有收口用例回归。
