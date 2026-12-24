# BUG-20261224-001 用例

## 用例统计

共 4 例。EXPECT-01、EXPECT-02、EXPECT-03、EXPECT-05 各 1 例；EXPECT-04 由 SC-03 联合验证，不重复计数。

复用项目已安装的 `litenvi-node@1.3.0`。通过模拟 Agent 驱动生产 CLI，通过真实看板控件操作确认。文件、Git 和 npm 命令是受控环境边界。

### 既有用例影响

- REQ-20261220-004 SC-05「收口静态检查按 dev 版守卫配置执行」，位于 `scripts/tests/bin/agent/protected-paths-closeout-req-20261220-004.test.mjs`，方法 `test_SC05_CloseoutLintUsesDevGuard`。保留改松 ESLint 配置、添加含 TODO 的文件和同步 report 输入。原来通过 dev 版规则报错拦截，现在应在合回核验前挂起，指出 ESLint 配置变更，由人工决定。保留方法名以兼容源单现有引用。目标分支和工作区保留断言继续有效，增加挂起类型与文件明细断言。
- 同文件 SC-01 至 SC-04、SC-06、SC-07 继续测试项目清单路径或清单损坏，其输入未改 ESLint 配置。BUG-20261223-003 SC-01（`test_SC01_MergebackKeepsDependencyDecls`）只改 package.json 和源文件，仍应自动合回。
- `scripts/tests/ui/tasks/confirm-continue-async-bug-20261210-001.test.mjs` 的确认用例覆盖普通合回失败重试，工作区改动为源文件，继续适用。页面报告摘要测试使用已存在提交作为展示输入，不触发 ESLint 配置变更收口。

### 场景登记

- SCEN-01 变更根 ESLint 配置的同步上报，整体进入人工确认（对应：EXPECT-01 SC-01）
- SCEN-02 批量上报新增子目录 ESLint 配置，无路径清单，仍须人工确认（对应：EXPECT-05 SC-02）
- SCEN-03 看板查看差异，确认后核验读取工作区 ESLint 配置和合成的 package.json（对应：EXPECT-02 SC-03）
- SCEN-04 看板填写原因退回修改，工作区保留（对应：EXPECT-03 SC-04）

### 执行命令

- 同步与批量用例：`node --test scripts/tests/bin/agent/protected-paths-closeout-req-20261220-004.test.mjs`。
- 看板用例：`node --test scripts/tests/ui/tasks/eslint-review-bug-20261224-001.test.mjs`。
- 静态检查：`npm run lint` 用于核对基线，新增和修改的测试文件以项目 ESLint 配置单独复核。

### 用例影响与修订记录

- 2026-12-24 分析登记轮：四例按当时实现登记为预期红灯——SC-01 因改动仍按旧守卫核验产生普通重试记录而非专用审阅原因；SC-02 因新增子目录配置仍被自动合回；SC-03 因确认后核验读到的仍是 dev 版配置；SC-04 因退回入口之前看到的是普通核验失败原因。
- 2026-12-24 交回分析轮（开发轮夹具缺陷）：SC-03 夹具的 npm 替身只应答 `npm run lint`；EXPECT-04 场景的依赖变更使合回后复验执行 `npm install`，替身未应答即回落虚拟 npm，装不上夹具假想包 demo-new-lib，合回以「已合回，依赖安装失败」收场，确认历史留痕断言不可达。修订 `f_trackLint`：替身对 `npm install` 即时应答成功（与 BUG-20261223-003 夹具同一口径——合回后轮次的依赖安装即时放行），核验观测、断言与两个预期行为的验证意图均不变。

### 本轮结果（2026-12-24 夹具修订复核）

- CLI 关联用例 `node --test scripts/tests/bin/agent/protected-paths-closeout-req-20261220-004.test.mjs` 8/8 通过（含 SC-01 转人工确认、SC-02 批量转确认与批量通道回归）。
- 看板用例 `node --test scripts/tests/ui/tasks/eslint-review-bug-20261224-001.test.mjs` 2/2 通过：SC-03 确认合回后核验读到工作区版 ESLint 配置、合成清单按 dev 脚本加工作区依赖，dev 落工作区配置、条目落已合入、确认历史留痕可查；SC-04 空原因拦截、带原因退回留痕且工作区保留。
- BUG-20261223-003 回归 `node --test scripts/tests/bin/agent/closeout-guard-packagejson-bug-20261223-003.test.mjs` 1/1 通过。
- 稳定性：看板用例连续三轮单跑 2/2；与 confirm-continue-async、confirm-diff 同族并行 5/5 通过。
- dev 主仓全量 lint 存在 22 条既有错误（与本单无关，多点核实过）。本单两份测试文件以项目配置单独 lint，0 错误、0 警告。
- 单文件演示经浏览器打开并运行差异展开、核验失败、退回和空态。

### 未覆盖范围

- UC-01 保留现有确认任务的取消、超时和并发互斥机制。工程上受保护 ESLint 条目复用该机制，本轮专用用例覆盖确认成功路径和退回原因校验，未另外注入超时与竞态。（结论：不处理——本单沿用原确认通道的任务控制，定案范围是 ESLint 配置判定和合回时生效配置，现有异步核验场景继续由 BUG-20261210-001 覆盖）

## 具体用例

### EXPECT-01 改 ESLint 配置的条目转人工确认，不自动合回

##### SC-01 同步上报等待人工核对根配置

项目无保护清单。认领后修改根配置并添加含 TODO 的普通文件，从 CLI 执行 report。比较操作前后 dev 提交数，确认记录应写出 ESLint 配置变更及同批普通文件，工作区仍保留。

```code-ref-js
{"path":"scripts/tests/bin/agent/protected-paths-closeout-req-20261220-004.test.mjs","method":"test_SC05_CloseoutLintUsesDevGuard"}
```

### EXPECT-02 人工确认后用工作区版配置验证并合回

##### SC-03 看过差异后确认，核验保留本单配置

在有保护清单的基线上改 ESLint 配置、新增依赖并编辑 lint 脚本。上报后在看板查看差异、确认合回。观察执行 lint 期间的配置与清单，验证改动落 dev 以及确认历史。EXPECT-04 同时检查依赖段取工作区版本、lint 脚本取 dev 版本。

```code-ref-js
{"path":"scripts/tests/ui/tasks/eslint-review-bug-20261224-001.test.mjs","method":"testReviewUsesWorkspaceEslintConfig"}
```

### EXPECT-03 退回修改

##### SC-04 空原因拦截，填原因退回并保留现场

项目无保护清单。改 ESLint 配置并上报。看板确认详情说明触发原因，空理由时检查零退回请求。带原因二次确认后，验证历史、条目状态、工作区配置及 dev 提交。

```code-ref-js
{"path":"scripts/tests/ui/tasks/eslint-review-bug-20261224-001.test.mjs","method":"testEslintReviewCanReturnWithReason"}
```

### EXPECT-04 package.json 口径不变

同 EXPECT-02 的 SC-03，读核验时生效清单，同时比对 dev 的 lint 脚本和工作区依赖。两项观测由同一个已登记场景完成。

### EXPECT-05 边界：本单新增配置文件

##### SC-02 批量合回前核对子目录新增配置

dev 无保护清单、无 ESLint 配置。通过真实批量领取、上报和回执，处理一个新增子目录配置及普通文件的条目。验证未合回、dev 原提交数不变、确认详情记录新增 ESLint 配置及同批文件。

```code-ref-js
{"path":"scripts/tests/bin/agent/protected-paths-closeout-req-20261220-004.test.mjs","method":"testNestedEslintAdditionWaitsForReview"}
```

