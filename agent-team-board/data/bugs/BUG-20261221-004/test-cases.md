# 用例 — BUG-20261221-004 发布到 npm 的「网页验证」不会自动打开浏览器

## 用例统计

- 总数：2 例，全部为本单新行为的红灯用例（修复实现开始前有效红灯；引用解析、lint 与红灯由 `refine done` 核验，红灯点见下方「当前结果」）。
- 按预期行为分布（EXPECT 编号见条目 README「期望行为」）：
  - EXPECT-01（解析到链接即自动打开）与 EXPECT-02（只打开一次、轮询不重复）：SC-1，共 1 例（EXPECT-02 由 SC-1 承接——该例同时断言恰一次与多查三次后次数不变，跨条目只计一次）。
  - EXPECT-04（打开失败不阻断发布、otp 状态带打开失败标记）：SC-2，共 1 例。
  - EXPECT-03（链接仍是退路）、EXPECT-05（不多开页面）、EXPECT-06（时限与落账不变）：豁免，见各 EXPECT 条目。
- 测试文件与方法：`scripts/tests/ui/build/release-webauth-autopen-bug-20261221-004.test.mjs`（分区 ui/build，真实入口为发布运行 HTTP 接口 `/api/build-publish/run/<id>/web-auth` 与运行详情查询；helper 链 `i_openBoard → f_openPublish → i_createPublishRemote/i_installPublishRemote` 沿真实调用装配）
  - SC-1 → `testWebAuthAutoOpensBrowserOnce`
  - SC-2 → `testWebAuthOpenFailureKeepsPublishAlive`
- 当前结果（分析阶段）：两例现红（红灯均为有效断言失败，非装配问题），lint 见下方命令；修复实现后应转绿。
  - SC-1 红灯点：「看板应恰好打开一次浏览器，实得：0 次（[]）」——当前实现解析到链接后只把网址存进内存 otp 状态并显示在页面，从不发起打开命令，正是本 Bug 根因。
  - SC-2 红灯点：「等待期 otp 状态应出现打开失败标记」轮询超时——当前实现没有打开动作与 `openFailed` 标记，撤回实现复跑实测红在该处（续分析修订：原版轮询先读到首轮 EOTP 的旧 `failed` 终态提前退出、断言时机早于链接解析，两条断言任何实现都无法满足，已改为先等 `running` 再等 `openFailed` 标记出现）。
- 执行与 lint 命令：
  - `node --test scripts/tests/ui/build/release-webauth-autopen-bug-20261221-004.test.mjs`（当前 2 例全红）
  - `npm run lint`（0 错误 0 警告）

### 用例影响与既有用例反查

被改动的入口是 `i_startNpmWebAuth`（stdout 解析处新增打开动作、`i_otpStateOf` 可能新增打开失败标记）与面板提示文案。按入口反查全部调用痕迹的结论与逐条核查表见条目 design.md「用例影响与既有用例反查」：全仓唯一触及网页验证入口的既有测试是 `release-publish-auth-req-20261215-004.test.mjs` 的 `testWebAuthScriptStartupFailure` 与 `testPublishAuthClassified`，两例均不交出授权网址，新打开动作无从触发，零修改保留。开发阶段另有一项配套：新增「请手动打开」提示文案须在 `scripts/web/i18n.js` 同步中英文（BUG-20260912-001），i18n 相关用例由开发随本单执行，不影响上表断言。

### 场景登记

对象「网页验证授权链接」到达用户的通道与关键场景逐条登记（Bug 条目场景无法以 SPEC 编号闭合，对应关系在此留账；编号见 README「场景登记」）：

- SCEN-01 正常路径（EXPECT-01／EXPECT-02）：解析到链接 → 自动打开恰一次 → 轮询不重复 → 完成授权后发布成功收尾。（对应：EXPECT-01 EXPECT-02 SC-1）
- SCEN-02 打开失败（EXPECT-04）：打开命令报错 → 发布不失败、等待继续 → otp 状态带打开失败标记、页面提示手动打开。（对应：EXPECT-04 SC-2）
- SCEN-03 链接未交出（EXPECT-02 前半）：npm 已启动但未交出链接 → 不打开任何页面。（处置：UC-02）
- SCEN-04 重复触发（EXPECT-05）：运行在途入口禁用、取消后再点是新的运行。（处置：UC-03）
- SCEN-05 时限与落账（EXPECT-06）：本单不改。（处置：UC-04）

### 未覆盖范围

- **UC-01 真实 npm + 真实 `open` 命令 + 真实账号的端到端**：litenvi 内存世界不执行真实 OS 进程，`script` 与 `open` 均在命令边界打桩。（结论：不列入登记用例——修复后须由开发在本机用真实账号完整走一次网页验证，确认浏览器真实弹出。）
- **UC-02 SCEN-03「链接未交出不打开」**：护栏口径——当前实现从不打开、修复后也不得打开，该场景无法构成红灯（现在与修复后都成立）。（结论：不登记红灯用例；SC-1 修复后的「恰一次」断言与既有失败路径用例（`testWebAuthScriptStartupFailure`）共同守护「未交出链接不触发打开」。）
- **UC-03 SCEN-04 重复触发的界面交互**：运行在途按钮禁用是既有交互行为，取消后重开属新运行，打开次数由 SC-1 的「每次恰一次」覆盖数据面；面板三态的可视呈现见条目 ui-demo.html。（结论：不另立登记用例，界面口径以 ui-demo.html 交人工核对。）
- **UC-04 SCEN-05 时限与落账**：等待时限（`npmWebAuthTimeoutMs`）与落账口径本单不改，由既有用例（`release-publish-auth-req-20261215-004.test.mjs` 全部用例）承接。（结论：不处理。）
- **UC-05 Windows 平台的打开命令**（`cmd /c start` 或 `open` 库封装）：本仓库发布流程实测环境为 macOS，README EXPECT-01 只承诺 macOS `open` 与 Linux `xdg-open`。（结论：不处理；若开发引入跨平台封装，按 design.md 开源选型结论重新评估。）

## 具体用例

### EXPECT-01 解析到链接即自动打开（含 EXPECT-02 只打开一次、轮询不重复）

##### SC-1 网页验证交出链接后看板主动打开浏览器恰一次且轮询不重复

- 对应预期行为：EXPECT-01（自动打开）＋ EXPECT-02（链接未交出不打开、恰一次、轮询不重复）。
- 前置数据：发布夹具（六份发布文档 + `publishConfig.registry` + dev 分支与真实提交）→ 首轮发布被 EOTP 拒绝（publish 步带 otpRequired）。
- 真实入口操作：先经 `/api/build-publish/from-build` + `/start` 走完十二步并以 EOTP 失败；再请求 `/api/build-publish/run/<id>/web-auth` 发起网页验证（不等请求返回），轮询运行详情等 otp 网址出现，再连查三次模拟页面轮询，最后等运行收尾。
- 明确预期与独立观测：
  1. 网址出现后 `open` 用户级命令恰被调用一次，且调用参数带解析出的授权网址（红灯点：实得 0 次——当前实现从不发起打开命令）；
  2. 多查三次运行详情后打开次数不变（轮询刷新不重复打开）；
  3. script 以终端形态恰好发起一次；用户完成验证（script 退出 0）后发布运行成功收尾（打开动作不破坏上传链路）。
- 环境边界（为什么这样装配）：打开行为在系统命令边界不可见的进程内部无从观测，故在 `open` 命令边界打桩记录 argv（同时提供异步与同步两面，无论实现用 spawn 还是同步调用都被接管）；`script` 用户级命令按真实 npm 输出形状回放——notice 噪声在前、「Authenticate your account at:」与网址在后（步骤三真实形状口径，长度超过单行、ANSI 由生产侧清洗）；网址按现行隐私口径不落盘，用例只能经 open argv 与运行详情的 otp 内存状态观测。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-webauth-autopen-bug-20261221-004.test.mjs",
  "method": "testWebAuthAutoOpensBrowserOnce"
}
```

### EXPECT-04 打开失败不阻断发布、otp 状态带打开失败标记

##### SC-2 打开浏览器失败不阻断发布且otp状态带打开失败标记

- 对应预期行为：EXPECT-04（发布不因打开失败而失败；页面照常显示链接并提示请手动打开）。
- 前置数据：同 SC-1 的发布夹具与 EOTP 首轮失败。
- 真实入口操作：同 SC-1 发起网页验证；`open` 用户级命令以报错退出 1；轮询运行详情先等运行重启进入 `running`（首轮 EOTP 失败后 run.json 落着旧 `failed` 终态，直接等终态会读到旧值提前退出轮询、otp 状态恒空），再在等待期反复读运行详情收集 otp 状态直至出现 `openFailed` 标记（标记出现即 `open` 已被尝试过，断言时机由此落在链接解析之后），最后等运行收尾。
- 明确预期与独立观测：
  1. `open` 恰被尝试一次、参数带授权网址（红灯点：实得 0 次）；
  2. 等待期收集到的 otp 状态里出现打开失败标记（`openFailed === true`，页面提示「请手动打开」的数据来源；当前 otp 状态没有该字段）；
  3. 运行最终成功收尾、错误消息不含「打开」失败留痕——打开失败只提示，不改变发布结果。
- 环境边界：`open` 替身按失败形态回包（stderr 报错行 + 非零退出），script 正常交出网址并以退出 0 收尾（模拟用户手动点链接完成授权）；失败注入只在打开命令边界，不替代业务流程。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-webauth-autopen-bug-20261221-004.test.mjs",
  "method": "testWebAuthOpenFailureKeepsPublishAlive"
}
```

### EXPECT-03 页面上仍然显示授权链接且可点击

豁免专用用例：链接显示与可点击是既有行为（REQ-20261210-005 交付，本单不改），无新行为可红灯；界面口径由条目 ui-demo.html 三态演示（链接始终显示）交人工核对，运行详情附带 otp.url 的数据面已由 SC-1 断言。

### EXPECT-05 重复点击或取消后再点不多开页面

豁免专用用例：运行在途入口禁用是既有交互行为，取消后重新点「网页验证」是新的运行，其打开次数由 SC-1 的「每次恰一次」数据面断言覆盖；「不多开」在单次运行内已由 SC-1 的轮询不重复断言守护，无可红灯的新行为。

### EXPECT-06 不改变等待时限与上传落账口径

豁免专用用例：本单不改动等待时限（`npmWebAuthTimeoutMs`）与落账路径的任何代码，属「保持既有口径」而非新行为，无可红灯；由既有用例（`release-publish-auth-req-20261215-004.test.mjs` 全部用例）与 SC-1／SC-2 的成功收尾断言（运行成功、发布确认落账）共同承接。
