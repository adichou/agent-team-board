## 用例统计

分析轮登记 1 个回归用例（SC-01），归入 EXPECT-02；EXPECT-01 不新增用例。AI 测试轮（QA-dispatch-33）对照 EXPECT-02 并对 SC-01 做路径分支头脑风暴后，在本条目专属文件 scripts/tests/ui/tasks/cron-failure-message-variants-bug-20261205-005.test.mjs 新增 4 条用例（SC-02～SC-05），只增不改。当前合计真实行为用例 5 条，全部绿灯：业务修复（f_collectBlockScalar 按全部非空内容行最小缩进收集块标量）落地后，开发交回的两处用例笔误（SC-01 的 `assert.notMatch` API 名、SC-05 第 263 行正则缺 `m` 标志）已分别在返工分析轮修订，两文件实测通过（修订依据见各用例修订记录）。未覆盖范围：折叠式块标量 `>` / `>-`（现行 node --test 不输出这种写法，README 只点名 `|-`、`message: |-`，是否纳入规格待人工确认，已交回执问题，不写成用例）；发布前 main 全量测试共用同一解析，但提 Bug 入口不同，本单未补其块标量用例。

| 用例编号与名称 | 实际文件/方法 | 对应预期行为 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-BUG-20261205-005-01 失败记录保留原始断言信息 | scripts/tests/ui/tasks/cron-failure-message-bug-20261205-005.test.mjs · test_SC_BUG_20261205_005_01_失败记录保留原始断言信息 | EXPECT-02 | 新版 node --test `error: |-` 多行块标量：失败明细 message 与自动 Bug 正文「错误信息」必须含断言正文，当前实现只捕到 `|-` 占位符 | 新增——本单独立缺陷（登记记录丢断言信息），BUG-20261205-004 用例只覆盖界面文案，不覆盖登记记录；复检轮修订——第 147 行 `assert.notMatch` 改为 `assert.doesNotMatch`（Node assert 无 notMatch，API 名笔误致用例自崩，断言语义不变） | `node --test scripts/tests/ui/tasks/cron-failure-message-bug-20261205-005.test.mjs` |

| SC-BUG-20261205-005-02 块标量变体与 message 键都保留正文 | scripts/tests/ui/tasks/cron-failure-message-variants-bug-20261205-005.test.mjs · test_SC_BUG_20261205_005_02_块标量变体与message键都保留正文 | EXPECT-02 第 1、2 条 | `message: |`、`error: |+`、`error: |-` 三种写法各一条失败，块后分别是 `...`、尾随空行后接 `code:`、直接接汇总行；三条 message 都保留正文（中间空行保留、尾随空行不进正文），Bug 正文三条错误信息各带正文 | AI 测试新增——设计点名的 `|`、`|+` 变体与 `message:` 键此前无任何用例 | `node --test scripts/tests/ui/tasks/cron-failure-message-variants-bug-20261205-005.test.mjs` |
| SC-BUG-20261205-005-03 长块标量正文不因扫描窗口被截断 | scripts/tests/ui/tasks/cron-failure-message-variants-bug-20261205-005.test.mjs · test_SC_BUG_20261205_005_03_长块标量正文不因扫描窗口被截断 | EXPECT-02 第 1、2 条 | `error: |-` 块正文 60 行；message 保留全部 60 行到 `diff line 60`，Bug 正文错误信息带最后一行 | AI 测试新增——边界值：解析对失败块只逐行查看固定 40 行，需确认块收集不受该窗口影响 | `node --test scripts/tests/ui/tasks/cron-failure-message-variants-bug-20261205-005.test.mjs` |
| SC-BUG-20261205-005-04 空块体不留下标记也不编造内容 | scripts/tests/ui/tasks/cron-failure-message-variants-bug-20261205-005.test.mjs · test_SC_BUG_20261205_005_04_空块体不留下标记也不编造内容 | EXPECT-02 第 3 条护栏 | `error: |-` 后没有任何缩进内容行；message 为空串而非 `|-`，Bug 照常登记用例名且不出现 `|-` | AI 测试新增——空值分支：块体为空时不编造内容 | `node --test scripts/tests/ui/tasks/cron-failure-message-variants-bug-20261205-005.test.mjs` |
| SC-BUG-20261205-005-05 块内首行多缩进时后续行不丢失 | scripts/tests/ui/tasks/cron-failure-message-variants-bug-20261205-005.test.mjs · test_SC_BUG_20261205_005_05_块内首行多缩进时后续行不丢失 | EXPECT-02 第 1、2 条 | 块内首行缩进 6 格、次行缩进 4 格；message 两行都完整保留（首行额外缩进原样保留，次行不被切掉行首字符），Bug 正文同 | AI 测试新增——外部文本任意性分支；登记轮红灯：次行被按首行缩进切片，变成 `EVEN 次行`（行首字符被切掉）；返工分析轮修订——第 263 行正则补 `m` 标志（用例笔误，非规格变化，详见该用例修订记录），实测转绿 | `node --test scripts/tests/ui/tasks/cron-failure-message-variants-bug-20261205-005.test.mjs` |

- EXPECT-01（界面缺陷）：与 BUG-20261205-004 已登记的 SC-SITE-I18N-01（scripts/tests/ui/site/site-i18n.test.mjs · test_SC_SITE_I18N_01_顶栏切换往返）同范围。人工已确认本单作为 004 的补充证据处理，为避免重复登记同范围用例，本单不再登记；验收走 004 的用例。
- 护栏（不登记）：单行 `error: '…'` 形态与 `location:` 字段解析由既有用例守护（scripts/tests/ui/tasks/cron-failure-attribution-bug-20261201-008.test.mjs 的 SC-B8-10），本轮要求其保持通过；失败块无错误信息字段时不编造内容的行为同由该文件装配形态覆盖。

入口与装配（ui 分区）：经 litenvi-node `i_openBoard` 启动看板服务（bin 声明 `atb` → bin/atb，启动命令 `atb serve`），浏览器进入 `http://127.0.0.1:{port}/?project=…` 首页；helper 链为 scripts/tests/lib/lite-board.mjs（i_openBoard → f_ensureServer/f_liteBrowser）。命令边界：npm 用户命令替身（lite-cmd-mgr）返回受控 TAP 与退出码，不替换解析、归属、提 Bug 逻辑；重跑经 node 命令替身截获 `--test` 调用；时钟边界经 node:module register hook 向 scripts/lib/cron-tasks.mjs 注入 lite-timer 遮蔽绑定，ATB_CRON_TICK_MS=100 加速到期检查。观测面：runtime/cron/runs.json 账本与 data/bugs/ 自动 Bug README 经 lite 文件卷独立读取。

## 具体用例

### EXPECT-02 定时测试失败记录保留原始断言信息

#### 正常流程

##### SC-BUG-20261205-005-01 失败记录保留原始断言信息

对应预期行为：EXPECT-02 第 1、2 条。前置数据：无种子条目；npm 替身退出码 1，返回现行 node --test 真实形态的失败 TAP（`not ok … SC-SITE-I18N-01 顶栏切换往返`，失败块错误信息为 `error: |-` 加缩进断言行，差异行 `'等待中 1' !== '待接受 1'`）；重跑替身两轮返回同一形态 TAP。真实入口操作：页面启动后经接口创建定时任务，模拟时钟推进到期，触发全量测试与两轮重跑。明确预期：运行按失败落账；失败明细含该用例，message 包含「Expected values to be strictly equal:」与 `'等待中 1' !== '待接受 1'`；自动登记 1 条 Bug，README「错误信息」行同样含断言正文且不出现 `|-` 占位。当前实现在 message 断言处红灯（实际只捕到 `|-`），与本单真实登记（cr-mxaieyw7-dc9i）现象一致。

修订记录（开发交回分析，run-20261206-808）：业务修复（scripts/lib/cron-tasks.mjs 新增 f_collectBlockScalar 收集块标量）已实证有效——用例 139～146 行断言全过，自动 Bug README 含断言正文且无 `|-` 占位；唯一剩余红灯是用例自身笔误：第 147 行调用的 `assert.notMatch` 不是 Node assert API（Node v22 实测 `require('node:assert/strict').notMatch` 为 undefined，负向正则断言只有 `match` / `doesNotMatch`，项目既有写法为 `doesNotMatch`），抛 TypeError 用例自崩。修订：该行 API 名改为 `assert.doesNotMatch`，正则与消息参数不变，断言语义（README 不得出现「错误信息：|-」占位）完全不变；分析阶段红灯停在 139 行，未执行到 147 行，故此前未暴露。

```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-failure-message-bug-20261205-005.test.mjs", "method": "test_SC_BUG_20261205_005_01_失败记录保留原始断言信息"}
```

##### SC-BUG-20261205-005-02 块标量变体与 message 键都保留正文

对应预期行为：EXPECT-02 第 1、2 条。前置数据与装配：无种子条目；npm 替身退出码 1，TAP 含三条失败（分属三个测试文件），分别写成 `message: |`（块后直接是 `...`）、`error: |+`（正文中间有空行、块末尾有空行后接 `code:`）、`error: |-`（块后直接是汇总行）；重跑替身两轮返回同一形态。操作：创建定时任务，时钟推进到期触发。明确预期：三条失败都登记且 message 分别为「A 第一行 / A 第二行」「B 第一行 / 空行 / B 第三行」「C 第一行 / C 第二行」；三个文件各重跑两轮（共 6 次）；自动提 1 条 Bug，正文三条「错误信息」各带正文，不出现只剩块标记的错误信息。本轮执行：绿。

```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-failure-message-variants-bug-20261205-005.test.mjs", "method": "test_SC_BUG_20261205_005_02_块标量变体与message键都保留正文"}
```

##### SC-BUG-20261205-005-03 长块标量正文不因扫描窗口被截断

对应预期行为：EXPECT-02 第 1、2 条。输入：`error: |-` 块正文 60 行（`diff line 01`～`diff line 60`），其余同 SC-01 装配。明确预期：message 恰好 60 行、含最后一行 `diff line 60`，Bug 正文错误信息带最后一行——解析对失败块只逐行查看 40 行，长断言的差异结论常在块尾，不得被窗口截断。本轮执行：绿。

```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-failure-message-variants-bug-20261205-005.test.mjs", "method": "test_SC_BUG_20261205_005_03_长块标量正文不因扫描窗口被截断"}
```

##### SC-BUG-20261205-005-04 空块体不留下标记也不编造内容

对应预期行为：EXPECT-02 第 3 条护栏。输入：`error: |-` 的下一行直接是 `code:` 字段（块体为空）。明确预期：message 为空字符串而不是标记 `|-`（不编造内容）；自动 Bug 照常登记该用例名，正文不出现 `|-`。本轮执行：绿。附观察：此时 Bug 正文「错误信息：」后为空，而发布前 main 全量测试同位置写「（未提供）」，两种入口文案不一致，已在回执问题里如实报告。

```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-failure-message-variants-bug-20261205-005.test.mjs", "method": "test_SC_BUG_20261205_005_04_空块体不留下标记也不编造内容"}
```

##### SC-BUG-20261205-005-05 块内首行多缩进时后续行不丢失

对应预期行为：EXPECT-02 第 1、2 条。输入：块内首行缩进 6 格（`      UNEVEN 首行`）、次行缩进 4 格（`    UNEVEN 次行`）——错误文本首行自带前导空格时 node --test 就按这种形态原样输出。明确预期：message 两行都完整（首行额外缩进原样保留；次行不得因缩进少于首行而被切掉行首字符或整行丢失），Bug 正文错误信息同。登记轮执行：红灯——实际 message 为 `UNEVEN 首行\nEVEN 次行`，次行行首的 `U` 被切掉：块收集按首个非空行的缩进切片，后续缩进更少的行会被多切；缩进再少 2 格时整行变空并被当尾随空行丢弃。需人工确认是否在本单修复范围内。

修订记录（开发交回分析，run-20261206-193541-2dc2）：业务修复已实证有效——scripts/lib/cron-tasks.mjs 的 f_collectBlockScalar 改为按全部非空内容行的最小缩进收集块标量（两遍扫描），本用例 message 实测两行完整、首行额外缩进原样保留，第 262、264 行断言均过；登记轮「需人工确认」的范围问题已由开发按本单范围完成修复。唯一剩余红灯是用例自身笔误：第 263 行正则 `/^ *UNEVEN 首行$/` 缺 `m` 标志——JS 正则无 `m` 时 `$` 只匹配串尾，而第 262 行已断言 message 恰为两行，两条断言对任何实现都不可能同时成立；同一 message 加 `m` 即匹配。修订：该行正则补 `m` 标志，断言语义不变（首行额外缩进原样保留、次行完整），不放宽、不删改任何断言，未改业务源码与 README 规格；并已核查本文件其余正则断言无同类「`^…$` 配多行字符串」笔误（第 264 行 `$` 锚定串尾属有意为之，次行正是末行）。修订后实测：`node --test scripts/tests/ui/tasks/cron-failure-message-variants-bug-20261205-005.test.mjs` 4 条全绿（退出码 0）；`npx eslint scripts/tests/ui/tasks/cron-failure-message-variants-bug-20261205-005.test.mjs` 0 错 0 警（退出码 0）；SC-01 所在文件 `node --test scripts/tests/ui/tasks/cron-failure-message-bug-20261205-005.test.mjs` 亦通过（退出码 0），全单 5 条用例绿灯。

```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-failure-message-variants-bug-20261205-005.test.mjs", "method": "test_SC_BUG_20261205_005_05_块内首行多缩进时后续行不丢失"}
```
