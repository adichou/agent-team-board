# 测试用例 — BUG-20261206-003 AI 测试分区复制调度提示词写入 undefined 却提示已复制

先说结论：本单一共登记 **3 条新行为用例**，首次分析时在修复前全部红灯（`ERR_ASSERTION` 断言失败，退出码 1），红灯形态与缺陷一致——剪贴板被写成文字 `undefined` 而不是接口返回的提示词。3 条用例全部从真实页面操作（任务页「AI 测试」分区的按钮），生产前后端经项目已有的 lite 测试装配运行，不读产品源码、不替换业务函数。

## 用例统计

| 项 | 数字 | 说明 |
| --- | --- | --- |
| 登记用例总数 | 3 | 全部是真实行为用例，没有占位、没有跳过 |
| EXPECT-01 复制后剪贴板是完整提示词 | 2 | SC-01（复制调度提示词）、SC-02（重新复制） |
| EXPECT-02 取不到提示词时如实提示失败 | 1 | SC-03 |
| 护栏用例（不登记） | 0 | 剪贴板权限被拒的「复制失败」分支、AI 开发分区正确路径均为既有行为，由现有用例或修复后的本单用例连带保护，不另登记 |

| 测试文件 | 分区 | 用例 |
| --- | --- | --- |
| `scripts/tests/ui/tasks/copy-test-prompt-bug-20261206-003.test.mjs` | `ui/`（真实启动 + 页面导航） | SC-01、SC-02、SC-03 |

**测试入口与装配（ui 分区口径）**：经 `i_openBoard`（`scripts/tests/lib/lite-board.mjs`）真实执行 package.json `uiTest.startup` 约定的 `atb serve` 启动命令（lite 门面内存卷 + CLI 装配），浏览器经 `litenvi-node/lite-browser` 共享页导航到 `http://127.0.0.1:{port}/`（动态端口），再点「任务」页签、切「AI 测试」分区进入业务入口。helper 调用链：`i_openBoard` → `f_openTestPanel`（本文件）→ 各用例；页面选择器复用 `scripts/tests/lib/req-selectors.mjs`。

**环境边界（只控制这两处，均为环境不是业务）**：

- 浏览器剪贴板：用例预置原内容、经 `navigator.clipboard.readText()` 独立读取（`i_clipboard`）。
- HTTP：给 `GET /api/test/prompt` 注入 503（传输层注入，SC-03 用）；请求/响应观测取 lite-server 请求账本（`f.requests`），预期提示词取自接口回包本身，不用页面内存字段互相印证。

**断言怎么判**：新行为的判定用 `node:assert`，红灯必然是断言失败；就绪等待用 `expect`（`toBeVisible`）与 `expect.poll` 封装的等待函数，等待到时只返回 false，结论由调用方断言给出。

**用例影响（核查了哪些现有用例，本单不修改任何现有用例）**：

| 用例编号与名称 | 实际文件 / 方法 | 对应预期行为 | 核查结论 | 修订动作 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| 8.2 / 8.8 AI 测试分区按钮布局与英文文案 | `scripts/tests/ui/tasks/test-loop-panel-req-20260908-024.test.mjs` | EXPECT-01 | 只断言「复制调度提示词」按钮**可见**（中英文），从不断言点击后的剪贴板内容；本单不改布局、不改文案 | 保留。现有断言与修复后行为一致 | 全文件随 `npm test` 覆盖，未单独实跑 |
| SC-TASK-11 会话入口点击取材复制与失败反馈 | `scripts/tests/ui/tasks/tasks.test.mjs` / `test_SC_TASK_11_会话入口点击取材复制与失败反馈` | EXPECT-02（间接关联） | 覆盖的是「去新建会话」入口的 AI 分析 / AI 开发两种模式，不是本单的复制按钮；AI 测试模式的会话入口没有覆盖（见 README「关联发现」） | 保留不动。是否补 AI 测试模式会话入口的行为随「关联发现」的取舍由人工决定 | 全文件随 `npm test` 覆盖，未单独实跑 |
| SC-05 / SC-06 测试分区一轮未结束时启动被拒后拷贝提示词 | `scripts/tests/ui/tasks/busy-round-copy-prompt-bug-20261206-002.test.mjs` / `testSC05…`、`testSC06…` | EXPECT-01（间接关联） | 断言的剪贴板内容来自启动被拒后的补偿拷贝（该路径已走会抛错通道，行为正确），断言「剪贴板 = `GET /api/test/prompt` 返回逐字相同」对本单修复后依然成立 | 保留不动 | 全文件随 `npm test` 覆盖，未单独实跑 |

核查范围：在 `scripts/tests` 里按按钮 id（`#testCopyPrompt`、`#testRecopy`）、函数名（`copyTestPrompt`、`fetchTestPrompt`）、接口路径（`/api/test/prompt`）和提示文字（「已复制调度提示词」「已复制提示词」）搜索，没有任何既有用例断言过「AI 测试分区复制按钮点击后的剪贴板内容」。所以本单不需要修改现有用例，全部是新增。

**没有覆盖的范围**：

- 「去新建会话」入口在 AI 测试模式下误报「当前面板暂无任务提示词」没有写用例：它与复制按钮同根因但现象不同、登记时未被报告，是否纳入本单修复待人工确认（README「问题现象 → 关联发现」）；确认后需另行登记用例。
- 剪贴板权限被拒时的「复制失败：请手动选中提示词文本复制」分支没有写用例：这是与修复无关的既有行为，修复后照旧保留，属护栏范围不登记。
- 英文界面下的表现没有单独写用例：本单不新增、不改动任何文案词条，界面文字由既有中英文同步机制（BUG-20260912-001）承担。

**运行命令**：

```bash
# 本单全部用例
node --test scripts/tests/ui/tasks/copy-test-prompt-bug-20261206-003.test.mjs
# 只跑登记的 3 条
node --test --test-name-pattern '^SC-0[1-3] ' scripts/tests/ui/tasks/copy-test-prompt-bug-20261206-003.test.mjs
# lint（以项目 eslint.config.mjs 为准，本轮实跑 0 错误 0 警告）
npx eslint scripts/tests/ui/tasks/copy-test-prompt-bug-20261206-003.test.mjs --max-warnings 0
```

**当前结果（2026-12-06 首次分析实跑，修复前）**：`node --test scripts/tests/ui/tasks/copy-test-prompt-bug-20261206-003.test.mjs` 3 条全部红灯，退出码 1，约 2.1 秒。红灯落点都是剪贴板断言（`ERR_ASSERTION`）：

- SC-01：`剪贴板不能是文字 undefined`——实际剪贴板内容就是 `undefined`，接口返回的提示词却很长很完整。
- SC-02：同上，运行中面板「重新复制」后剪贴板也是 `undefined`。
- SC-03：`取不到提示词时剪贴板原内容应保留`——预期预置的原内容，实际是 `undefined`（接口 503 也被写成了 `undefined`，且提示条说「已复制」）。

lint：`npx eslint … --max-warnings 0` 退出码 0（0 错误 0 警告）。

## 具体用例

### EXPECT-01 点「复制调度提示词」（或「重新复制」）后，剪贴板是完整的调度提示词

对应 README「预期行为 → EXPECT-01」。要验证的事：点按钮后剪贴板内容与 `GET /api/test/prompt` 返回的 `prompt` 逐字相同（和 AI 开发分区一致），永远不是文字 `undefined`；提示条为成功文案；按钮语义是「只复制、不开轮」，不产生启动请求、本轮状态与运行记录不变。

#### 正常流程

##### SC-01 还没开轮时点启动区的「复制调度提示词」

- **对应预期行为**：EXPECT-01。
- **前置数据**：两条「待测试」条目（开发已上报：`in-progress` 且有上报时间；非 Git 项目）；剪贴板预置原内容「点复制之前剪贴板里的原内容」并确认基线成立。
- **入口操作**：任务页 →「AI 测试」分区（启动区）→ 点「复制调度提示词」（`#testCopyPrompt`）。
- **预期**：
  1. 页面取回一次 `GET /api/test/prompt`（200），且只取这一次。
  2. 剪贴板内容与该接口返回的 `prompt` **逐字相同**；不是 `undefined`，不再是预置原内容。
  3. 提示条含「已复制调度提示词」，不含「复制失败」。
  4. 不开新一轮：无 `POST /api/test/create` 请求；不写 `runtime/test/loop.json`；不产生运行记录。
- **独立观测**：剪贴板经页面 `navigator.clipboard.readText()` 读取；预期提示词取 lite-server 请求账本里该次请求的回包 `prompt` 字段（不读页面内存、不用被测代码计算期望值）；文件与请求账本直接读内存文件系统 / 账本。
- **实际文件 / 方法**：

```code-ref-js
{"path":"scripts/tests/ui/tasks/copy-test-prompt-bug-20261206-003.test.mjs","method":"testSC01TestCopyPromptPutsPromptIntoClipboard"}
```

##### SC-02 一轮运行中，在提示词页签点「重新复制」

- **对应预期行为**：EXPECT-01（按钮变体：运行中提示词页签的「重新复制」）。
- **前置数据**：同 SC-01，并先点「开始」真实开出一轮（启动请求 200、提示条已说明复制成功、剪贴板写入落定后再重新预置原内容，避免与开轮自带的复制互相覆盖）。
- **入口操作**：运行中面板切到「提示词」页签 → 点「重新复制」（`#testRecopy`）。
- **预期**：
  1. 取回一次 `GET /api/test/prompt`（200），只取这一次。
  2. 剪贴板与返回的 `prompt` 逐字相同；不是 `undefined`，不再是预置原内容。
  3. 提示条含「已复制提示词」，不含「复制失败」。
  4. 不开第二轮：`POST /api/test/create` 仍只有开轮那一次；运行记录清单不变。
- **独立观测**：同 SC-01。
- **实际文件 / 方法**：

```code-ref-js
{"path":"scripts/tests/ui/tasks/copy-test-prompt-bug-20261206-003.test.mjs","method":"testSC02TestRecopyPutsPromptIntoClipboard"}
```

### EXPECT-02 取不到提示词时如实提示失败，不说「已复制」

对应 README「预期行为 → EXPECT-02」。要验证的事：接口失败时错误如实上抛并展示，不能把「已复制」说出口，剪贴板保持原样——修复后取提示词走与 AI 开发一致的会抛错通道，失败分支由 `catch` 承接。

#### 异常流程

##### SC-03 取不到提示词（接口 503）时点「复制调度提示词」

- **对应预期行为**：EXPECT-02。
- **前置数据**：同 SC-01；给 `GET /api/test/prompt` 注入传输层 503 故障，回包错误文案为「服务暂不可用（用例注入）」；剪贴板预置原内容并确认基线成立。
- **入口操作**：任务页 →「AI 测试」分区（启动区）→ 点「复制调度提示词」。
- **预期**：
  1. 剪贴板保留预置原内容：取不到提示词就不写剪贴板，更不能把 `undefined` 写进去。
  2. 提示条出现失败反馈：含服务端错误文案「服务暂不可用（用例注入）」，不含任何「已复制」字样。
  3. 不开新一轮：无 `POST /api/test/create` 请求。
- **独立观测**：剪贴板经 `navigator.clipboard.readText()` 读取；提示条文字从页面 `#toast` 读取（等提示条出现即复制管线走完再判定，避免时序误判）；启动请求计数取 lite-server 账本。传输层注入的取提示词请求不进服务端账本，故失败与否以提示条与剪贴板这两个独立观测面判定，不以账本计数判定。
- **实际文件 / 方法**：

```code-ref-js
{"path":"scripts/tests/ui/tasks/copy-test-prompt-bug-20261206-003.test.mjs","method":"testSC03TestPromptFetchFailureReportsFailure"}
```
