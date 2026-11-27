# 测试用例 — BUG-20261124-003 英文界面下核验任务进度条的阶段名与状态行仍显示中文

## 用例统计

本条目共 **3 个可执行 Blackbox 用例**，全部是分析阶段为本单新行为登记的红灯用例，同属 1 个测试文件，全部归入预期行为 EXPECT-01（运行中的进度按当前界面语言显示）。占位用例 0，跳过用例 0。预期行为 EXPECT-02（不改变的行为）是护栏，按规则不为它登记新用例，由既有用例守护（见下方「既有用例影响」）。

| 预期行为 | 用例 | 数量 | 实际文件 |
| --- | --- | --- | --- |
| EXPECT-01 运行中的进度按当前界面语言显示 | SC-01、SC-02、SC-03 | 3 | `scripts/tests/ui/tasks/confirm-task-progress-i18n-bug-20261124-003.test.mjs` |
| EXPECT-02 不改变的行为（护栏，不登记） | 无 | 0 | 由既有 SC-CONFIRM-15、SC-PROG-01 至 04 守护 |

三例都从真实页面操作：点「确认并继续」或「重新核验」发起任务（SC-03 除外，见下），点顶栏语言按钮切换中英文，然后读卡片和侧拉面板上实际显示的文字，并对照服务端的任务账本和请求记录。它们现在都因为本单的缺陷而失败，失败形态是断言失败（`ERR_ASSERTION`），不是等待超时或装配出错。

- **SC-01**：任务运行中从中文切到英文再切回，覆盖「确认并继续」的四个阶段。
- **SC-02**：界面本来就是英文时发起任务，覆盖「重新核验」的两个阶段，以及卡片重绘后仍是英文、计时不中断。
- **SC-03**：核验、补交、恢复队列三个阶段的状态行在英文界面显示英文。

### 既有用例影响

先读了所有涉及进度条文字的既有用例，再判断影响。本单的预期行为只要求**英文界面**下的显示变化，中文原文逐字不变，所以既有用例的输入和预期都不需要改。

| 用例编号与名称 | 实际文件 / 方法 | 对应预期行为变化 | 受影响的输入、预期或副作用 | 修订动作及原因 | 本轮执行命令与结果 |
| --- | --- | --- | --- | --- | --- |
| SC-CONFIRM-15 确认任务阶段进度与终态收敛（登记在 REQ-20261031-004） | `scripts/tests/ui/tasks/confirms.test.mjs` / `test_SC_CONFIRM_15_确认任务阶段进度与终态收敛` | EXPECT-02：中文显示逐字不变 | 中文界面下断言卡片含「测试运行中」「已运行 5 秒」「超时上限 3600 秒」，任务结束后不再出现；预期不变 | 保留。规格不改变这些中文文字 | `node --test --test-name-pattern=SC-CONFIRM-15 scripts/tests/ui/tasks/confirms.test.mjs`：1/1 通过 |
| SC-PROG-01 测试运行中卡片实时显示具体用例与计数（登记在 REQ-20261101-001） | `scripts/tests/ui/tasks/verify-test-progress-req20261101-001.test.mjs` / `test_SC_PROG_01_测试运行中卡片实时显示具体用例与计数` | EXPECT-02：用例计数行保持原样 | 中文界面下断言 `.confirm-task` 含「通过 7」「失败 1」和用例名；预期不变 | 保留 | `node --test --test-name-pattern=SC-PROG-0 scripts/tests/ui/tasks/verify-test-progress-req20261101-001.test.mjs`：4/4 通过（下方三例同一命令） |
| SC-PROG-02 测试失败后不重跑即可见失败用例与计数 | 同文件 / `test_SC_PROG_02_测试失败后不重跑即可见失败用例与计数` | EXPECT-02 | 中文界面下的失败明细与计数；预期不变 | 保留 | 同上，通过 |
| SC-PROG-03 非用例输出不显示假用例且结论照常 | 同文件 / `test_SC_PROG_03_非用例输出不显示假用例且结论照常` | EXPECT-02 | 运行中不出现用例进度块；预期不变 | 保留 | 同上，通过 |
| SC-PROG-04 确认并继续入口同口径显示进度且闭环语义不变 | 同文件 / `test_SC_PROG_04_确认并继续入口同口径显示进度且闭环语义不变` | EXPECT-02 | 「确认并继续」运行中显示「通过 8 · 失败 0」，结束后记录 resolved；预期不变 | 保留 | 同上，通过 |
| SC-I18N-01 切换核验进度的显示语言（本单上一轮分析的旧登记，已不存在） | 原在 `scripts/tests/ui/tasks/verify-test-progress-req20261101-001.test.mjs` / `test_SC_I18N_01` | EXPECT-01（意图由 SC-01 接替） | 无 | **删除**。理由：它是上一轮分析写进 REQ-20261101-001 测试文件里的，和那一单的行为无关；它找侧拉面板进度用的是 `#confirmForm .confirm-task`，而进度块只渲染进 `#confirmFormFoot`（两者在 `scripts/web/index.html` 里是并列节点，已按源码核对），所以等不到面板进度，会以等待超时失败——那是装配错误，不是有效的断言红灯；它的断言几乎全靠自动重试，红灯形态是超时。本轮没有重跑这条旧用例。删除后该文件与 dev 分支版本逐字相同 | `git diff --quiet dev -- scripts/tests/ui/tasks/verify-test-progress-req20261101-001.test.mjs`：无差异 |

另核对了 `verify-async.test.mjs`、`scripts/tests/bin/tasks/confirm-multi-instance.test.mjs`（只在注释里提到「测试运行中」）、`cron-run-trigger-req-20261030-001.test.mjs`（「定时测试运行中」是另一处文案）和 `scripts/tests/ui/i18n/i18n-wiring.test.mjs`（W1a 至 W2），都不受本单规格影响，无需修订。其中 W1c 要求 `/app.js` 不引用翻译层，是开发修复时必须继续满足的约束（见 design.md）。

小结：本轮新增 3、修订 0、删除 1（旧登记 SC-I18N-01）；没有放宽或删减任何既有断言。

### 入口与装配

- **文件分区**：`ui/`（`scripts/tests/ui/tasks/`）。**清单入口**：`package.json` 的 `bin.atb` → `scripts/atb.mjs`；UI 配置为 `uiTest: { startup: 'scripts/atb.mjs serve' }`（见 `eslint.config.mjs`），首页路径取缺省 `/`。
- **启动与导航**：`i_openBoard`（`scripts/tests/lib/lite-board.mjs`）经 lite 子进程门面执行 `node scripts/atb.mjs serve`（端口动态预检，不写死），再用 litenvi-node 的共享浏览器打开 `http://127.0.0.1:{port}/?project=<项目根>`。看板服务、确认任务编排、页面脚本、翻译层都是真实的生产代码。
- **调用的 helper 链**：
  - SC-01：本文件 → `i_openConfirmation`（`scripts/tests/lib/confirms-util.mjs`）→ `i_openBoard`；`i_openConfirmation` 顺带点「任务」页签并打开侧拉面板。
  - SC-02、SC-03：本文件 → `i_openBoard`，再由用例点 `.view-tab[data-view="runs"]` 进入任务页。
  - `i_seedDevelopConfirm`（`scripts/tests/lib/confirm-data.mjs`）写入一条开发类「待人工确认」记录；`i_confirmTaskRecord`（`confirms-util.mjs`）读任务账本。
- **首跳页面**：需求页（`#reqView`），再进任务页的「待人工确认」卡片与侧拉面板。
- **受控的环境边界**（只控制环境，不替换业务步骤）：
  - **用户命令替身**（`mgr.t_defineUserCommand`，`litenvi-node/lite-cmd-mgr.mjs`）：`node` 命令在输出 8 行测试结果（7 个通过、1 个失败）后停在闸门，放行后才以退出码 1 结束——这样任务会停在测试阶段，进度条可见；`npm` 即时成功。闸门在用例收尾（包括断言失败）时都会放行，不让虚拟测试进程悬挂。
  - **内存 Git**（`env.git.i_run`，经 `scripts/tests/lib/atb-git-proxy.mjs`）：把一个涉及测试文件以带单号的提交信息入库，核验才会实际去跑测试。
  - **初始数据**（仅 SC-03）：把一条运行中的「确认并继续」任务写进任务账本，再逐次改它的阶段。原因：核验、补交、恢复队列三个阶段在真实任务里只停留几毫秒，测试命令替身只拦得住测试阶段。这沿用既有 SC-CONFIRM-15 的口径，只写初始条件，不预置任何业务步骤的结果。
- **断言约定**：操作前的基线和「等页面就绪」用自动重试的 `expect`（装配问题表现为等待超时）；本单新行为的判定一律用 `node:assert`，保证红灯是断言失败。`f_readProgress` 最多等 3 秒（覆盖一次卡片重绘）让文字稳定下来，到时返回最后一次读数交给断言判定——短暂显示另一种语言不算缺陷，持续显示才算。

**litenvi 依赖**：`package.json` 已声明 `"litenvi-node": "file:../litenvi-node"`，工作区内可解析。本轮没有新增依赖，`package.json` 与锁文件均未改动。能力缺口：无——需要控制的用户命令、Git、文件卷、浏览器都有现成门面。

### 运行命令与实际结果（2026-11-27）

- 静态检查：`node_modules/.bin/eslint --max-warnings 0 scripts/tests/ui/tasks/confirm-task-progress-i18n-bug-20261124-003.test.mjs` → 0 错误，0 警告。
- 本单三例：`node --test scripts/tests/ui/tasks/confirm-task-progress-i18n-bug-20261124-003.test.mjs` → 0 通过，3 失败，约 15 秒。三例都是 `ERR_ASSERTION`：
  - SC-01：英文卡片的阶段名实际是 `["核验✓","补交✓","测试●","恢复队列○"]`；
  - SC-02：英文界面发起核验后，卡片阶段名实际是 `["核验✓","测试●"]`；
  - SC-03：核验阶段卡片状态行实际是 `⟳ 正在核验 · running 7 s / timeout limit 3600 s`。
- 只跑一例：`node --test --test-name-pattern="SC-02" scripts/tests/ui/tasks/confirm-task-progress-i18n-bug-20261124-003.test.mjs`。
- **红灯之后的步骤也确认过能走通。** 三例都停在第一条新行为断言上，后面的步骤（重新打开侧拉面板、切回中文、推进阶段、收尾放行）在红灯状态下不会执行。分析轮用一个临时探针按**现状行为**把这些步骤各跑了一遍，3/3 通过：面板在英文下能打开并显示进度（计时部分是英文）、切回中文后卡片与面板恢复中文、请求次数与任务编号符合预期、账本推进三个阶段后卡片和面板都跟着更新、放行后任务落定为 done。探针验证后已删除，不属于交付内容；修复后仍以三例本体的结果为准。
- 修复后的预期：三例全部通过。

### 未覆盖范围

以下场景没有可执行用例，不计为通过：

1. **系统语言自动识别为英文**。测试用的共享浏览器固定为 `zh-CN`，没有「系统语言是英文」的装配。自动识别只决定初始语言，之后的绘制和手动切换走同一段代码（`f_paintLang`），SC-02 已覆盖「界面是英文时新渲染的进度条显示英文」这条路径。
2. **切换语言的瞬间任务正好结束**。属于 EXPECT-02 护栏（进度条消失、结论照常显示），没有为本单新增用例；终态行为由既有 SC-CONFIRM-15、SC-PROG-02 守护。
3. **配色与主题**。用例只读文字，不检查深色 / 浅色主题下的颜色；本单修复不涉及样式。
4. **侧拉面板在任务运行期间自动刷新进度**。这是现状行为（面板不刷新），不属于本单。
5. **真实测试套件的实际耗时**。任务要跑的测试由命令替身代替，用例不声称执行了真实的测试套件。

## 具体用例

### EXPECT-01 运行中的进度按当前界面语言显示

#### 正常流程

##### SC-01 运行中切换英文：卡片与侧拉面板的阶段名、状态行显示英文并可切回中文

- **对应预期行为**：EXPECT-01 正常流程与验收条件 1、3、4、5（「确认并继续」四个阶段）。
- **前置数据**：一条开发类「待人工确认」记录；一个涉及测试文件已以带单号的信息提交入库；`node --test` 替身输出 7 通过 1 失败后停在闸门。操作前先确认卡片上没有任何进度，涉及文件确实入库成功。
- **真实入口操作**：在侧拉面板点「确认并继续」→ 等服务端任务进入测试阶段 → 关闭面板（面板盖住顶栏的语言按钮）→ 记下中文基线 → 点顶栏语言按钮切到英文 → 从卡片点「查看并确认」重新打开面板 → 关闭面板 → 再点语言按钮切回中文 → 重新打开面板。
- **明确预期**：
  1. 英文卡片：阶段名依次是 `verify✓`、`supplement✓`、`test●`、`resume queue○`；状态行是 `⟳ tests running · running N s / timeout limit 3600 s`；用例计数行是 `Test cases: Passed 7 · Failed 1`。
  2. 英文侧拉面板：同上三行。
  3. 切换语言和开关面板没有碰任务：任务编号、开始时间与切换前相同，状态仍是 running；`POST …/continue` 只有 1 次，`POST …/verify` 0 次。
  4. 切回中文后卡片：`核验✓ 补交✓ 测试● 恢复队列○`、`⟳ 测试运行中 · 已运行 N 秒 / 超时上限 3600 秒`、`测试用例：通过 7 · 失败 1`。
  5. 切回中文后侧拉面板：同上三行。
- **独立观测**：卡片和面板里 `.task-stage`、`.task-elapsed`、`.tp-count` 的实际可见文字；服务端任务账本 `runtime/confirms/tasks.json` 的任务编号、开始时间、状态；页面发出的请求记录。
- **当前结果**：红灯，断言「英文卡片应翻译四个阶段名并保留阶段标记」失败（实际仍是中文）。

```code-ref-js
{"path":"scripts/tests/ui/tasks/confirm-task-progress-i18n-bug-20261124-003.test.mjs","method":"testSwitchLanguageWhileTaskRunning"}
```

##### SC-02 界面已是英文时发起核验：进度直接以英文显示，切回中文恢复中文

- **对应预期行为**：EXPECT-01 正常流程与验收条件 1、3、4、5（「重新核验」两个阶段；另一种复现顺序）。
- **前置数据**：同 SC-01（开发类待确认记录、涉及测试文件入库、`node --test` 替身停在闸门）。
- **真实入口操作**：进入任务页 → 先点语言按钮切到英文 → 确认卡片上没有进度 → 从卡片点「重新核验」→ 等任务进入测试阶段 → 打开侧拉面板查看 → 关闭面板 → 等卡片上的秒数发生变化（说明卡片重绘过）→ 点语言按钮切回中文 → 等秒数再次变化 → 重新打开面板。
- **明确预期**：
  1. 英文卡片：阶段名 `verify✓`、`test●`；状态行 `⟳ tests running · running N s / timeout limit 3600 s`；用例计数 `Test cases: Passed 7 · Failed 1`。
  2. 英文侧拉面板：同上。
  3. 查看面板、卡片重绘之后：已运行秒数比之前大，重绘后的卡片仍是英文；任务编号和状态不变；`POST …/verify` 只有 1 次，`POST …/continue` 0 次。
  4. 切回中文后卡片：`核验✓ 测试●`、`⟳ 测试运行中 · 已运行 N 秒 / 超时上限 3600 秒`、`测试用例：通过 7 · 失败 1`；秒数没有回退，并且接着往上涨。
  5. 切回中文后侧拉面板：同上三行。
- **独立观测**：同 SC-01（页面可见文字、任务账本、请求记录）；「计时继续」通过等卡片上的秒数换成新值来确认，不靠固定等待。
- **当前结果**：红灯，断言「英文界面发起核验后，卡片的阶段名应显示英文并保留阶段标记」失败（实际仍是中文）。

```code-ref-js
{"path":"scripts/tests/ui/tasks/confirm-task-progress-i18n-bug-20261124-003.test.mjs","method":"testStartVerifyInEnglish"}
```

##### SC-03 核验 / 补交 / 恢复队列阶段的状态行在英文界面显示英文

- **对应预期行为**：EXPECT-01 验收条件 2（另外三个阶段的状态行）。
- **前置数据**：开发类待确认记录；任务账本里一条运行中的「确认并继续」任务，先处于核验阶段。操作前先确认中文卡片显示「⟳ 正在核验 · 已运行 N 秒 / 超时上限 3600 秒」。
- **真实入口操作**：点语言按钮切到英文 → 从卡片打开侧拉面板查看后关闭 → 把账本里的任务推进到补交阶段，等卡片的重绘落在该阶段 → 打开面板查看后关闭 → 推进到恢复队列阶段 → 打开面板查看。
- **明确预期**（卡片与侧拉面板两处一致）：
  1. 核验阶段：状态行 `⟳ Verifying · running N s / timeout limit 3600 s`；阶段名 `verify● supplement○ test○ resume queue○`。
  2. 补交阶段：状态行 `⟳ Committing supplement · running N s / timeout limit 3600 s`；阶段名 `verify✓ supplement● test○ resume queue○`。
  3. 恢复队列阶段：状态行 `⟳ resuming queue · running N s / timeout limit 3600 s`；阶段名 `verify✓ supplement✓ test✓ resume queue●`。
- **独立观测**：两处的 `.task-elapsed` 与 `.task-stage` 实际可见文字；阶段推进以第几个阶段带 `cur` 类为准（与语言无关）。
- **当前结果**：红灯，断言「英文界面下核验阶段卡片的状态行应显示英文」失败（实际是 `⟳ 正在核验 · running 7 s / timeout limit 3600 s`）。

```code-ref-js
{"path":"scripts/tests/ui/tasks/confirm-task-progress-i18n-bug-20261124-003.test.mjs","method":"testTransientStageStatusInEnglish"}
```

#### 异常流程

没有单独的异常流程用例，原因如下，均不计为通过：

- EXPECT-01「异常与边界」里的「任务在切换语言之前或之后结束」归入 EXPECT-02 护栏，由既有终态用例守护。
- 「切换后可能要等一次卡片重绘才整体换成目标语言」是判定时的容忍口径，已写进读取进度的等待逻辑（最多 3 秒）。
- 「系统语言自动识别为英文」缺少装配，记入上方「未覆盖范围」。
