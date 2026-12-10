# 测试用例 — BUG-20261206-002 同一轮还没结束时，提示后直接拷贝提示词

先说结论：本单一共登记 **7 条新行为用例**，首次分析时在修复前全部红灯（断言失败）。之后开发已完成修复，本单因 SC-02 有一句断言写错而第二次交回分析；本轮只修订 SC-02 这一句，现在 7 条加 1 条护栏用例全部通过（见下方「当前结果」）。另有一条护栏用例（队列已空时不拷贝）保护现有行为，现在就是绿灯，不登记。

## 用例统计

| 项 | 数字 | 说明 |
| --- | --- | --- |
| 登记用例总数 | 7 | 全部是真实行为用例，没有占位、没有跳过 |
| EXPECT-01 开发：提示后拷贝 | 2 | SC-01、SC-02 |
| EXPECT-02 开发：拷贝失败的反馈 | 2 | SC-03、SC-04 |
| EXPECT-03 测试：提示后拷贝 | 2 | SC-05、SC-06 |
| EXPECT-04 测试：拷贝失败的反馈 | 1 | SC-07 |
| 护栏用例（不登记） | 1 | SC-08 队列已空被拒绝时不拷贝，现状已绿 |

**第二次分析改了什么（2026-12-06）**：只改 SC-02 的一句前置断言，规格和其他用例都没动。原因是需求页的 AI 开发快捷入口已被 BUG-20261206-001 改成纯图标按钮——按钮里没有文字，名称只放在读屏用的 `aria-label`（给读屏软件念的按钮名称）上，所以原来核对按钮文字「▶ AI 开发」的那一句永远过不了，把后面真正要验证的拷贝行为挡住了。
| 测试文件 | 1 | `scripts/tests/ui/tasks/busy-round-copy-prompt-bug-20261206-002.test.mjs` |

**测试怎么跑**：全部用例都从真实页面操作（任务页按钮、需求页快捷入口），前后端是生产代码，经项目已有的 lite 测试装配启动（`i_openBoard`，入口是 `atb serve` + 浏览器打开首页）。测试只控制两个环境边界：浏览器剪贴板（预置原内容、令写入失败）和 HTTP（给提示词接口注入 503）。

**断言怎么判**：新行为的判定用 `node:assert`，保证红灯是断言失败；等待用 `expect.poll`。等待函数到时只返回 false，结论由调用方的断言给出。

**用例影响（核查了哪些现有用例）**：

| 用例编号与名称 | 实际文件 / 方法 | 对应预期行为 | 受影响的输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-02 开发一轮未结束时需求页快捷入口提示后直接拷贝本轮提示词 | `scripts/tests/ui/tasks/busy-round-copy-prompt-bug-20261206-002.test.mjs` / `testSC02DevLaneQuickEntryBusyCopiesRoundPrompt` | EXPECT-01 | 预期行为不变。变的是入口按钮的形态：文字「▶ AI 开发」改成只有图标加读屏名称「AI 开发」 | **修改**：把「按钮文字应是 ▶ AI 开发」改成「按钮读屏名称应是 AI 开发」。原断言依赖已被 BUG-20261206-001 取代的旧界面，与本单修复无关；拷贝、提示、不开新一轮三段断言原样保留 | `node --test --test-name-pattern '^SC-02 ' scripts/tests/ui/tasks/busy-round-copy-prompt-bug-20261206-002.test.mjs`（本轮实跑：通过） |
| 8.4 已有运行时再点开始提示同一时间只有一轮执行 | `scripts/tests/ui/tasks/test-loop-panel-req-20260908-024.test.mjs` / `test_8_4_已有运行时再点开始提示同一时间只有一轮执行` | EXPECT-03 | 断言的是「提示出现 + 不开第二轮」，没有断言剪贴板；本单保留这两点，只新增拷贝 | 保留。现有断言与修复后行为一致，无需修改 | `node --test --test-name-pattern '^8\.4 ' scripts/tests/ui/tasks/test-loop-panel-req-20260908-024.test.mjs`（本轮实跑：通过） |
| SC-26 已有一轮在运行时重复启动被拒绝 | `scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs` / `test_SC_26_已有一轮在运行时重复启动被拒绝` | EXPECT-01 | 断言的是「400 + 提示 + 起点不变 + 不产生运行记录」，没有断言剪贴板 | 保留。理由同上 | `node --test --test-name-pattern '^SC-26 ' scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs`（本轮实跑：通过） |

核查范围：在 `scripts/tests` 里按提示文字「同一时间只有一轮执行」「尚未结束」和接口路径 `/api/batch/create`、`/api/test/create` 搜索，只有这两条用例覆盖「一轮未结束时再启动」的场景。没有用例断言过「被拒绝时剪贴板不变」，所以首次分析没有修改任何现有用例；第二轮只修订了上表第一条（本单自己的 SC-02）。

**没有覆盖的范围**：

- AI 开发记录行「重试」走的单条重建入口没有单独写用例：它和任务页「开始」调用的是同一个启动函数（`createBatchAndCopy`），SC-01 已覆盖该函数的行为。
- 英文界面下的提示文字没有写用例：新增文案的英文词条由开发在 `scripts/web/i18n.js` 登记，属于开发收口时的中英文同步检查。
- 在途运行（子代理已领取、未交回执）这一种「一轮未结束」没有单独写用例：被拒绝的原因文字与「本轮已开始」相同，前端处理路径也相同。

**运行命令**：

```bash
# 本单全部用例（含护栏）
node --test scripts/tests/ui/tasks/busy-round-copy-prompt-bug-20261206-002.test.mjs
# 只跑登记的 7 条
node --test --test-name-pattern '^SC-0[1-7] ' scripts/tests/ui/tasks/busy-round-copy-prompt-bug-20261206-002.test.mjs
# lint（以项目 eslint.config.mjs 为准，本轮实跑 0 错误 0 警告）
npx eslint scripts/tests/ui/tasks/busy-round-copy-prompt-bug-20261206-002.test.mjs --max-warnings 0
```

**当前结果（2026-12-06 第二次分析实跑，工作区内已含开发修复）**：`node --test scripts/tests/ui/tasks/busy-round-copy-prompt-bug-20261206-002.test.mjs` 8 条全部通过（SC-01 至 SC-07 加护栏 SC-08），退出码 0，约 4 秒；lint 0 错误 0 警告；上表两条既有用例各 1 条通过。

**首次分析时的结果**：修复前登记的 7 条全部红灯，失败原因都是 `ERR_ASSERTION`，退出码 1；护栏用例 SC-08 绿灯。其中 SC-02 的红灯来自那句写错的按钮文字断言，不是缺少拷贝——所以它当时并没有真正验证到拷贝行为，要靠修复后的通过结果才算数。

## 具体用例

### EXPECT-01 AI 开发：一轮未结束时启动被拒，提示后直接拷贝本轮提示词

对应 README「预期行为 → EXPECT-01」。要验证的事：一轮没结束时点启动入口，被拒绝的原因照常提示，同时剪贴板里是本轮的调度提示词，而且没有开出新一轮。

#### 正常流程

##### SC-01 开发一轮未结束时点开始提示后直接拷贝本轮提示词

- **前置数据**：一条「已计划」条目；`runtime/dispatch/loop.json` 写了 `startedAt`（表示本轮已开始、还没结束）。先往剪贴板写一句「点开始之前剪贴板里的原内容」并确认基线成立。
- **入口操作**：任务页 →「AI 开发」分区 → 点面板上的「开始」。
- **输入**：同前置。
- **预期**：
  1. 启动请求 `POST /api/batch/create` 返回 400，原因含「已有进行中的任务：同一时间只有一轮执行」。
  2. 之后页面取回一次 `GET /api/batch/prompt`（200）；剪贴板内容与该接口返回的 `prompt` 逐字相同，且不再是预置的原内容。
  3. 提示条同时含被拒绝原因和「已复制本轮提示词」。
  4. `loop.json` 逐字不变；运行记录目录清单不变；条目状态仍是 `planned`。
- **独立观测**：剪贴板经页面 `navigator.clipboard.readText()` 读取；HTTP 请求与响应取自 lite-server 的请求账本；文件内容直接读内存文件系统。
- **实际文件 / 方法**：

```code-ref-js
{"path":"scripts/tests/ui/tasks/busy-round-copy-prompt-bug-20261206-002.test.mjs","method":"testSC01DevStartBusyCopiesRoundPrompt"}
```

##### SC-02 开发一轮未结束时需求页快捷入口提示后直接拷贝本轮提示词

- **前置数据**：同 SC-01。
- **入口操作**：需求页 → 切到「已计划」档 → 点左下角的 AI 开发快捷按钮（需求页的就地启动入口，不切视图）。自 BUG-20261206-001 起这个按钮只显示图标，读屏名称是「AI 开发」；用例先核对读屏名称确认点的是这个按钮。
- **预期**：启动请求 400；取回一次 `GET /api/batch/prompt` 且剪贴板与其返回逐字相同；提示条含原因和「已复制本轮提示词」；`loop.json` 不变、不产生运行记录。
- **实际文件 / 方法**：

```code-ref-js
{"path":"scripts/tests/ui/tasks/busy-round-copy-prompt-bug-20261206-002.test.mjs","method":"testSC02DevLaneQuickEntryBusyCopiesRoundPrompt"}
```

#### 异常流程

（异常流程的 SC-03、SC-04 归在 EXPECT-02 下。）

### EXPECT-02 AI 开发：拷贝不出来时仍要说清楚原因和补救办法

对应 README「预期行为 → EXPECT-02」。要验证的事：拷贝这一步失败时，被拒绝的原因不能丢，也不能谎称「已复制」。

#### 正常流程

（本组没有正常流程用例：正常拷贝见 EXPECT-01。）

#### 异常流程

##### SC-03 开发复制失败时保留原因提示并指引手动复制

- **前置数据**：同 SC-01；预置剪贴板原内容后，把页面的 `navigator.clipboard.writeText` 换成抛出「权限被拒」的实现（环境边界）。
- **入口操作**：任务页「AI 开发」分区点「开始」。
- **预期**：
  1. 启动请求仍返回 400。
  2. 提示条同时含被拒绝原因、「复制失败」、「手动复制」，顺序为先说原因再说复制失败再给手动复制指引；不含「已复制本轮提示词」。
  3. 剪贴板仍是预置的原内容。
  4. `loop.json` 不变、不产生运行记录。
- **清理**：用例结束时恢复剪贴板原实现。
- **实际文件 / 方法**：

```code-ref-js
{"path":"scripts/tests/ui/tasks/busy-round-copy-prompt-bug-20261206-002.test.mjs","method":"testSC03DevClipboardFailureKeepsHintAndGuidesManualCopy"}
```

##### SC-04 开发取提示词失败时保留原因提示并说明获取失败

- **前置数据**：同 SC-01；预置剪贴板原内容后，给 `GET /api/batch/prompt` 注入 503（`服务暂不可用（用例注入）`）。
- **入口操作**：任务页「AI 开发」分区点「开始」。
- **预期**：
  1. 启动请求仍返回 400。
  2. 提示条同时含被拒绝原因，以及「提示词……失败」字样（如「提示词获取失败」）；不含「已复制本轮提示词」。
  3. 剪贴板仍是预置的原内容。
  4. `loop.json` 不变、不产生运行记录。
- **清理**：用例结束时移除注入的故障。
- **实际文件 / 方法**：

```code-ref-js
{"path":"scripts/tests/ui/tasks/busy-round-copy-prompt-bug-20261206-002.test.mjs","method":"testSC04DevPromptFetchFailureKeepsHintAndReportsFailure"}
```

### EXPECT-03 AI 测试：一轮未结束时启动被拒，提示后直接拷贝本轮提示词

对应 README「预期行为 → EXPECT-03」。要验证的事：和 EXPECT-01 相同，只是换成 AI 测试分区，提示词来自 `GET /api/test/prompt`。

#### 正常流程

##### SC-05 测试一轮未结束时点开始提示后直接拷贝本轮提示词

- **前置数据**：两条「待测试」条目（已上报），非 Git 项目。先真实点一次「开始」开出一轮（请求 200），使「本轮已开始、未被领取」成立；再把剪贴板换成预置的原内容。
- **入口操作**：任务页「AI 测试」分区 → 再点「开始」。
- **预期**：
  1. 启动请求 `POST /api/test/create` 返回 400，原因含「已有进行中的任务：同一时间只有一轮执行」。
  2. 取回一次 `GET /api/test/prompt`（200）；剪贴板与其返回的 `prompt` 逐字相同，且不再是预置的原内容。
  3. 提示条含被拒绝原因和「已复制本轮提示词」。
  4. `runtime/test/loop.json` 逐字不变；运行记录目录清单不变；两条目状态仍是 `in-progress`。
- **说明**：第一次「开始」本身也会复制提示词，所以第二次点击前必须把剪贴板换掉，否则分不清是不是新拷贝的。
- **实际文件 / 方法**：

```code-ref-js
{"path":"scripts/tests/ui/tasks/busy-round-copy-prompt-bug-20261206-002.test.mjs","method":"testSC05TestStartBusyCopiesRoundPrompt"}
```

##### SC-06 测试一轮未结束时按条目发起提示后直接拷贝本轮提示词

- **前置数据**：同 SC-05（一轮已开始）。
- **入口操作**：在「AI 测试」分区切到「队列」页签，点第一条待测试条目行上的「按条目发起」。
- **预期**：
  1. 启动请求 400，原因同一时间只有一轮执行。
  2. 取回一次 `GET /api/test/prompt`；剪贴板与其返回逐字相同（指定条目的轮没开出来，拷贝的是本轮通用提示词，不是带条目编号的那份）。
  3. 提示条含被拒绝原因和「已复制本轮提示词」。
  4. `loop.json` 不变（没有被改成指定条目的轮）、不产生运行记录。
- **实际文件 / 方法**：

```code-ref-js
{"path":"scripts/tests/ui/tasks/busy-round-copy-prompt-bug-20261206-002.test.mjs","method":"testSC06TestItemStartBusyCopiesRoundPrompt"}
```

#### 异常流程

（异常流程的 SC-07 归在 EXPECT-04 下。）

### EXPECT-04 AI 测试：拷贝不出来时仍要说清楚；其他原因被拒绝时不拷贝

对应 README「预期行为 → EXPECT-04」。要验证的事：拷贝失败时反馈要诚实；不是「同一轮未结束」的拒绝不触发拷贝。

#### 正常流程

（本组没有正常流程用例：正常拷贝见 EXPECT-03；「队列已空不拷贝」是护栏，现状已绿，按规则不写进条目用例，见上方统计。）

#### 异常流程

##### SC-07 测试复制失败时保留原因提示并指引手动复制

- **前置数据**：同 SC-05（一轮已开始，剪贴板是预置的原内容）；把页面的剪贴板写入换成抛「权限被拒」。
- **入口操作**：任务页「AI 测试」分区点「开始」。
- **预期**：
  1. 启动请求仍返回 400。
  2. 提示条同时含被拒绝原因、「复制失败」、「手动复制」；不含「已复制本轮提示词」。
  3. 剪贴板仍是预置的原内容。
  4. `loop.json` 不变、不产生运行记录。
- **清理**：用例结束时恢复剪贴板原实现。
- **实际文件 / 方法**：

```code-ref-js
{"path":"scripts/tests/ui/tasks/busy-round-copy-prompt-bug-20261206-002.test.mjs","method":"testSC07TestClipboardFailureKeepsHintAndGuidesManualCopy"}
```
