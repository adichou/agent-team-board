# 设计 — REQ-20261214-002 网页验证等待的计时接入测试时钟（页面 page.clock、服务端 lite-timer），SC-8-01 不再因真实时间偶发失败

> 由 Agent 在 /dev 开发前补充，人可随时批注。分析阶段（2026-12-14）已完成选型与原型验证，见「选型结论」。

## 选型结论（分析阶段，2026-12-14）

**服务端一侧采用做法 A：产品代码导入。** 理由：

1. **与最接近的先例一致。** REQ-20261211-001 处理同一类问题（Node 一侧的等待改走 lite-timer），选的就是做法 A。
2. **与完善回执的红灯合同匹配。** 分析登记红灯用例 → 开发落一行导入转绿，分工清晰。做法 B（测试侧模块加载钩子注入）的注入只存在于测试装配：产品代码永不接线，且分析阶段用例即全绿、没有可登记的红灯，与 refine done「登记红灯用例」的核验冲突，开发阶段也没有可实施的内容。
3. **不新增依赖。** `build-publish.mjs` 已导入 `litenvi-node/lite-fs.mjs` 与 `lite-child_process.mjs`，加一行 lite-timer 导入即可。

**交给开发的接线边界（全部改动就这一行）**：`scripts/lib/build-publish.mjs` 导入区加

```js
import { setTimeout, clearTimeout } from 'litenvi-node/lite-timer.mjs';
```

`i_startNpmWebAuth` 内的等待上限定时器（现第 479 行 `st.timer=setTimeout(...)` 与第 481 行 `clearTimeout(st.timer)`）随导入绑定遮蔽全局，无其他改动；文件里没有别的定时器依赖真实时间（已核对）。未冻结时钟时 lite-timer 原样转发原生定时器，线上行为不变。

## 冻结影响面核对（BUG-20261211-008 教训）

Node 时钟冻结（`liteTimer.t_mock()`）只影响**导入了 lite-timer 绑定的模块**，逐面核对：

- 产品代码导入 lite-timer 的只有 `scripts/atb.mjs`（`f_sleepMs`，serve 启动等待与探活复探）：SC-8-01 在服务装好之后才冻结，冻结窗口内不运行启动等待，不受影响。
- 服务端其余定时器（各 `setInterval` 轮询、`build-publish.mjs` 接线前的等待上限）都是原生定时器，冻结不影响。
- `lite-child_process` 的进程生命周期定时器（存活保活 `setInterval`、close 投递 `setImmediate`）取自 `node:timers` 原生，冻结不影响——推进 Node 时钟后 npm 的终止信号与退出事件照常到达。
- 用例收尾 `t.after(() => liteTimer.t_unmock())` 还原时钟（与页面时钟恢复相互独立），不泄漏给同文件其余用例。

## 背景

本单登记时只确定了问题和方向。下面记录登记时已经查实的事实、两种候选接法和它们的比较依据，供分析阶段做选型和原型验证时直接接上；结论以分析阶段在本单工作区的验证为准。

已查实的事实（2026-12-14 凌晨，dev 提交 `ef8a8e1e`）：

1. **两处计时都没有接入测试时钟。** 页面轮询是 `scripts/web/actions/build.mjs` 里 `setInterval(otpPoll, OTP_POLL_MS)`，`OTP_POLL_MS` 为 100 毫秒，归页面时钟管，用例 SC-8-01 没有装。等待上限是 `scripts/lib/build-publish.mjs` 第 479 行的全局 `setTimeout`，没有从 `lite-timer` 导入，也没有被测试装配注入，走真实时间。
2. **为什么只控页面时钟不够。** 等待上限到时后，服务端终止 npm、把运行记为失败；页面通过两条路径得知并重绘——轮询，以及「网页验证」这个请求本身的返回。页面时钟暂停只能停住轮询，停不住后一条路径。实测只控页面时钟时，并发 120 次失败 6 到 7 次。
3. **两侧都控时不再依赖真实时间。** 登记前用两种接法各做了原型（见下表），功能上都跑通。把 Node 时钟冻结但不推进时，真实时间过了用例也等不到超时，说明等待上限确实交给了测试控制。

## 方案（候选比较，选型结论见文首）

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

### 分析阶段落定的用例编排（已写进 SC-8-01，与本档一致）

```js
await i_pausePageClock(t, f);       // 页面时钟经统一入口暂停，由用例推进（REQ-20261208-006）
liteTimer.t_mock();                 // Node 时钟冻结，由用例推进
t.after(() => liteTimer.t_unmock());
await panel.locator('[data-rel-otp-web]').click();
await f.page.clock.runFor(100);     // 触发第一次轮询，验证网址出现
await expect(f.page.locator('[data-rel-otp-url]'), '超时前应处于等待态（呈现验证网址）').toBeVisible({ timeout: 15000 });
await liteTimer.t_advanceMs(30_000); // 推进等待上限，npm 被终止
assert.equal(web.terminated, 'SIGTERM', '推进 Node 时钟到等待上限后 npm 应被终止（等待上限应由 lite-timer 管理）');
// 之后的断言与原用例逐字一致（时钟驱动下条件已成立，expect.poll 即刻通过）
```

与登记时草案的两处差异及理由：

1. **等待上限注入 200 → 30000 毫秒。** 接线前定时器是原生的：若沿用 200 毫秒，「验证网址呈现」的等待（真实网络往返）可能被 200 毫秒内的原生终止打断，红灯是否出现取决于机器忙闲（竞速）。取 30000 毫秒后，原生终止在用例窗口（远小于 30 秒）内不可能发生，红绿判定与真实时间无关；接线后时钟驱动下该值不影响行为与耗时。
2. **推进 Node 时钟后增加一条同步断言（接线判据）。** 只保留原有 `expect.poll` 断言时，接线前的运行也会在真实时间 30 秒后……不会——30 秒超出用例窗口，真实终止不会发生，但原有断言也就全部落空、无从区分「接线前后」。同步断言在推进返回后立即核对终止信号：接线前为 null（ERR_ASSERTION 红灯），接线后 SIGTERM 在 kill 调用内同步送达（litenvi-node `lite-child_process` 的信号经命令实现的 onSignal 同步回调），断言转绿。

### 工作区验证记录（分析阶段，2026-12-14）

在条目工作区 `atb/REQ-20261214-002` 分支上完成（测试侧改动为最终提交内容；服务端接线为原型验证用临时改动，验证后已还原）：

| 验证 | 条件 | 结果 |
| --- | --- | --- |
| 接线前红灯 | 测试侧改动就位、产品未接线，单跑 SC-8-01 | 稳定红灯：`ERR_ASSERTION`「推进 Node 时钟到等待上限后 npm 应被终止」，3/3 一致，耗时约 1 秒 |
| 接线后绿灯 | 临时加一行 lite-timer 导入后单跑 SC-8-01 | 绿灯，约 1 秒 |
| 整文件回归 | 临时接线，整文件 12 条 | 12 条全绿，约 8 秒 |
| 稳定性（顺序） | 临时接线，单跑 40 轮 | 40/40 通过 |
| 稳定性（并发） | 临时接线，20 路并发 × 6 轮 = 120 次 | 120/120 通过（对照：登记前原真实时间版同条件失败 22/120） |
| lint | `eslint --max-warnings 0`（测试文件） | 0 错误 0 警告 |

登记前的仓库外原型（两种接法各一版）已完成使命，不再引用其临时目录，以本档与条目工作区为准。

### 同类写法的其他使用点

`npmWebAuthTimeoutMs` 只有 SC-8-01 一条用例注入（200 毫秒）。同文件其余网页验证用例（SC-3-01、SC-4-01、SC-7-01 等）用缺省的 10 分钟上限，等待窗口很宽，没有观察到因这个窗口偶发失败；它们仍依赖真实时间的轮询，本单不改。

**开源选型（REQ-20260909-015）**：不引入新的开源库。复用仓库已声明的 `litenvi-node`（`lite-timer` 门面）和 Playwright 自带的 `page.clock`，不创建 licenses.md。

## 风险与边界

- **冻结 Node 时钟的影响面。** BUG-20261211-008 出过问题：Node 时钟冻结后，同进程里改走 `lite-timer` 的等待（当时是 serve 启动等待）会卡住。本单只在 SC-8-01 的一小段里冻结，并在收尾还原；影响面已逐面核对（见上文「冻结影响面核对」），整文件 12 条回归通过。
- **只稳定这一条用例。** 其余网页验证用例仍靠真实时间的轮询（窗口是 10 分钟），不在本单范围。
- **接线的落地责任。** 分析阶段已用临时改动验证「一行导入即可转绿并消除偶发失败」，验证后还原；正式接线由开发在实现阶段落地（见文首「交给开发的接线边界」），分析提交里不含产品代码改动。

## 实施记录（开发阶段，2026-12-14）

**接线落地。** 按文首「交给开发的接线边界」执行，改动只有一处：`scripts/lib/build-publish.mjs` 导入区在 `lite-child_process` 导入之后加注释与一行导入 `import { setTimeout, clearTimeout } from 'litenvi-node/lite-timer.mjs';`。`i_startNpmWebAuth` 内第 479/481 行的等待上限定时器随绑定遮蔽全局，函数体零改动；文件其余定时器不受影响（分析阶段已核对）。未冻结时钟时 lite-timer 原样转发原生定时器，线上行为不变。

**验证记录（本工作区，接线为正式改动）。**

| 验证 | 条件 | 结果 |
| --- | --- | --- |
| lint（本单文件） | `eslint scripts/lib/build-publish.mjs scripts/tests/ui/build/npm-otp-req-20261210-005.test.mjs --max-warnings 0` | 0 错误 0 警告，退出码 0 |
| SC-8-01 单跑 | `node --test --test-name-pattern '^(SC-8-01 等待超时结束并提示可重试)$' scripts/tests/ui/build/npm-otp-req-20261210-005.test.mjs` | 绿，约 1.2 秒（接线前为稳定红灯 ERR_ASSERTION） |
| 整文件回归 | 同文件 12 条全部运行 | 12/12 通过，约 7.7 秒（含 SPEC-04 要求的未冻结时钟回归 SC-3-01 / SC-4-01 / SC-5-02 / SC-6-01 / SC-7-01） |
| 稳定性（顺序） | SC-8-01 单跑 40 轮 | 40/40 通过 |
| 稳定性（并发） | 20 路并发 × 6 轮 = 120 次 | 120/120 通过（对照：登记前原真实时间版同条件失败 22/120） |

**全量 `npm run lint` 的既有问题（与本单无关）。** 工作区整仓 lint 有 1 个错误：`scripts/tests/ui/tasks/project-scope-ui-bug-20261212-004.test.mjs` 第 115 行 `document` 未声明（no-undef）。已核实该错误在 dev 已提交版本上即存在（经 stdin 用 dev 版本内容复核同样报错），由 BUG-20261212-004 的提交（ee88776d）带入，与本次接线和关联测试无关；主仓工作树另有他人未提交的同文件修复（文件级 `/* global document */` 声明），本单未触碰。已按新问题口径登记 BUG-20261214-002（submitted），由人工接受后处理。本单改动的文件 lint 干净，不借缩小扫描范围换取通过。
