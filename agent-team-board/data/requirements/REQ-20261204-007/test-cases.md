# 测试用例 — REQ-20261204-007 AI 测试支持 10 个需求并发

> TDD 流程：先在这里登记可执行用例（code-ref-js 引用）并跑红，再实现代码跑绿。
> 分析阶段（2026-12-04，refine）：本单把 AI 测试 loop 从「同一时间只跑一个运行」放宽为「最多 10 个并行」。下方 6 条用例为本轮新登记的本单行为用例，已按规格预期真实执行跑红（当前实现是单飞，未达上限即返回 busy），作为开发输入；同时按规格修订了既有用例（其中 3 条为被取代口径，见影响说明）。
> 复分析（2026-12-06，开发 run-20261206-797 交回）：补修订面板用例 8.8 并更正其基线记录，累计修订 6 条既有用例（见影响说明与复分析修订说明）。
> 再次复分析（2026-12-06，开发第 2 轮交回）：SC-06 用例自身矛盾（对比快照时机错位），修订其快照时机与断言逻辑，方法名与引用原文不变，见下方「复分析修订说明（开发第 2 轮交回）」。
> 三次复分析（2026-12-07，人工退回交回）：人工在「待人工确认完成」时把本单退回重新分析，未留原因；本单唯一待决事项是 AI 测试补测（run-20261206-131507-c09b）留下的竞态观察（并发领取时后到者以「锁被占用」非 0 退出，SPEC-01 未定义）。本轮在 README 补 SPEC-07「并发领取互斥（派发锁）」把该既有行为文档化为验收口径（不改变行为、不新增登记用例，详见下方 SPEC-07 节），并补 3 条守护用例实测佐证。既有 20 条登记（SC-01～SC-20）的引用块原文逐字未动。
> 四次复分析（2026-12-07，开发 run-20261207-843 交回）：SC-19 夹具的运行时间戳与后合入的已确认需求 REQ-20261204-008 的在途拦队列口径冲突，属夹具问题而非实现问题；本轮把夹具对齐为真实账本形态（运行 reportedAt = 条目上报时间），同文件共用夹具的 SC-17/SC-18 数据同批对齐，三条用例断言与预期一字未动，登记引用块原文逐字未动，详见下方「四次复分析修订说明」。

## 用例统计

总数 6 条，全部为本轮新登记的可执行测试，当前全部红灯（ERR_ASSERTION，断言的是实现后的并行行为；当前单飞实现不满足）。按规格维度分组：

> AI 测试补测（2026-12-06）：另补 14 条路径分支用例（SC-07～SC-20，见文末「AI 测试（QA）补的路径分支用例」），累计 20 条；补测 14 条实测全绿。下表仍只列分析阶段登记的 6 条。
>
> 复分析守护用例（2026-12-07）：SPEC-07 另有 3 条守护用例（GC-01～GC-03），写在本单专属文件 `scripts/tests/bin/test/test-next-lock-req-20261204-007.test.mjs`，实测全绿。守护用例验证的是已实现行为（派发锁互斥在并行化之前即存在、本单未改其口径），按「分析只登记本单新行为红灯、护栏用例不登记」的口径**不登记 code-ref-js 引用**，不计入上表登记数；它们同时是 SPEC-07 的实测依据（见下方 SPEC-07 节）。

| 规格 | 用例编号 | 数量 | 文件 / 方法 |
| --- | --- | --- | --- |
| SPEC-01 并行派发 | SC-01 | 1 | `scripts/tests/bin/test/test-concurrency-req-20261204-007.test.mjs` / `test_spec01_sc01_在途未满时自动领取继续派发` |
| SPEC-02 并发上限 10 | SC-02 | 1 | 同上 / `test_spec02_sc02_领满上限后第11次领取返回busy并写明上限` |
| SPEC-03 指定条目领取放行 | SC-03 | 1 | 同上 / `test_spec03_sc03_在途未满员时指定条目领取放行` |
| SPEC-04 调度核对适配 | SC-04 | 1 | 同上 / `test_spec04_sc04_核对未满员可继续派发并列出全部在途` |
| SPEC-05 面板并行展示 | SC-05 | 1 | `scripts/tests/ui/tasks/test-parallel-runs-req-20261204-007.test.mjs` / `test_spec05_sc05_面板概况列出全部在途运行` |
| SPEC-06 回执、终止与提示词语义保持 | SC-06 | 1 | `scripts/tests/bin/test/test-concurrency-req-20261204-007.test.mjs` / `test_spec06_sc06_多运行独立回执且终止只停派发` |

执行命令：`node --test scripts/tests/bin/test/test-concurrency-req-20261204-007.test.mjs`、`node --test scripts/tests/ui/tasks/test-parallel-runs-req-20261204-007.test.mjs`（在工作区根执行）。当前红灯为预期结果：断言的是本单实现后的行为，实现完成前作为开发输入；本轮红灯均为 `node:assert` 断言失败（ERR_ASSERTION），不含装配或环境错误。

### 用例影响说明（既有用例修订）

本单取代「同一时间只跑一个 AI 测试运行」的既有口径，以下既有用例的预期受影响。修订原则：按本单规格改写预期与方法内部断言，**方法名保持不变**（原条目 test-cases.md 登记的 code-ref-js 引用仍可解析）；修订后这些用例在当前实现下转为红灯，随本单实现转绿。

| 用例编号与名称 | 实际文件/方法 | 对应规格变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| REQ-20260908-024 用例 1.3「同时只跑一个运行」 | `scripts/tests/bin/test/test-next-req-20260908-024.test.mjs` / `test_1_3_同时只跑一个运行` | SPEC-01/02 把单飞改为上限 10：1 个在途不再是 busy，领满 10 个才 busy | 输入从「1 个在途再领」改为「领满 10 个后第 11 次领取」；预期改为满员 busy 且提示含上限，运行记录恰 10 条 | 修改（SPEC-01/02 取代原「只跑一个」口径；用例继续守护「上限」行为） | `node --test scripts/tests/bin/test/test-next-req-20260908-024.test.mjs` |
| REQ-20260908-024 用例 1.9「调度核对给出下一步动作」 | 同上文件 / `test_1_9_调度核对给出下一步动作` | SPEC-04：未满员且队列可领时 nextAction 应为 dispatch（原为有在途即 continue）；current 从单对象改为在途运行清单 | 预期 2 的输入不变（领 1 条后核对）；预期改为 dispatch、current 为含该运行的数组、remaining 1 | 修改（SPEC-04 取代「有在途即 continue」与 current 单对象口径） | 同上 |
| REQ-20261204-004 SPEC-05 SC-06「在途运行中指定领取明确报错」 | `scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs` / `test_spec05_sc06_在途运行中指定领取明确报错` | SPEC-03 取代「在途即拒」：未满员时指定领取放行，满员才拒 | 输入不变（A 在途时指定领取 B）；预期从非 0 报错改为领取成功且回执指向 B | 修改（SPEC-03 放行未满员指定领取；方法名保留以维持 REQ-20261204-004 登记引用可解析） | `node --test scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs` |
| REQ-20260908-024 用例 8.2「AI 测试 loop 分区布局沿用 AI 开发分区」 | `scripts/tests/ui/tasks/test-loop-panel-req-20260908-024.test.mjs` / `test_8_2_AI_测试_loop_分区布局沿用_AI_开发分区` | SPEC-05 把概况「当前条目」信息格改为「当前运行」列表 | 断言概况信息格含「当前条目」字面；改为兼容两种形态（当前条目 / 当前运行） | 修改（放宽字面断言为跨形态正则；布局沿用的事实不变，用例保持通过） | `node --test scripts/tests/ui/tasks/test-loop-panel-req-20260908-024.test.mjs` |
| REQ-20260908-024 用例 8.6「运行中展示当前条目已用时长计数与逐条绿红的记录」 | 同上文件 / `test_8_6_运行中展示当前条目已用时长计数与逐条绿红的记录` | SPEC-05：概况在途信息改为列表形态 | 预期 1 的 locator 从 `.meta-grid` 收窄改为概况容器；断言内容（在途条目可见、已用时长、计数）不变 | 修改（locator 放宽为概况容器，兼容列表形态；用例保持通过） | 同上 |
| REQ-20260908-024 用例 8.8「AI 测试分区文案中英文同步」 | 同上文件 / `test_8_8_AI_测试分区文案中英文同步` | SPEC-05 把概况「当前条目」信息格合并为「当前运行」区块 | 运行态原断言概况 `.meta-grid` 含 /Current item/ 与 /Elapsed/；合并后信息格只剩「最后活动」，两条断言必转红 | 修改（复分析补修订：断言放宽为概况容器、标签断言放宽为 /Current item\|Current runs/，与 8.2/8.6 同口径；修订后暴露既有漏翻转为红灯，随本单实现转绿，见下方复分析说明） | 同上 |

未修订的同族用例核查范围：`test-next-req-20260908-024.test.mjs` 其余 11 条（领取、队列、工作位置）、`test-next-specified-req-20261204-004.test.mjs` 其余 7 条（SC-01～SC-05、SC-07、SC-08——不在队列 / 挂起 / 锁被持有 / 本轮已终止 / 定时测试运行中的指定报错口径 SPEC-03 明确保留）、面板用例 8.1 / 8.3～8.5 / 8.7（开始互斥属轮级语义、终止与加载失败与本单无关）——逐条读过断言，均不受并行化影响，保持原样。

三次复分析（2026-12-07）的既有用例影响核查：本单登记的 SC-01～SC-20（含受影响修订过的 6 条既有用例）逐条复读，均只断言串行调用形态下的领取、上限、核对、回执与面板行为，没有一条断言两个领取并发撞锁的形态，也不受派发锁互斥口径（SPEC-07 只文档化既有行为）影响——无需修订，引用块原文逐字未动；新增守护用例见 SPEC-07 节（不登记）。

> 更正（2026-12-06 复分析）：上文首次分析曾记录「面板用例 8.1 / 8.3～8.8 均不受影响、8.8 基线即为红灯（与本单无关、未触碰）」。经实测核对，该记录不实：本工作区基线中 8.8 当前为**绿**（2026-12-06 实测 pass），且其运行态断言（概况信息格含 /Current item/、/Elapsed/）会被 SPEC-05 的信息格合并打红——首次分析修订了 8.2/8.6 却漏了 8.8。开发（run-20261206-797）交回分析后，本轮已按 8.2/8.6 同口径补修订 8.8 并转入上方影响说明表。

### 复分析修订说明（2026-12-06，开发 run-20261206-797 交回）

- **8.8 怎么改的**：方法名保持不变（REQ-20260908-024 登记的 code-ref-js 引用仍可解析）；运行态断言从 `.meta-grid` 局部改为概况容器整体，标签断言放宽为 /Current item|Current runs/（兼容合并前后的两种形态），「已用时长」与「不应残留中文」断言保留，同步更新用例场景注释。
- **修订后 8.8 在当前实现下转为红灯（ERR_ASSERTION，有效断言红灯）**：红灯点是放宽到概况容器后暴露的既有真实漏翻——`scripts/lib/test-store.mjs`（945 行附近）服务端构造的运行态提示串「在途运行未收尾（runId itemId owner xxx）：等待子代理交回执（atb test done / fail / release）后再核对」未经 i18n，英文界面残留中文；该串含动态插值，按 8.8「动态插值同步、无漏翻」的预期本应被覆盖，原断言只查 `.meta-grid` 等局部所以一直没暴露。
- **转绿路径（交开发）**：本单 SPEC-05/06 实现面板运行态概况与 i18n 时，把该提示串按「动态插值同步」口径补齐英文词条（如 EN_DYNAMIC 模板），8.8 随实现转绿；不得通过收窄断言或排除该文案换取通过。
- **未改动 REQ-20260908-024 的实现与条目文档**：其 test-cases.md 中 8.2/8.6/8.8 的描述均为行为级（不绑定「当前条目」信息格字面形态），SPEC-05 合并形态下描述依然成立，无需修订；该条目业务实现已处于待测试状态，本轮未触碰。

### 复分析修订说明（2026-12-06，开发第 2 轮交回：SC-06 快照时机错位）

- **交回原因（用例自身矛盾，非实现问题）**：SC-06 首版把 A 记录的对比快照取在 A 交 fail 回执**之前**，末条断言却拿它与 A 回执**之后**的记录对比；而同一用例前一条断言已要求 A 记录 phase=failed——A 自身回执必然改写 A 的记录文件（实测 reserved→failed，1626→1671 字节）。快照时机与对比对象错位，「B 的回执不改写 A 的记录」这条规格语义被写成了「连 A 自己的回执也不许改写 A 的记录」，任何实现都无法同时满足。
- **开发实证**：开发运行 run-20261206-799（sc06-verify.mjs / sc06-verify-output.txt）——B 交回执前后 A 的记录逐字节相同（互不改写语义实现正确）；登记用例的对比（A 回执前 vs B 回执后）必然不等，与诊断一致。
- **修订内容**：测试方法名与 code-ref-js 引用原文不变（沿用「已有登记原样保留」路径，不新增红灯登记）；A 记录的对比快照移到 A 自身 fail 回执之后——此后 A 记录若再变化只能来自 B 的回执，对比才真实表达「B 的回执不改写 A 的记录」；同时在 A 回执前补取 B 记录快照、A 回执后对比，覆盖反向的「A 的回执不改写 B 的记录」。两条方向性断言与 README SPEC-06「互不阻塞」及用例说明「终止与回执过程不改动另一条在途的记录内容」逐句对齐。
- **修订后运行结果（实现已落地，绿为预期终态）**：`node --test scripts/tests/bin/test/test-concurrency-req-20261204-007.test.mjs` 单跑 SC-06 与整文件（SC-01～SC-04、SC-06）全绿；连同本单面板用例与受影响既有文件共 35 条全绿（`node --test scripts/tests/bin/test/test-concurrency-req-20261204-007.test.mjs scripts/tests/ui/tasks/test-parallel-runs-req-20261204-007.test.mjs scripts/tests/bin/test/test-next-req-20260908-024.test.mjs scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs scripts/tests/ui/tasks/test-loop-panel-req-20260908-024.test.mjs`）；改动文件 eslint 0 错 0 警。

### 四次复分析修订说明（2026-12-07，开发 run-20261207-843 交回：SC-19 夹具时间戳错位）

- **问题（夹具与后合入口径冲突，非实现问题）**：SC-19 的面板夹具把 10 条在途运行记录的 `reportedAt` 写成领取时刻（01:20:NN），与条目上报时间 `agentCompletedAt`（01:NN:00）错位。QA 补测跑绿时实现按「reserved 一律在途」拦队列，时间戳不影响结果；2026-12-06 后合入的已确认需求 REQ-20261204-008（commit c2a460a3）把在途拦队列口径改为「运行测的仍是当前这次上报才拦」（`agentCompletedAt === latest.reportedAt`），错位夹具在新口径下恰好构成 008 定义的「人工重新上报后旧运行不匹配」形态——10 条条目回到可领队列，「可领 0」断言转红。而真实领取落盘写 `reportedAt: st.agentCompletedAt`（`scripts/lib/test-store.mjs` 领取构造运行记录处），真实账本两者恒等，夹具已不符合其自述「与命令行领取产生的账本形态一致」。SC-19 的预期本身与本单 SPEC-05、008 语义均不矛盾，不改断言。
- **修订内容（只动夹具，断言、预期与方法名一字未动）**：`scripts/tests/ui/tasks/test-parallel-runs-i18n-req-20261204-007.test.mjs` 的私有夹具 `f_reservedRecord` 把 `reportedAt` 与领取时间 `at`（createdAt）拆为两个入参，`f_run` 传 `reportedAt: item.agentCompletedAt`——与真实领取落盘形态一致（createdAt=领取当时时间、reportedAt=条目上报时间）；同文件共用该夹具的 SC-17/SC-18 数据同批对齐为真实形态。SC-05 所在的另一面板文件同形夹具不受 008 口径影响（修订前后均绿），本轮不动。
- **用例影响表**：

| 用例编号与名称 | 实际文件/方法 | 对应规格变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-19 满员10个在途时列表与计数如实 | `scripts/tests/ui/tasks/test-parallel-runs-i18n-req-20261204-007.test.mjs` / `test_spec05_sc19_满员10个在途时列表与计数如实` | 规格与预期不变；后合入 REQ-20261204-008（c2a460a3，2026-12-06 进 dev）把在途拦队列口径改为「测的仍是当前上报才拦」 | 输入：夹具 10 条运行记录 `reportedAt` 从领取时刻（01:20:NN）对齐为各条目 `agentCompletedAt`（01:NN:00，真实领取形态）；预期不变（满员「处理中 10」「可领 0」） | 修改（仅夹具时间戳对齐；旧夹具在 008 口径下构成「人工重新上报」形态，run-20261207-843 复验两次稳定红） | `node --test --test-name-pattern "SC-19" scripts/tests/ui/tasks/test-parallel-runs-i18n-req-20261204-007.test.mjs` |

  SC-17/SC-18 共用 `f_run` 夹具，数据同批对齐为真实形态，断言、预期与登记引用块原文未动，修订前后均绿，不另列表。

- **修订后实测（2026-12-07，红绿结果记录）**：
  - 单跑 SC-19 绿：`node --test --test-name-pattern "SC-19" scripts/tests/ui/tasks/test-parallel-runs-i18n-req-20261204-007.test.mjs` → 1 pass 0 fail。
  - 本单登记全套件 23 条全绿（SC-01～SC-20、GC-01～GC-03）：`node --test scripts/tests/bin/test/test-concurrency-req-20261204-007.test.mjs scripts/tests/bin/test/test-concurrency-branches-req-20261204-007.test.mjs scripts/tests/bin/test/test-next-lock-req-20261204-007.test.mjs scripts/tests/ui/tasks/test-parallel-runs-req-20261204-007.test.mjs scripts/tests/ui/tasks/test-parallel-runs-i18n-req-20261204-007.test.mjs` → 23 pass 0 fail。
  - 受影响既有用例 29 条全绿：`node --test scripts/tests/bin/test/test-next-req-20260908-024.test.mjs scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs scripts/tests/ui/tasks/test-loop-panel-req-20260908-024.test.mjs` → 29 pass 0 fail。
  - 定向 eslint（工作区 eslint.config.mjs）：修订文件 0 错 0 警，退出码 0。
- **本轮登记口径**：夹具修订轮，无新增登记用例、无新设红灯对象；既有 20 条登记（SC-01～SC-20）与 SPEC-07 节的 code-ref-js 引用块原文逐字未动，沿用「领取时已有引用块不再要求红灯」口径。

## 具体用例

### SPEC-01 并行派发

并行派发：在途 AI 测试运行数未达上限（10 个）时，`atb test next` 自动领取继续派发下一条待测试条目，不再返回 stop busy；每次领取产生独立运行记录（独立 runId）与独立条目认领锁，多次领取领到不同条目。

#### 正常流程

##### SC-01 在途未满时自动领取继续派发

- 对应规格：SPEC-01。
- 前置：A、B、C、D 四条待测试条目（上报时间 A<B<C<D），无在途运行，本轮未终止。
- 操作：主调度连续执行 `atb test next --json`（--by qa-1/qa-2/qa-3），随后 A 交 `atb test fail` 回执，再执行第四次领取。
- 预期：三次领取分别领到 A、B、C，各自运行记录独立（三个 runId）、条目认领锁互不相同；A 交回执后名额释放，第四次领取领到 D；全程不出现 stop busy。
- 独立观测：运行账本 `agent-team-board/runtime/test/runs/` 恰 4 条记录且 phase 正确；A 的认领锁在回执后释放；B、C 的状态与上报标记未被改写。

```code-ref-js
{"path": "scripts/tests/bin/test/test-concurrency-req-20261204-007.test.mjs", "method": "test_spec01_sc01_在途未满时自动领取继续派发"}
```

### SPEC-02 并发上限 10

并发上限 10：同一时间全项目最多 10 个在途（已领取、未交回执）AI 测试运行；已有 10 个在途时自动领取返回 stop busy，提示写明在途运行数与上限并给出等待指引；任一在途运行交回执（`atb test done / fail / release`）后名额即释放，下一次领取可再派发。

#### 正常流程

##### SC-02 领满上限后第 11 次领取返回 busy 并写明上限

- 对应规格：SPEC-02。
- 前置：11 条待测试条目（上报时间递增），无在途运行。
- 操作：连续执行 11 次 `atb test next --json`（每次 --by 不同会话）。
- 预期：前 10 次全部领取成功且领到不同条目；第 11 次返回 stop busy（退出码 0 的调度态），提示写明在途运行数与上限 10 并给出等待指引；运行账本恰 10 条记录，第 11 条条目无认领锁。
- 独立观测：`agent-team-board/runtime/test/runs/` 目录条目数；第 11 条条目的锁文件不存在。

#### 异常流程

##### SC-02 附：满员提示不是报错退出

- 对应规格：SPEC-02。
- 说明：满员是预期调度态，命令退出码为 0（与既有 stop busy 形态一致），由调度核对入口继续轮转；已并入 SC-02 断言（退出码 0 + stop busy），不另设用例。

```code-ref-js
{"path": "scripts/tests/bin/test/test-concurrency-req-20261204-007.test.mjs", "method": "test_spec02_sc02_领满上限后第11次领取返回busy并写明上限"}
```

### SPEC-03 指定条目领取放行

指定条目领取放行：已有在途运行但未满员时，`atb test next <条目ID>` 与 `atb test prompt <条目ID>` 不再因「已有在途运行」被拒；满员（10 个在途）时指定领取同样拒绝并写明在途数与上限。指定条目自身不可领的其他原因（挂着待人工确认提交、认领锁被持有、不在待测试队列、本轮已被终止、定时测试运行中）报错口径不变。

#### 正常流程

##### SC-03 在途未满员时指定条目领取放行

- 对应规格：SPEC-03。
- 前置：A、B 两条待测试条目；自动领取 A 在途。
- 操作：执行 `atb test next B --by qa-2 --json`，随后执行 `atb test prompt B --json`。
- 预期：指定领取成功（退出码 0），回执指向 B 且带独立 runId；指定提示词正常生成（含 B 编号），不因在途运行报错。
- 独立观测：运行账本两条记录（A、B 各一），A 的运行与锁不受指定领取影响。

```code-ref-js
{"path": "scripts/tests/bin/test/test-concurrency-req-20261204-007.test.mjs", "method": "test_spec03_sc03_在途未满员时指定条目领取放行"}
```

#### 异常流程

##### SC-03 附：满员时指定领取拒绝、其他不可领原因口径不变

- 对应规格：SPEC-03。
- 说明：满员拒绝并入 SC-02 的第 11 次领取场景由开发实现后按同一断言口径验证指定形态（提示含上限）；「挂起待人工 / 锁被持有 / 不在队列 / 本轮已终止 / 定时测试运行中」的指定报错由 REQ-20261204-004 的 SC-03～SC-05、SC-07、SC-08 继续守护，本单不重复建档。

```code-ref-js
{"path": "scripts/tests/bin/test/test-concurrency-req-20261204-007.test.mjs", "method": "test_spec03_sc03_在途未满员时指定条目领取放行"}
```

### SPEC-04 调度核对适配

调度核对适配：`atb test check` 在队列可领且在途未满员时 nextAction 为 dispatch（调度员继续启动新子代理）；满员时为 continue（等待在途回执）；current 列出全部在途运行清单（每条含运行编号、条目编号、会话标识），核对输出保持不超过 2 KiB。

#### 正常流程

##### SC-04 核对未满员可继续派发并列出全部在途

- 对应规格：SPEC-04。
- 前置：A、B、C 三条待测试条目；已领取 A、B 两条在途。
- 操作：执行 `atb test check --json`。
- 预期：nextAction 为 dispatch（在途 2 未满员且 C 可领）；current 为数组、恰含 A、B 两条在途运行（每条带 runId、itemId、owner）；remaining 为 1；带 --json 的输出不超过 2048 字节。
- 独立观测：核对命令原始输出的字节数与 JSON 结构。

#### 异常流程

##### SC-04 附：满员时核对为 continue

- 对应规格：SPEC-04。
- 说明：满员 continue 由 SC-02 的 10 条在途形态覆盖核对口径（开发实现后以同一装配执行 check 断言 nextAction=continue），本清单不重复装配 11 条目世界。

```code-ref-js
{"path": "scripts/tests/bin/test/test-concurrency-req-20261204-007.test.mjs", "method": "test_spec04_sc04_核对未满员可继续派发并列出全部在途"}
```

### SPEC-05 面板并行展示

面板并行展示：AI 测试面板概况把单条「当前条目」信息格改为「当前运行」列表，每个在途运行一行（条目编号链接、标题、子代理会话、开始时间、已用时长）；计数行「处理中」显示实际在途运行数；队列、提示词、记录页签与终止按钮等其余面板行为不变；新增文案中英文同步（集中在 `scripts/web/i18n.js`）。

#### 正常流程

##### SC-05 面板概况列出全部在途运行

- 对应规格：SPEC-05。
- 前置：两条待测试条目 A、B；运行账本预置 A、B 两条在途（reserved）运行记录（面板初始数据，与命令行领取产生的账本形态一致），本轮已开始。
- 操作：打开看板任务页签「AI 测试」分区，读取概况。
- 预期：概况同时列出 A、B 两个在途运行（条目编号均可见）；计数行「处理中」为 2；每个在途运行带子代理会话与已用时长信息。
- 独立观测：概况 DOM 文本与计数行实际渲染值（等待面板按轮询渲染到稳定态后断言）。

```code-ref-js
{"path": "scripts/tests/ui/tasks/test-parallel-runs-req-20261204-007.test.mjs", "method": "test_spec05_sc05_面板概况列出全部在途运行"}
```

### SPEC-06 回执、终止与提示词语义保持

回执、终止与提示词语义保持：多个在途运行各自独立交回执、互不阻塞；「终止本轮」仍只停止派发新领取，全部在途运行照常交回执；调度提示词同步并行口径——「同一时间只运行一个」改为说明「最多 10 个子代理并行领取、每个子代理一条」。

#### 正常流程

##### SC-06 多运行独立回执且终止只停派发

- 对应规格：SPEC-06。
- 前置：A、B 两条待测试条目；领取 A、B 两条在途。
- 操作：执行 `atb test abort` 终止本轮，再执行 `atb test next --json`，随后 A 交 `atb test fail`、B 交 `atb test release`。
- 预期：终止成功且只停止派发——之后的领取返回 stop aborted、不创建新运行记录；A、B 两条在途互不阻塞地各自交回执成功（A 记录转 failed、B 记录转 interrupted）；并发回执互不改写对方记录——A 的回执不改写 B 的记录、B 的回执不改写 A 的记录（对比快照取在记录自身回执之后：A 的 fail 回执必然改写 A 自己的记录，之后 A 记录若再变化只能来自 B 的回执，反之亦然）。
- 独立观测：运行账本两条记录的 phase 与锁释放状态；A 回执前后的 B 记录原文对比、A 自身回执之后 / B 回执前后的 A 记录原文对比（快照不可取在记录自身回执之前，否则会把自身回执的必要改写误算进对比——首版即因该错位形成用例矛盾，见修订说明）。

#### 异常流程

##### SC-06 附：提示词并行口径

- 对应规格：SPEC-06。
- 说明：提示词文案随面板文案同批落地（SPEC-05/06 文案改动集中在 i18n 与提示词构造），由 SC-05 的中英文档验收与本单实现后的提示词文本核对覆盖；本清单不单独装配提示词断言用例。

```code-ref-js
{"path": "scripts/tests/bin/test/test-concurrency-req-20261204-007.test.mjs", "method": "test_spec06_sc06_多运行独立回执且终止只停派发"}
```

### SPEC-07 并发领取互斥（派发锁）

并发领取互斥（派发锁）：多个调度会话同时执行 `atb test next` 时，领取由派发锁（`runtime/.locks/test-next.lock`）串行化——同一时刻只有一个领取在执行。后到会话拿不到锁时命令以非 0 退出并报「锁被占用」，提示写明锁名与持有者会话；失败的领取不产生运行记录、不取条目认领锁、不改写本轮状态与在途清单，也不残留派发锁。锁仅在单次领取期间持有，领取结束（成功或失败）即释放；持锁进程异常退出留下的残留锁超过 30 秒过期自清理，之后领取自动接管。占用期间后到方按既有核对循环恢复：`atb test check` 的 nextAction=dispatch → 稍后重试领取，无需人工干预（正常流程的领取与满员、终止等调度态由 SPEC-01～SPEC-06 约束；本条只约定真并发撞锁这一边界形态）。

#### 正常流程

##### GC-01～GC-03 派发锁守护用例实测佐证（护栏，不登记）

- 对应规格：SPEC-07（2026-12-07 三次复分析新增，回应 AI 测试补测 run-20261206-131507-c09b 的竞态观察与人工退回）。

豁免专用用例：本条规格把「已实现且本单未改变口径」的派发锁互斥行为文档化为验收标准，不是新行为——派发锁与 30 秒过期自清理在并行化之前即已存在（refine loop 的 refine-next.lock 为同款模式），没有可登记的红灯；litenvi 口径「分析阶段只登记本单新行为的红灯用例、护栏用例不登记」，故豁免专用登记用例。条目内引用沿用 SC-01 的登记（映射核验要求每条规格带引用，新增引用必须红灯，已实现行为无法满足）。

```code-ref-js
{"path": "scripts/tests/bin/test/test-concurrency-req-20261204-007.test.mjs", "method": "test_spec01_sc01_在途未满时自动领取继续派发"}
```

- 实测佐证（守护文件，三条全绿）：`scripts/tests/bin/test/test-next-lock-req-20261204-007.test.mjs`，命令 `node --test scripts/tests/bin/test/test-next-lock-req-20261204-007.test.mjs`（工作区根执行，2026-12-07 实测 3 条 pass）。守护用例与规格逐句对应：
  - GC-01 锁被占用时领取快速失败且无副作用：另一会话持有 `test-next.lock` 时，后到的 `atb test next --json` 非 0 退出、stderr 报「锁被占用」并写明锁名与持有者会话；不产生运行记录、不取条目认领锁、本轮状态文件原文不变；占用解除后同一会话重试即正常领取。
  - GC-02 过期残留锁自清理且领取接管：锁 mtime 设为 31 秒前（超过 30 秒过期阈值）时领取自动清理残留锁并成功接管，结束后派发锁不残留。
  - GC-03 领取结束后派发锁释放且连续领取互不受阻：两次领取各自成功领到不同条目，每次结束后 `test-next.lock` 都不存在。
- 未覆盖范围：两个进程在同一瞬间抢锁的真实交错在 lite 虚拟子进程内无法构造（QA 补测已记录同样限制）；守护用例以「锁已被另一方持有」确定性构造竞态的输方形态，先到方的领取成功路径由 SC-01（未满员自动领取）覆盖。若后续要把输方形态改成排队等待或返回 stop busy（README「待确认扩展」所列），属新行为，须另立条目走需求流程。

### AI 测试（QA）补的路径分支用例（2026-12-06，run-20261206-131507-c09b）

AI 测试对照上面 6 条用例逐条想「正常路径之外还漏了什么」，补 14 条用例（SC-07～SC-20），写进本单专属的两个新测试文件，已有用例未改动。命令行用例（SC-07～SC-16）在 `scripts/tests/bin/test/test-concurrency-branches-req-20261204-007.test.mjs`，面板用例（SC-17～SC-20）在 `scripts/tests/ui/tasks/test-parallel-runs-i18n-req-20261204-007.test.mjs`；本节新增用例 14 条，实测全部绿灯。

#### SPEC-02 并发上限 10（补）

##### SC-07 满员后交回执即释放名额并可回填

- 对应规格：SPEC-02。
- 前置：11 条待测试条目（上报时间递增），已领满 10 个在途。
- 操作：第 11 次领取（busy）→ 核对 → 在途第 5 条交 `atb test release` → 核对 → 再领取 → 再领取。
- 预期：满员时核对 nextAction 为 continue；释放后核对为 dispatch、在途 9、可领 2（被释放的条目按既有口径回到队列，加上第 11 条）；下一次领取成功并产生新的运行编号（回到队列的那条上报最早，先被领到）；名额回填后再次 busy，在途仍恰 10 条，被释放的运行记为 interrupted。

```code-ref-js
{"path": "scripts/tests/bin/test/test-concurrency-branches-req-20261204-007.test.mjs", "method": "test_spec02_sc07_满员后交回执即释放名额并可回填"}
```

##### SC-08 满员时重复领取只返回busy且无副作用

- 对应规格：SPEC-02。
- 前置：11 条待测试条目，已领满 10 个在途；记下 10 条运行记录、认领锁和本轮状态文件的原文。
- 操作：连续两次 `atb test next`（不同会话）；随后释放一条在途，再领取一次。
- 预期：两次都是退出码 0 的 stop busy，提示一致并写明「已满 10 个」「当前 10 个在途」和等待指引，current 按领取先后列出全部在途；10 条运行记录、认领锁、本轮状态文件原文全部不变；第 11 条条目无锁、无工作区登记、无运行记录；之后的命令照常执行（派发锁不残留）。

```code-ref-js
{"path": "scripts/tests/bin/test/test-concurrency-branches-req-20261204-007.test.mjs", "method": "test_spec02_sc08_满员时重复领取只返回busy且无副作用"}
```

#### SPEC-03 指定条目领取放行（补）

##### SC-09 满员时指定领取被拒并写明在途数与上限

- 对应规格：SPEC-03。
- 前置：11 条待测试条目，已领满 10 个在途。
- 操作：`atb test next <第 11 条>` → 在途第 3 条交 `atb test fail` → 再执行同一指定领取命令。
- 预期：满员时指定领取非 0 退出，报错写明「指定领取被拒」「已满 10 个」「当前 10 个在途」、等待指引并带条目编号；被拒不建运行记录、不取锁、不改写在途记录与锁；失败回执释放名额后同一命令成功，运行记录带指定轮标记。

```code-ref-js
{"path": "scripts/tests/bin/test/test-concurrency-branches-req-20261204-007.test.mjs", "method": "test_spec03_sc09_满员时指定领取被拒并写明在途数与上限"}
```

##### SC-10 指定领取已在途条目被认领锁拦下

- 对应规格：SPEC-03。
- 前置：A、B 两条待测试条目；qa-1 自动领取 A 在途。
- 操作：qa-2 执行 `atb test next A --json`。
- 预期：非 0 退出，报错说明「指定领取失败」「认领锁被其他会话持有」、带条目编号、不改领其他条目；不产生新运行记录，B 不被连带领取；A 的运行记录原文与认领锁原文不变，锁主仍是 test:qa-1。

```code-ref-js
{"path": "scripts/tests/bin/test/test-concurrency-branches-req-20261204-007.test.mjs", "method": "test_spec03_sc10_指定领取已在途条目被认领锁拦下"}
```

#### SPEC-04 调度核对适配（补）

##### SC-11 满员与终止后的核对形态及10条在途输出上限

- 对应规格：SPEC-04。
- 前置：10 条待测试条目，已领满 10 个在途。
- 操作：`atb test check --json` → `atb test check`（普通输出）→ `atb test abort` → `atb test check --json`。
- 预期：满员核对 nextAction 为 continue、status 为 running、current 恰 10 条（每条只带 runId / itemId / owner）、--json 输出不超过 2048 字节、提示写明上限；普通输出给出「nextAction: continue」「在途执行（10）」并逐条列出；终止后 nextAction 为 stop、status 为 aborted，在途清单不丢失。

```code-ref-js
{"path": "scripts/tests/bin/test/test-concurrency-branches-req-20261204-007.test.mjs", "method": "test_spec04_sc11_满员与终止后的核对形态及10条在途输出上限"}
```

##### SC-12 有在途但无可领条目时核对为continue且清单随回执缩短

- 对应规格：SPEC-04。
- 前置：A、B 两条待测试条目，均已领取在途（队列已空）。
- 操作：核对 → A 交 `atb test fail` → 核对 → B 交 `atb test fail` → 核对。
- 预期：两条在途、无可领时 nextAction 为 continue，current 为 A、B；A 失败后 current 只剩 B、仍为 continue（失败回执的条目本轮不再可领）；B 也收尾后 current 为 null、nextAction 为 stop，计数里失败 2。

```code-ref-js
{"path": "scripts/tests/bin/test/test-concurrency-branches-req-20261204-007.test.mjs", "method": "test_spec04_sc12_有在途但无可领条目时核对为continue且清单随回执缩短"}
```

#### SPEC-06 回执、终止与提示词语义保持（补）

##### SC-13 调度提示词写明并行口径

- 对应规格：SPEC-06。
- 前置：A、B 两条待测试条目。
- 操作：`atb test prompt --json` → qa-1 领取 A → `atb test prompt B --json`。
- 预期：通用提示词写明「最多 10 个子代理并行领取」「每个子代理一条」和满员时等回执释放名额，不再出现「同一时间只运行一个」「不得创建第二个 AI 测试运行」；保留「不要让子代理再派发子代理」、核对入口与 nextAction 的动作说明；A 在途时 B 的指定提示词可生成，含 B 编号与并行口径。

```code-ref-js
{"path": "scripts/tests/bin/test/test-concurrency-branches-req-20261204-007.test.mjs", "method": "test_spec06_sc13_调度提示词写明并行口径"}
```

##### SC-14 已收尾运行重复回执被拒且记录不变

- 对应规格：SPEC-06。
- 前置：A、B 两条在途。
- 操作：A 交 fail → A 再交 fail、再交 release → B 交 release → B 再交 release。
- 预期：已收尾运行的重复回执非 0 退出，说明「已收尾（failed）」「不得重复回执 / 无需释放」；重复回执不改写该运行记录原文，也不改写另一条在途运行的记录原文，不创建运行记录；B 照常收尾，重复释放被拒且记录不变。

```code-ref-js
{"path": "scripts/tests/bin/test/test-concurrency-branches-req-20261204-007.test.mjs", "method": "test_spec06_sc14_已收尾运行重复回执被拒且记录不变"}
```

##### SC-15 两个在途运行同时交done回执互不阻塞且不串账

- 对应规格：SPEC-06。
- 前置：A、B 分别领取在途，在各自工作区各补一条用例。
- 操作：同时执行 A、B 的 `atb test done --summary … --json`。
- 预期：两条回执都退出码 0，各自记为 done 且合回成功；每条运行记录只含自己那条新用例，主仓 dev 上有两条新用例文件和各自的 doc / test 提交；两个条目的认领锁都释放、工作区登记都清除。

```code-ref-js
{"path": "scripts/tests/bin/test/test-concurrency-branches-req-20261204-007.test.mjs", "method": "test_spec06_sc15_两个在途运行同时交done回执互不阻塞且不串账"}
```

##### SC-16 指定轮回执收尾不影响另一条在途运行

- 对应规格：SPEC-06。
- 前置：qa-1 自动领取 A，qa-2 指定领取 B。
- 操作：B 交 `atb test release` → 核对 → A 交 `atb test fail`。
- 预期：B 的回执收尾指定轮（本轮记下结束时间、指定标记清除）；A 的运行记录与认领锁原文不变，核对清单仍列出 A；A 照常交回执成功并记为 failed、锁释放，B 保持 interrupted。

```code-ref-js
{"path": "scripts/tests/bin/test/test-concurrency-branches-req-20261204-007.test.mjs", "method": "test_spec06_sc16_指定轮回执收尾不影响另一条在途运行"}
```

#### SPEC-05 面板并行展示（补）

##### SC-17 英文界面多在途列表文案同步

- 对应规格：SPEC-05。
- 前置：A、B 两条待测试条目；运行账本预置 A、B 两条在途运行记录（owner qa-1 / qa-2），本轮已开始；界面切到英文。
- 操作：读取概况的「当前运行」区块与计数行。
- 预期：标题含「Current runs」并写明 2 / 10；两张在途卡片各带「Subagent session qa-N」「Started at …」「Elapsed m:ss」；在途列表与计数行不残留中文，计数行「Processing 2」。

```code-ref-js
{"path": "scripts/tests/ui/tasks/test-parallel-runs-i18n-req-20261204-007.test.mjs", "method": "test_spec05_sc17_英文界面多在途列表文案同步"}
```

##### SC-18 当前运行列表的条目编号可跳转到条目详情

- 对应规格：SPEC-05。
- 前置：A、B 两条在途。
- 操作：点击 B 那张卡片的条目编号。
- 预期：两张卡片的条目编号都带跳转属性与按钮语义，文字就是编号；点击 B 的编号打开条目详情抽屉，抽屉顶部编号是 B、标题是 B 的标题；不新开浏览器页签。

```code-ref-js
{"path": "scripts/tests/ui/tasks/test-parallel-runs-i18n-req-20261204-007.test.mjs", "method": "test_spec05_sc18_当前运行列表的条目编号可跳转到条目详情"}
```

##### SC-19 满员10个在途时列表与计数如实

- 对应规格：SPEC-05。
- 前置：10 条待测试条目；运行账本预置 10 条在途运行记录（owner qa-1…qa-10；真实领取落盘形态——各运行 `reportedAt` 与该条目上报时间一致，2026-12-07 夹具修订对齐，见「四次复分析修订说明」）。
- 操作：读取概况。
- 预期：10 张在途卡片全部列出，10 个条目编号与会话全部可见；标题为「当前运行 10/10」；计数行「处理中 10」「可领 0」。

```code-ref-js
{"path": "scripts/tests/ui/tasks/test-parallel-runs-i18n-req-20261204-007.test.mjs", "method": "test_spec05_sc19_满员10个在途时列表与计数如实"}
```

##### SC-20 本轮已开始暂无在途时的空态说明中英文同步

- 对应规格：SPEC-05。
- 前置：两条待测试条目；本轮已开始，运行账本为空。
- 操作：读取概况 → 切到英文再读取。
- 预期：中文显示「当前运行 0/10」与「没有在途运行：等待调度会话领取」，没有在途卡片，计数行「处理中 0」；英文显示「No in-flight runs」的对应说明，不残留中文。

```code-ref-js
{"path": "scripts/tests/ui/tasks/test-parallel-runs-i18n-req-20261204-007.test.mjs", "method": "test_spec05_sc20_本轮已开始暂无在途时的空态说明中英文同步"}
```
