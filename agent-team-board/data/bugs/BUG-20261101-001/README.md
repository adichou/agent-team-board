# BUG-20261101-001 SC-DISPATCH-10 脆弱：Playwright dispatchEvent 在 busy 禁用按钮上仍触发监听致计数竞态

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-11-01T09:37:12.778Z

## 现象

blackbox/tasks/dispatch.test.mjs SC-DISPATCH-10（新模型重试绑定运行且失败保留）预期 4 依赖「按钮 busy 禁用后 dispatchEvent('click') 不触发监听器」，但本机 Chromium 对 disabled 按钮的程序化 dispatchEvent 仍会触发监听器（实测 fires=1），在途请求被闸门挂起期间该用例按注入闸门相位间歇性失败（预期请求数 2 实得 3）；独立单跑当前确定性失败、blackbox 聚合同日早间曾通过，属既有场景脆弱性与 busy 门控实现方式（仅 btn.disabled、无状态守卫、轮询重渲染会重建按钮丢 busy 态）共同作用，与 REQ-20261031-005 改动无关（该文件未改动、独立进程内无本单代码参与）。建议方向：点击处理器加状态守卫或改用真实二次点击并断言 busy 窗口内零新请求。

## 复现步骤

1. 单文件执行命令：`node --test scripts/tests/blackbox/tasks/dispatch.test.mjs`。原登记时 SC-DISPATCH-10 预期 4 失败（预期请求数 2 实得 3），在当时代码与环境中连续 5 次失败；这是历史观察，当前代码验证结果见下方说明。
2. 诊断探针证据（本机 Chromium，已随排查清理）：
   - 最小复现：disabled=true 的 button 上 `locator.dispatchEvent('click')` 监听器照常执行（fires=1）；页面内 `el.dispatchEvent(new MouseEvent('click'))` 同样执行。
   - disabled setter 桩栈：仅两次调用——首击 503 失败路径 busy(false)（app.mjs retryCodex:1022）与二击 busy(true)（app.mjs retryCodex:1002）；此后无任何 setter、无重渲染（MutationObserver replaced=0）、按钮恒 disabled=true——第三请求确由 dispatchEvent 触发监听器产生。
   - 用例内页面时钟被冻结（openDispatch 的 clock.pauseAt），无轮询定时器活动。
3. `node scripts/tests/blackbox.test.mjs` 聚合同日 17:10 曾 223/223 通过、17:45 复跑 222/223（仅此例失败）——通过依赖竞态相位，非稳定行为。

**执行机制核对（2026-11-02）**：当前 `dispatch.test.mjs` 经 `lite-board.mjs` 使用 litenvi-node 的 lite 门面、进程内 `serveCmd` 与真实 Chromium；服务端以原生 `import()` 加载，不经过旧 `environment.mjs` 的 `vm.SourceTextModule` / `vm.SyntheticModule` 加载链。因此本用例无需 `--experimental-vm-modules`；原复现命令多带了该参数，不能据此判断当前用例仍依赖 VM。`scripts/tests/blackbox.test.mjs` 聚合入口目前仍传入该参数，本轮仅澄清条目文档，未修改聚合入口。

本轮实测（Node v22.12.0）：`env -u NODE_OPTIONS node --test --test-name-pattern=SC-DISPATCH-10 scripts/tests/blackbox/tasks/dispatch.test.mjs`，1/1 通过、0 失败。当前用例已使用 `page.mouse.click()` 对禁用按钮执行真实二次点击，上方 `dispatchEvent` 失败证据保留为原登记时的历史记录；本次通过不代表整套聚合测试通过或条目已完成人工验收。

## 期望行为

SC-DISPATCH-10 在任何相位稳定通过：busy 门控语义（在途重复触发不产生第二个请求）以可靠手段断言（如点击处理器加状态守卫后用 dispatchEvent 复现，或改断言 busy 窗口内按钮 disabled 且零新增请求），不再依赖「disabled 按钮吞掉程序化 dispatchEvent」这一在本机不成立的前提。

## 修复记录（2026-11-02，run-20261102-476）

- 根因与方案见 design.md：`retryCodex` 补 `codex.retrying` 在途状态守卫（对齐 `probeModel` 的 `probing` 单飞模式）+ `createState` 初始值；SC-DISPATCH-10 预期 4 改回 dispatchEvent 复现（预期 4a 保留 busy 禁用断言），先跑红（3 !== 2 确定性复现原登记现象）后跑绿。
- 新增 `scripts/tests/bug-20261101-001.test.mjs`：vm 片段真实函数矩阵 + 变更函数（retryCodex / createState）分支覆盖率套件内自证 100%（istanbul 插桩、HEAD 基线比对、SHA-256 一致性）。
- 排查中发现新问题另登记：BUG-20261102-003（SC-DISPATCH-08 在聚合入口 `--experimental-vm-modules` / NODE_OPTIONS 存在环境下响应闸门失效，HEAD 可复现，与本单 retry 侧不同链路；SC-DISPATCH-10 在该调用形态下亦通过）。

