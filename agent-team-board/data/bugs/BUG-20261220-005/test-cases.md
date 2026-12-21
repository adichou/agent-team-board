# 用例 — BUG-20261220-005 npm 两步验证「网页验证」点击后没有可见反馈

## 用例统计

- **总数**：4 条红灯用例（SC-01～SC-04），全部为本单新行为的有效断言红灯，无占位、无跳过；2026-12-21 分析（run-20261221-213722-8c03）实测 4/4 红。
- **对应预期行为**：EXPECT-01 → SC-01；EXPECT-02 → SC-02；EXPECT-03 → SC-03；EXPECT-04 → SC-04（每项预期恰好一条用例）。
- **文件与方法**：全部在 `scripts/tests/ui/build/release-webauth-feedback-bug-20261220-005.test.mjs`——`testWebAuthClickShowsImmediateFeedback`（SC-01）、`testWebAuthPanelShowsProminentOpenEntry`（SC-02）、`testWebAuthWaitingShowsElapsedWithStartTime`（SC-03）、`testWebAuthTimeoutMessageExplainsRealCause`（SC-04）。
- **分区 / 入口 / helper 链**：测试放 ui 分区（`scripts/tests/ui/build/`）。入口为真实链路：`i_openBuild`（lib/lite-build-util.mjs）→ `i_openBoard`（lib/lite-board.mjs，spawn atb serve + 共享浏览器打开真实页面 `#buildView`），SC-04 另经同一夹具的 `f.environment.http.request` 直击发布接口。helper 仅做装配与观测（publish-remote 测试远端、lite-cmd-mgr 命令打桩 npm/script），业务断言都在用例内。
- **执行命令**：`node --test scripts/tests/ui/build/release-webauth-feedback-bug-20261220-005.test.mjs`；lint：`./node_modules/.bin/eslint scripts/tests/ui/build/release-webauth-feedback-bug-20261220-005.test.mjs --max-warnings 0`（通过，全仓 `npm run lint` 亦通过）。
- **当前红绿结果**：4 条全部红灯（断言红灯，非装配失败）：SC-01 在 2 秒反馈窗口内无任何信号；SC-02 等待 20 秒面板仍不出现「打开验证页」入口；SC-03 等待 20 秒面板无时长文案；SC-04 失败信息为「网页验证未完成：npm error code E404；npm error 404 Not Found」，无真实原因与指引。SC-04 同轮实测报错原文：`失败信息应点名验证链接，实得：网页验证未完成：npm error code E404；npm error 404 Not Found`。
- **用例影响（既有用例核查，无受影响用例）**：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| 无 | `scripts/tests/` 全量检索「网页验证未完成」「验证等待超时」文案断言，无命中 | EXPECT-04 改失败兜底文案 | 既有用例没有对该兜底文案的断言，不破坏 | 不修改（核查范围：scripts/tests/ 全目录） | `grep -rn "网页验证未完成\|验证等待超时" scripts/tests/`（2026-12-21 实测无命中） |
| BUG-20261221-004 SC-1/SC-2 | `release-webauth-autopen-bug-20261221-004.test.mjs` | 本单不动「自动打开浏览器 / openFailed 标记」行为 | 断言对象（open 调用次数、otp.openFailed）与文案均不在本单改动面 | 保留不动（护栏） | 同上检索 + 通读确认 |
| REQ-20261215-004 SC-WEB-01 | `release-publish-auth-req-20261215-004.test.mjs` | 本单不动「script 启动失败」分支文案 | 断言「无法启动终端包装命令 script」属另一分流 | 保留不动（护栏） | 同上检索 + 通读确认 |

## 场景登记

- SCEN-01 失败面板直接点击「网页验证」发起等待（对应：EXPECT-01 SC-01）
- SCEN-02 点击后不刷新页面，等待面板随页面轮询更新呈现验证网址与入口（对应：EXPECT-02 SC-02）
- SCEN-03 等待期时长展示及其数据源（otp 发起时间；页面刷新 / 重进后连续计算）（对应：EXPECT-03 SC-03；刷新后的界面呈现留人工按 ui-demo.html 验收）
- SCEN-04 链接已交出、npm 因链接过期以 E404 退出的失败出口（对应：EXPECT-04 SC-04）
- SCEN-05 自动打开浏览器失败（openFailed）时的手动打开提示（处置：UC-01）
- SCEN-06 npm 未交出网址（账号仅支持验证码）的回退文案（处置：UC-02）
- SCEN-07 用户点「取消等待」终止等待（处置：UC-03）
- SCEN-08 看板等待上限超时（npmWebAuthTimeoutMs）的失败出口（处置：UC-04）

## 具体用例

### EXPECT-01 点击「网页验证」后立即给出进行中反馈

#### 正常流程

##### SC-01 点击网页验证后立即出现进行中反馈

- 对应预期行为：EXPECT-01（点击后 1 个渲染周期内出现按钮禁用/加载态，或含「已发起网页验证」/「正在获取验证网址」的状态提示）。
- 前置数据：发布运行以 EOTP 失败、publish 步带 otpRequired，失败面板出现「网页验证」按钮（夹具：package.json 配置 npm 仓库 + 发布文档与版本计划种子，npm publish 恒回 EOTP）。
- 真实入口操作：页面打开构建模块 → 版本详情 → 发布页签 → 点「发布」等失败面板出现 → 点击「网页验证」。
- 明确预期：2 秒观察窗口内按钮禁用，或页面文本出现「已发起网页验证」/「正在获取验证网址」。
- 独立观测：页面按钮禁用态与 `#buildView` 可见文本（随后运行收尾为 succeeded，证明等待链路本身完好）。
- 实际文件/方法：`scripts/tests/ui/build/release-webauth-feedback-bug-20261220-005.test.mjs` → `testWebAuthClickShowsImmediateFeedback`。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-webauth-feedback-bug-20261220-005.test.mjs",
  "method": "testWebAuthClickShowsImmediateFeedback"
}
```

### EXPECT-02 验证网址出现时醒目提示并提供「打开验证页」入口与时效、手动说明

#### 正常流程

##### SC-02 验证网址出现后面板醒目提示并提供打开验证页入口与说明

- 对应预期行为：EXPECT-02（无需手动刷新；网址出现后面板约一个轮询周期内呈现「打开验证页」链接入口——href 为验证网址、新标签打开——并含手动打开说明与时效说明）。
- 前置数据：同 SC-01 夹具；script 用户命令交出真实形状授权网址（notice 噪声在前、授权提示在后）后等待 12 秒再以退出 0 收尾。
- 真实入口操作：页面点击「网页验证」，等待面板呈现「打开验证页」入口后逐项核对。
- 明确预期：20 秒内面板出现「打开验证页」入口；该链接 href 等于验证网址、`target="_blank"`；页面含「手动打开」/「在浏览器打开」说明；页面含「有效」+ 分钟数的时效说明。
- 独立观测：链接的 href / target 属性与 `#buildView` 可见文本（不真实导航外网，导航留人工按 ui-demo.html 验收）。
- 实际文件/方法：同文件 → `testWebAuthPanelShowsProminentOpenEntry`。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-webauth-feedback-bug-20261220-005.test.mjs",
  "method": "testWebAuthPanelShowsProminentOpenEntry"
}
```

### EXPECT-03 等待期间显示已等待时长，刷新或重新进入后仍正确

#### 正常流程

##### SC-03 等待期间显示已等待时长且otp状态带发起时间

- 对应预期行为：EXPECT-03（面板显示「已等待 N 秒」或「剩余 N 秒」；运行详情 otp 状态带可解析的发起时间——刷新 / 重进后时长连续计算的数据前提）。
- 前置数据：同 SC-02 夹具。
- 真实入口操作：页面点击「网页验证」；面板出现时长文案后读运行详情接口核对 otp。
- 明确预期：面板出现时长文案（20 秒内）；otp 状态带 `startedAt` 且 `Date.parse` 可解析。
- 独立观测：`#buildView` 可见文本 + 运行详情接口 `run.otp`（页面刷新后的时长连续性由 startedAt 数据面保证，界面呈现留人工验收）。
- 实际文件/方法：同文件 → `testWebAuthWaitingShowsElapsedWithStartTime`。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-webauth-feedback-bug-20261220-005.test.mjs",
  "method": "testWebAuthWaitingShowsElapsedWithStartTime"
}
```

### EXPECT-04 验证未完成的失败信息说明真实原因并给出重试指引

#### 正常流程

##### SC-04 链接过期退出的失败信息说明真实原因并给出指引

- 对应预期行为：EXPECT-04（失败信息含「验证链接」与「有效期内」语义，并含「重试」与「验证码」指引；npm 的 E404 可作详情保留但不得作为主要信息）。
- 前置数据：同 SC-01 夹具；script 交出授权网址后约 1 秒以真实形状的 E404（npm 轮询 `/-/v1/done` 404）退出 1。
- 真实入口操作：发布接口发起网页验证（`POST /api/build-publish/run/:id/web-auth`），等运行收尾。
- 明确预期：运行失败收尾且 `error.kind` 为 `web-auth`；失败信息含「验证链接」「有效期内」「重试」「验证码」。
- 独立观测：运行详情返回的 `run.error`（同 run.json 落盘事实）。
- 实际文件/方法：同文件 → `testWebAuthTimeoutMessageExplainsRealCause`。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-webauth-feedback-bug-20261220-005.test.mjs",
  "method": "testWebAuthTimeoutMessageExplainsRealCause"
}
```

## 未覆盖范围

- **UC-01 自动打开失败（openFailed）的手动打开提示**：BUG-20261221-004 已有用例覆盖（`release-webauth-autopen-bug-20261221-004.test.mjs` SC-2），属护栏不登记；本单 EXPECT-02 只要求面板始终含手动打开语义说明（结论：不处理——既有用例已覆盖该提示行为，本单由 SC-02 断言面板始终含手动打开说明承接）。
- **UC-02 npm 未交出网址（账号仅支持验证码）回退文案**：既有用例覆盖（`release-publish-auth-req-20261215-004.test.mjs` SC-WEB-01 及 REQ-20261210-005 既有用例），本单不动该分支文案（结论：不处理——该分支文案与断言维持现状，无本单新行为）。
- **UC-03 用户取消等待**：「取消等待」与「网页验证已取消」行为不变，无本单新行为，不设用例（结论：不处理——取消链路与文案维持现状，不在四个 EXPECT 范围内）。
- **UC-04 看板等待上限超时**：现有文案「验证等待超时：可重试网页验证或改用验证码方式」已合格（README EXPECT-04 注明不在范围），不重复登记（结论：不处理——现有文案已满足「真实原因 + 指引」要求，无缺口）。
- **UC-05 「打开验证页」的真实导航**：页面用例只断言 href / target / 可点击名称，不真实导航外网（避免用例触网）（结论：不处理——真实打开效果由 BUG-20261221-004 的服务端自动打开用例与人工按 ui-demo.html 验收承接）。
