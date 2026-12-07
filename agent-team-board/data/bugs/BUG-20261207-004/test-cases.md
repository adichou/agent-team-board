# 测试用例 — BUG-20261207-004 发布页流程数据加载缓慢：合并影响分析对全部提交逐个起 git log，页面长时间停在加载中

## 用例统计

本条目共 **6 个可执行 Blackbox 用例**，全部是本轮分析新登记的红灯用例，同属 1 个测试文件。另有 1 条预期行为（EXPECT-06）本轮豁免专用用例，理由见下。占位用例 0，跳过用例 0。

| 预期行为 | 用例 | 数量 | 实际文件 |
| --- | --- | --- | --- |
| EXPECT-01 打开「文档与翻译」页签不等合并影响分析 | SC-01 | 1 | `scripts/tests/ui/build/build-docs-flow-busy-bug-20261207-004.test.mjs` |
| EXPECT-02 逐提交合并影响分析只在「挑选合并」步计算 | SC-02 | 1 | 同上 |
| EXPECT-03 「⑤ 提交中…」只在文档提交请求进行中出现 | SC-03 | 1 | 同上 |
| EXPECT-04 「① AI 总结」按钮有自己的进行中状态 | SC-04 | 1 | 同上 |
| EXPECT-05 重新拉流程数据的入口不触发逐提交分析 | SC-05、SC-06 | 2 | 同上 |
| EXPECT-06 确认列表接口轮询不再占住服务约 1 秒 | 豁免专用用例 | 0 | 无（理由见下） |

六例都从真实入口触发：SC-01、SC-05 点真实页面按钮（进入页签、「刷新」），SC-03、SC-04 点「① AI 总结」并用响应闸门观察启动请求在途的界面状态，SC-02、SC-06 直调生产 HTTP 接口（`GET /api/build/publish-plan`，页面轮询与多开页面走的就是它）。性能类规格不能自动化断言耗时（lite 世界没有真实慢速），因此统一断言它的**直接原因**——「逐提交合并影响分析」的特征调用：argv 带 `主分支..提交` 范围的 `git log`，每个提交各起一次（登记时实测 BLD-20261207-001 约 1462 次）。预期修复后装配期该调用为 0 次、且不再随提交数量增长；现状代码下 3 个提交的版本每次装配起 3 次、并发两请求共 6 次，六例红灯全部是断言失败（`ERR_ASSERTION` / `expect` 比对失败），不是等待超时或装配出错。

### EXPECT-06 豁免专用用例的理由（开发轮已归因，修复移交 BUG-20261207-005）

「/api/confirms 轮询不再伴随约 1 秒服务停顿」是耗时类规格：lite 世界的内存卷与进程内服务没有真实耗时，无法断言时间。开发轮已完成根因归因：该接口变慢的直接原因是确认清单装配（`scripts/lib/confirm-store.mjs` 的 `i_legacyConfirmViews`）每次轮询都调用 `i_legacyRecoveryStatus` → `f_validate`（legacy-recovery.mjs），对全部历史调度运行目录逐个重跑无缓存的 git 校验（现网约 1800 个运行目录，每次轮询全部重读一遍），与 BUG-20261202-002 同为「逐轮询重复全量校验」模式但代码位置不同。**本单不实现该修复**：它是确认清单模块的独立缺陷，已登记专项 BUG-20261207-005（缓存校验结果，按运行目录 + HEAD + 证据文件变化失效），避免同一缺陷两处实现互相冲突（BUG-20261207-003 的教训）；对应可观测化用例（按账本断言校验读取有界）随该专项登记与验证。本轮如实记为未覆盖，不计为已验证。

### 既有用例影响

先读了所有可能涉及发布流程装配与合并分析的既有用例再判断影响。本单规格不改变任何既有用例断言的行为，修订动作全部为「保留」，无需修改既有用例：

| 用例编号与名称 | 实际文件 / 方法 | 对应预期行为变化 | 受影响的输入、预期或副作用 | 修订动作及原因 | 本轮执行情况 |
| --- | --- | --- | --- | --- | --- |
| 合并页分析 Git 调用数不随未选祖先数量增加（BUG-20260930-006）等 3 例 | `scripts/tests/ui/build/build-merge-snapshot.test.mjs` / `test_合并页分析_Git_调用数不随未选祖先数量增加` 等 | 无变化（EXPECT-02 明确保留「挑选合并」步的分析） | 走「挑选合并」步（`POST /api/build/version/merge`）数据流，断言 `.bld-iso-sum` 展示与 diff-tree 调用有界；该步分析行为本单不触碰 | 保留 | 未重跑（不涉及本单新行为；全仓 lint 通过） |
| SC-BUILD-FLOW-16 共享祖先分类去重与读取不变（REQ-20261031-004） | `scripts/tests/ui/build/build-workflows.test.mjs` / `test_SC_BUILD_FLOW_16_共享祖先分类去重与读取不变` | 无变化（同上） | 同上，合并页展示口径 | 保留 | 未重跑（同上） |
| SC-BUILD-API 系列（REQ-20261031-004） | `scripts/tests/ui/build/build-service-contract.test.mjs` | 无变化 | 直调各 build 接口断言服务契约；未断言 publish-plan 的 `mergeAnalysis` 字段，装配拆分不触碰其断言 | 保留 | 未重跑（同上） |

小结：本轮新增 6、修订 0、删除 0；没有放宽或删减任何既有断言。

### 入口与装配

- **文件分区**：`ui/`（`scripts/tests/ui/build/`）。**清单入口**：`package.json` 的 `bin.atb` → `scripts/atb.mjs`；UI 配置 `uiTest: { startup: 'atb serve' }`（见 `eslint.config.mjs`），首页路径缺省 `/`。
- **启动与导航**：`i_openBoard`（`scripts/tests/lib/lite-board.mjs`）经 lite 子进程门面 spawn `atb serve`（端口动态预检），共享浏览器打开 `http://127.0.0.1:{动态端口}/?project=/mock/project`。看板服务、发布页前后端、内存 Git 都是真实生产代码；六例均经 `i_openBuild` / `i_openDocuments` 点「发布」进入发布页。
- **调用的 helper 链**：本文件 → `i_openBuild` / `i_openDocuments`（`scripts/tests/lib/lite-build-util.mjs`，其内为 `i_openBoard`）→ `i_boardData` / `i_item`（lite-board.mjs）；内存 Git 播种用 `liteChildProcess.spawnSync('git', …)`（lite-cmd-git 命令集真实执行）与 `litenvi-node/lite-fs` 内存卷。
- **首跳页面**：需求页（`#reqView`）→ 发布页 → 版本卡 → 「文档与翻译」步（SC-03/SC-04 经 `i_openDocuments` 直达该步）。
- **受控的环境边界**（只控制环境，不替换业务步骤）：
  - **Git 世界**：lite 内存 Git 建真实 main 基线 + dev 上 3 个条目提交（每例独立世界），版本记录经 `setup()` 回填真实 40 位提交号——分析读的是真实 git 历史，不是预置结果。
  - **响应闸门**（SC-03/SC-04）：`fixture.environment.http.injectFault({ phase: 'response', wait: 闸门 })` 挂起 `POST /api/build/docs-summary/start` 的回包（服务端已执行、响应未达页面），用于观察「启动请求在途」的按钮状态；闸门在 `finally` 中放行并移除，不做裸睡眠。
- **观测面**：
  - **git 调用账本**：`liteChildProcess.t_calls()` 窗口快照（操作前记 `before`，操作后切片过滤 `command === 'git'` 且 `args[0] === 'log'` 且 argv 带 `A..B` 范围的条目）——与既有 BUG-20260930-006 用例同口径；账本由 `i_openBoard` 逐例清零，不跨用例污染。
  - **界面**：Playwright `expect`（`[data-pf-summary]`、`[data-pf-commit]`、`#bldDocLangs`、`#toast`）读按钮可见文案与禁用态。
  - **请求账本**：`fixture.requests(method, path)` 数启动请求次数。
- **断言约定**：装配就绪与「请求已发出」用自动重试的 `expect` / `expect.poll`（装配问题表现为等待超时）；本单新行为的判定（git 调用计数、在途按钮文案）一律用 `node:assert` 直接断言读取值——闸门保持下在途态稳定，`render` 先于 `fetch` 发出，请求入账时 DOM 已是忙碌态文案，直接读值即可，红灯保证是断言失败（`ERR_ASSERTION`）而非超时；既有行为的正向控制（页签就绪、按钮禁用、总结中进度态）用 `expect` 自动重试。

**litenvi 依赖**：`package.json` 已声明 `litenvi-node`（workspace 内 `file:../litenvi-node`），本轮没有新增依赖，`package.json` 与锁文件未改动。能力缺口：EXPECT-06 需要「文件读取次数账本」类观测能力，现有 litenvi-node 版本不提供（见上方豁免理由）；其余无缺口。

### 运行命令与实际结果（2026-12-07，开发轮，全部通过）

- 静态检查：全仓 `npm run lint` → 通过；改动文件 `node --check` → 通过。
- 本单六例：`node --test scripts/tests/ui/build/build-docs-flow-busy-bug-20261207-004.test.mjs` → **6 通过，0 失败**。装配期范围 git log 归零且并发两次合计仍为 0；「提交中…」只在提交请求在途出现；① 在启动在途显示「① 启动中…」并禁用，释放后回到「总结中」既有口径。
- 回归：`node --test scripts/tests/ui/build/*.test.mjs` → **300 通过，0 失败**（含合并快照、工作流、本地依赖、服务契约等全部既有发布页用例，其中依赖「挑选合并」步分析展示的用例验证了懒加载后展示口径不变）。

### 运行命令与实际结果（2026-12-07，分析轮）

- 静态检查：`npx eslint <本文件> --max-warnings 0` → 0 错误 0 警告；全仓 `npm run lint` → 通过。
- 本单六例：`node --test scripts/tests/ui/build/build-docs-flow-busy-bug-20261207-004.test.mjs` → 0 通过，6 失败，约 12 秒。全部为断言失败（红灯），逐例实测：
  - SC-01：进入文档页签装配实测范围 git log 3 次（期望 0）；
  - SC-02：装配接口实测范围 git log 3 次（期望 0），文档四态清单断言通过（拆分分析不应缺功能的前置已就绪）；
  - SC-03：启动请求在途时 ⑤ 实际文案「⑤ 提交中…」（期望不含「提交中」）；
  - SC-04：启动请求在途时 ① 实际文案「① AI 总结」（期望离开静止态；按钮已禁用——禁用为既有行为，文案不变即缺陷）；
  - SC-05：点「刷新」装配实测范围 git log 3 次（期望 0）；
  - SC-06：并发两次装配实测范围 git log 共 6 次（期望 0），两请求均 200。
- 修复后的预期：六例全部通过（装配期范围 git log 归零、「提交中…」只在提交请求在途出现、① 有自己的启动中状态）。

### 未覆盖范围

1. **真实耗时数值**（55～86 秒、1 秒停顿等）：耗时类规格不设自动化断言（lite 世界无真实慢速），以「直接原因调用计数」代替；修复后的实际耗时仍以人工在真实数据量（219 条目 / 1462 提交）下核对为准。
2. **EXPECT-06 /api/confirms 轮询**：见上方豁免理由，根因归因后补用例。
3. **④ AI 翻译路径的 ⑤ 误显**：与 ① 共用同一忙碌标记（`startTranslation` 同置 `pf.busy`），SC-03 已覆盖该标记的投射缺陷；翻译启动还需校对建议处理完毕等前置门禁，装配成本高且行为同源，不再单列一例。
4. **多开浏览器页面端到端**：SC-06 以两次并发装配请求代表多开页面的请求形态（页面端唯一动作就是发该请求）；真实双页签打开的浏览器级并发未单独装配。
5. **关闭审查 / 编辑弹窗后的静默同步**（`syncDocsPlanSilently`）：与 SC-05 同走 `GET /api/build/publish-plan`（代码同入口），预期由同一修复覆盖，未逐入口单列用例。

## 具体用例

### EXPECT-01 打开「文档与翻译」页签不等合并影响分析

#### 正常流程

##### SC-01 进入文档页签：装配期间零次逐提交合并影响分析，页签正常就绪

- **对应预期行为**：EXPECT-01（判定 1、2）。
- **前置数据**：已合并版本关联 3 个 done 条目，各带 1 个 dev 提交（未并入 main）；内存 Git 有 main 基线。操作前版本文件里已回填真实提交号。
- **真实入口操作**：发布页点版本卡 → 点「文档与翻译」步（`data-step="docs"`）→ 等语言集控件可用（页签就绪信号）。
- **明确预期**：
  1. 自点版本卡起至页签就绪，服务端范围 `git log`（`主分支..提交`）调用为 0 次——装配不为出数据而做逐提交分析。
  2. 页签就绪后 ① / ⑤ 按钮可见（装配数据完整）。
- **独立观测**：`liteChildProcess.t_calls()` 窗口切片中 git 调用的真实 argv；页面 `[data-pf-summary]`、`[data-pf-commit]` 可见性。
- **实际文件 / 方法**：`scripts/tests/ui/build/build-docs-flow-busy-bug-20261207-004.test.mjs` / `test_SC01_进入文档页签装配不逐提交分析`。
- **本轮实测红灯**：范围 git log 3 次 ≠ 0（`ERR_ASSERTION`）。

```code-ref-js
{"path":"scripts/tests/ui/build/build-docs-flow-busy-bug-20261207-004.test.mjs","method":"test_SC01_进入文档页签装配不逐提交分析"}
```

### EXPECT-02 逐提交合并影响分析只在「挑选合并」步计算

#### 正常流程

##### SC-02 装配接口直调：响应完整但零次逐提交分析

- **对应预期行为**：EXPECT-02（判定 1、3；判定 2「挑选合并步保留分析」为既有行为，由 build-merge-snapshot / build-workflows 既有用例守护，不在本单登记）。
- **前置数据**：同 SC-01（3 提交版本）。
- **真实入口操作**：直调 `GET /api/build/publish-plan?project=<项目>&id=<版本>`（页面轮询、多开页面走的同一接口）。
- **明确预期**：
  1. 响应 200，`docsFlow.files` 仍含文档四态清单（≥5 个文件）——装配数据不因拆分分析缺失。
  2. 请求处理窗口内范围 `git log` 为 0 次。
- **独立观测**：HTTP 状态码与响应 JSON 字段；`t_calls()` 窗口切片。
- **实际文件 / 方法**：同上文件 / `test_SC02_流程数据装配接口零逐提交分析`。
- **本轮实测红灯**：范围 git log 3 次 ≠ 0（响应字段断言已通过，红灯纯因分析未拆出）。

```code-ref-js
{"path":"scripts/tests/ui/build/build-docs-flow-busy-bug-20261207-004.test.mjs","method":"test_SC02_流程数据装配接口零逐提交分析"}
```

### EXPECT-03 「⑤ 提交中…」只在文档提交请求进行中出现

#### 异常流程（他步在途时 ⑤ 必须保持原状态）

##### SC-03 总结启动请求在途：⑤ 不显示「提交中」，释放后正常进入总结中且不残留

- **对应预期行为**：EXPECT-03（判定 1、3）。
- **前置数据**：已合并版本 + 五份默认语言文档（`i_openDocuments` 口径，LICENSE 已写，无协议弹框）。
- **真实入口操作**：响应闸门挂起 `POST /api/build/docs-summary/start` 回包 → 页面点「① AI 总结」→ 等请求账本计数为 1（在途）→ 断言 → 放行闸门。
- **明确预期**：
  1. 启动请求在途期间，⑤ 按钮文案不含「提交中」（保持「⑤ 提交」或「⑤ 已提交 ✓」）。
  2. 放行后启动完成，① 进入既有「总结中」进度口径（正向控制），⑤ 仍不含「提交中」。
- **独立观测**：`[data-pf-commit]` / `[data-pf-summary]` 实际可见文案；`fixture.requests` 启动请求计数。
- **实际文件 / 方法**：同上文件 / `test_SC03_总结启动期间五步提交按钮不误显提交中`。
- **本轮实测红灯**：在途期间 ⑤ 实际文案「⑤ 提交中…」（`node:assert` 断言失败，`ERR_ASSERTION`）。

```code-ref-js
{"path":"scripts/tests/ui/build/build-docs-flow-busy-bug-20261207-004.test.mjs","method":"test_SC03_总结启动期间五步提交按钮不误显提交中"}
```

### EXPECT-04 「① AI 总结」按钮有自己的进行中状态

#### 正常流程

##### SC-04 点 ① 后按钮立即离开静止文案并禁用，释放后回到既有总结中口径

- **对应预期行为**：EXPECT-04（判定 1、2；判定 3「请求不被排队」由 EXPECT-01/02 的拆分覆盖，不在此重复断言）。
- **前置数据**：同 SC-03。
- **真实入口操作**：响应闸门挂起启动回包 → 点「① AI 总结」→ 等请求在途 → 断言 → 放行闸门。
- **明确预期**：
  1. 在途期间按钮禁用（既有单飞基线，正向控制）。
  2. 在途期间按钮文案不再是静止态「① AI 总结」（显示启动类进行中状态）。
  3. 放行后按钮文案含「总结中」（既有进度口径，正向控制）。
- **独立观测**：`[data-pf-summary]` 的实际可见文案与 disabled 态。
- **实际文件 / 方法**：同上文件 / `test_SC04_总结按钮启动期间显示自己的进行中状态`。
- **本轮实测红灯**：在途期间 ① 实际文案仍为「① AI 总结」（`node:assert` 断言失败，`ERR_ASSERTION`；同帧按钮已禁用——禁用为既有行为，文案没跟上即缺陷）。

```code-ref-js
{"path":"scripts/tests/ui/build/build-docs-flow-busy-bug-20261207-004.test.mjs","method":"test_SC04_总结按钮启动期间显示自己的进行中状态"}
```

### EXPECT-05 重新拉流程数据的入口不触发逐提交分析

#### 正常流程

##### SC-05 点「刷新」重新装配：零次逐提交分析

- **对应预期行为**：EXPECT-05（判定 1 的「刷新」入口）。
- **前置数据**：同 SC-01；文档页签已就绪（首次装配已完成，窗口不含首次装配的调用）。
- **真实入口操作**：点「刷新」（`data-pf-refresh`）→ 等 `#toast` 出现「已刷新」。
- **明确预期**：刷新窗口内范围 `git log` 为 0 次。
- **独立观测**：`#toast` 实际文案（刷新完成反馈）；`t_calls()` 窗口切片。
- **实际文件 / 方法**：同上文件 / `test_SC05_刷新按钮重新装配不逐提交分析`。
- **本轮实测红灯**：范围 git log 3 次 ≠ 0（`ERR_ASSERTION`）。

```code-ref-js
{"path":"scripts/tests/ui/build/build-docs-flow-busy-bug-20261207-004.test.mjs","method":"test_SC05_刷新按钮重新装配不逐提交分析"}
```

#### 异常流程（并发）

##### SC-06 并发两次装配请求：均成功且合计零次逐提交分析

- **对应预期行为**：EXPECT-05（判定 2：多开页面不各自排长分析）。
- **前置数据**：同 SC-01。
- **真实入口操作**：并发发出两次 `GET /api/build/publish-plan`（`Promise.all`），等两请求都返回。
- **明确预期**：
  1. 两请求均 200。
  2. 并发窗口内范围 `git log` 合计为 0 次（现状两请求各 3 次 → 共 6 次）。
- **独立观测**：两响应状态码；`t_calls()` 窗口切片合计。
- **实际文件 / 方法**：同上文件 / `test_SC06_并发装配请求不各排逐提交分析`。
- **本轮实测红灯**：范围 git log 6 次 ≠ 0（`ERR_ASSERTION`）。

```code-ref-js
{"path":"scripts/tests/ui/build/build-docs-flow-busy-bug-20261207-004.test.mjs","method":"test_SC06_并发装配请求不各排逐提交分析"}
```
