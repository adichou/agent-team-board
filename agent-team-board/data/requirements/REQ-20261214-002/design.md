# 设计 — REQ-20261214-002 网页验证等待的计时接入测试时钟（页面 page.clock、服务端 lite-timer），SC-8-01 不再因真实时间偶发失败

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

本单登记时只确定了问题和方向。下面记录登记时已经查实的事实、两种候选接法和它们的比较依据，供分析阶段做选型和原型验证时直接接上；结论以分析阶段在本单工作区的验证为准。

已查实的事实（2026-12-14 凌晨，dev 提交 `ef8a8e1e`）：

1. **两处计时都没有接入测试时钟。** 页面轮询是 `scripts/web/actions/build.mjs` 里 `setInterval(otpPoll, OTP_POLL_MS)`，`OTP_POLL_MS` 为 100 毫秒，归页面时钟管，用例 SC-8-01 没有装。等待上限是 `scripts/lib/build-publish.mjs` 第 479 行的全局 `setTimeout`，没有从 `lite-timer` 导入，也没有被测试装配注入，走真实时间。
2. **为什么只控页面时钟不够。** 等待上限到时后，服务端终止 npm、把运行记为失败；页面通过两条路径得知并重绘——轮询，以及「网页验证」这个请求本身的返回。页面时钟暂停只能停住轮询，停不住后一条路径。实测只控页面时钟时，并发 120 次失败 6 到 7 次。
3. **两侧都控时不再依赖真实时间。** 登记前用两种接法各做了原型（见下表），功能上都跑通。把 Node 时钟冻结但不推进时，真实时间过了用例也等不到超时，说明等待上限确实交给了测试控制。

## 方案

### 页面一侧：没有分歧

用例经统一入口 `i_pausePageClock` 暂停页面时钟（REQ-20261208-006 规定页面时钟只经统一入口安装与暂停），点击「用安全密钥完成验证」后用 `f.page.clock.runFor(100)` 触发页面的第一次轮询。仓库里推进页面时钟的写法已有多处，例如 `scripts/tests/ui/build/build-workflows.test.mjs` 第 410、413 行。

### 服务端一侧：两种候选接法，待分析阶段选一种

| | 做法 A：产品代码导入 | 做法 B：测试侧注入 |
| --- | --- | --- |
| 怎么做 | `scripts/lib/build-publish.mjs` 加一行 `import { setTimeout, clearTimeout } from 'litenvi-node/lite-timer.mjs'` | 测试装配注册模块加载钩子，在 `build-publish.mjs` 源码头部注入同一行导入 |
| 仓库先例 | REQ-20261211-001（`scripts/atb.mjs`，提交 `2dbef171`） | `scripts/tests/lib/dispatch-world.mjs`（给调度模块注入） |
| 是否改产品代码 | 改（一行导入加注释）；未冻结时原样转发原生定时器，线上行为不变 | 不改 |
| 在哪个阶段落地 | 导入属于产品代码的环境门面接线，按分析技能的约定记录交给开发 | 全部在分析阶段 |
| 需要注意 | 产品模块多一个对 `litenvi-node` 的导入；`build-publish.mjs` 本来就从 `litenvi-node` 导入文件和子进程门面 | 钩子必须在 `build-publish.mjs` 首次加载之前注册；界面测试文件里目前没有这种装配 |
| 登记前的观察 | 整文件 12 条通过，两个文件 lint 通过；重复运行稳定性验证中止，未完成 | SC-8-01 顺序 40 次、并发 120 次 0 失败；整文件 12 条通过；lint 通过 |

比较依据（供分析阶段使用）：

- 与最接近的先例保持一致：REQ-20261211-001 处理的是同一类问题（Node 一侧的等待改走 `lite-timer`），它选的是做法 A。
- 需要核对 `build-publish.mjs` 里还有没有别的定时器依赖真实时间：登记时看到它只有第 479、481 行这一对 `setTimeout` / `clearTimeout`。
- 如果选做法 B，要确认注册时机：界面测试的服务端模块由 `ensureServer` 动态导入，钩子需要在测试文件模块体执行时注册。

### 登记前的原型写法（两种接法共用）

```js
await i_pausePageClock(t, f);      // 页面时钟暂停，由用例推进
liteTimer.t_mock();                // Node 时钟冻结，由用例推进
t.after(() => liteTimer.t_unmock());
await panel.locator('[data-rel-otp-web]').click();
await f.page.clock.runFor(100);    // 触发第一次轮询，验证网址出现
await expect(f.page.locator('[data-rel-otp-url]'), '超时前应处于等待态（呈现验证网址）').toBeVisible();
await liteTimer.t_advanceMs(200);  // 推进等待上限，npm 被终止
// 之后的断言与原用例逐字一致
```

原型完整文件保存在仓库外：`/tmp/atb-flake-probe/out/npm-otp.both-clocks.test.mjs`（做法 B 的版本；里面带探针用的模式开关，落地时去掉）。这个目录不在仓库里，不保证长期保留，落地以本档描述为准。

### 同类写法的其他使用点

`npmWebAuthTimeoutMs` 只有 SC-8-01 一条用例注入（200 毫秒）。同文件其余网页验证用例（SC-3-01、SC-4-01、SC-7-01 等）用缺省的 10 分钟上限，等待窗口很宽，没有观察到因这个窗口偶发失败；它们仍依赖真实时间的轮询，本单不改。

**开源选型（REQ-20260909-015）**：不引入新的开源库。复用仓库已声明的 `litenvi-node`（`lite-timer` 门面）和 Playwright 自带的 `page.clock`，不创建 licenses.md。

## 风险与边界

- **冻结 Node 时钟的影响面。** BUG-20261211-008 出过问题：Node 时钟冻结后，同进程里改走 `lite-timer` 的等待（当时是 serve 启动等待）会卡住。本单只在 SC-8-01 的一小段里冻结，并在收尾还原；分析阶段需要核对同文件其余用例和同进程的其他装配。
- **只稳定这一条用例。** 其余网页验证用例仍靠真实时间的轮询（窗口是 10 分钟），不在本单范围。
- **原型的稳定性证据不完整。** 做法 A 的重复运行验证没有做完；做法 B 的结果来自仓库外副本。两者都要在本单工作区复测。
