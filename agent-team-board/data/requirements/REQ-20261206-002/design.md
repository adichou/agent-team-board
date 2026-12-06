# 设计 — REQ-20261206-002 ATB 支持 beta模式，以隔离 ATB 项目开发过程中对其他项目的影响。

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

开发 ATB 本体时，开发者顺手起的看板和用户安装命令起的看板是同一种形态：同样的 8888 端口、同一份项目注册表，开发期实验容易混进用户数据；页面上也看不出这是一个开发中的看板。本需求引入两种运行模式把两者隔开：源码启动进 beta 模式（缺省端口 7777、只管 agent-team-board 项目自己、左上角显示 beta 徽标），命令安装启动进默认模式（行为与现状一致，但不再把 agent-team-board 项目当普通项目导入）。规格与判定口径见条目 README（SC-01～SC-07、「模式判定口径」节），用例见 test-cases.md。

## 方案

（技术选型、接口设计、影响面）

**开源选型（REQ-20260909-015）**：无合适开源库——模式判定、项目闸门与徽标都是本产品内部行为（读自身路径、守自家接口、渲染自有页面元素），npm 上没有对应维护中的库可复用，按原生 Node / 原生 DOM 实现；未引入任何新依赖，无需 licenses.md。

### 模式判定（SC-01 / SC-02，README「模式判定口径」的落地）

- 新增 `scripts/lib/launch-mode.mjs`，atb.mjs 与 server.mjs 共用同一判定函数，双方不重复写字面量：
  - 口径①：入口脚本解析符号链接后的真实路径按路径段切分，含 `node_modules` 段 → 命令启动（默认模式）。
  - 口径②：本次执行经 `bin/atb` Shell 包装器发起 → 命令启动。包装器在脚本参数首位注入 `--via-wrapper` 标记（bin/atb 的 exec 行），atb.mjs 装配命令行参数前把它剔除，不参与命令分发；判定函数直接看原始参数识别标记。
  - 都不满足 → 源码启动（beta 模式）；入口路径解析失败等极端情况按默认模式兜底，不拒启动。
- **为什么用脚本参数而不是环境变量传标记**：POSIX 下 shell 变量要 `export` 才进入子进程环境，而包装器需保持极简脚本形态（也是测试世界 lite os 命令集启动脚本解释器支持的语句子集）；脚本参数在真实 sh 与 lite 解释器里行为一致。标记名固定 `--via-wrapper`，仅供包装器注入，不是用户配置项（README 口径「不新增配置项或环境开关」不受影响——模式仍只由启动环境决定）。
- 判定在 serve 命令进程内完成；结论经环境变量 `ATB_MODE`（beta|default）随守护进程 spawn 传入，server.mjs 启动时优先采信该值，未拿到有效值（如直接 `node scripts/server.mjs` 启动）才按同口径以自身入口路径自判，再失败兜底默认模式。页面经 `GET /api/health` 新增的 `mode` 字段读取同一结论。

### 缺省端口（SC-03）

- serve 的取端口优先级保持「`--port` > 环境变量 `ATB_PORT` > 模式缺省值」：beta 缺省 7777、默认模式保持 8888（`i_modeDefaultPort`）。
- server.mjs 的兜底缺省端口同样按模式区分（仅在未带 ATB_PORT 直接启动守护进程的少见路径生效），与 serve 口径一致；7777 被占用时沿既有探活 / EADDRINUSE 提示路径，不静默换端口。

### 模式项目闸门（SC-04 / SC-05）

- 「agent-team-board 项目」= 项目根 `package.json` 的 `name` 字段为 `agent-team-board`（只读判定，package.json 缺失 / 不可读 / 解析失败一律按普通项目处理）。
- server.mjs 新增统一闸门 `f_assertProjectAllowedByMode`，挂在三类入口、先于任何登记 / 建数据动作，被拒请求抛 `i_AtbError`（统一 400 错误回包）：
  - `POST /api/register`：beta 模式对非 agent-team-board 项目拒绝（错误信息含「beta 模式仅支持 agent-team-board 项目」）；默认模式对 agent-team-board 项目拒绝（错误信息含「默认模式不支持导入 agent-team-board 项目」）；普通项目不受影响。
  - `POST /api/init`：beta 模式拒绝普通项目（同闸门，先于 initData，不创建目录数据）。
  - `?project=` 深链（`f_resolveProject` 显式路径分支）：beta 模式拒绝指向普通项目的读取，且被拒请求不发生隐式登记（不把被限项目写回注册表）。
- 默认模式的 init / 深链不做 agent-team-board 拦截——SC-05 规格只限定导入；超出规格的入口不加码。

### beta 徽标（SC-06 / SC-07）

- 渲染时机挂在页面唯一健康收敛点 `refreshProjectRegistry`（boot、初始化、切换、重试都经它）：action 层把健康载荷经新回调 `renderBetaBadge(health)` 透传给 View；读取失败传 null。
- app.js 新增 `f_renderBetaBadge`（幂等）：`health.mode === 'beta'` 时在顶栏 `.brand` 品牌区内、标题块旁补 `#betaBadge` span（文本 `beta`，title 属性为中文提示原文），否则移除元素——默认形态与历史页面完全一致；徽标纯展示不可点，不绑定任何点击行为。
- 悬停提示中英文登记在 `scripts/web/i18n.js`（键 = 中文原文「beta 模式：源码启动的 ATB 开发看板，仅支持 agent-team-board 项目」）；app.js 只写中文原文到 title，翻译与语言切换由既有外置翻译层接住（属性翻译通道），app.js 保持不引用翻译机制的既有约定。徽标文本 `beta` 是产品标识，不进词典、不随语言变化。
- 样式（style.css `.beta-badge`）：小号圆角 pill（flex:none、11px、999px 圆角），配色复用既有主题变量对 `--inprogress` / `--pending-bg`（深浅色主题各自成对），与顶栏现有控件同一视觉体系；窄屏随品牌区布局缩排，不换行遮挡标题。

### 影响面与兼容

- 判定对既有用例无影响：既有用例的看板启动全部经安装命令入口（bin/atb 包装器 / node_modules 内产物）+ 显式 ATB_PORT → 判为默认模式，行为与现状一致（核查明细见 test-cases.md「用例影响与既有用例核查」）。
- 改动文件：`bin/atb`、`scripts/lib/launch-mode.mjs`（新增）、`scripts/atb.mjs`（serve 模式判定 / 缺省端口 / 守护进程 env）、`scripts/server.mjs`（模式常量 / health mode 字段 / 三处闸门 / 兜底端口）、`scripts/web/app.js`、`scripts/web/actions/project.mjs`、`scripts/web/actions/application.mjs`、`scripts/web/style.css`、`scripts/web/i18n.js`。

## 风险与边界

- **包装器标记可被手输**：用户手动敲 `atb --via-wrapper serve` 会被判为默认模式——标记是启动环境的一部分而非授权开关，误标结果是「行为同默认模式」，无安全面扩大。
- **复用已运行看板时不重启**：serve 探活复用现有实例，health 返回的是那个守护进程自身的模式（可能与本次 serve 命令的启动方式不同）；与既有「端口复用」语义一致，不做额外纠偏。
- **默认模式 init / 深链不拦 agent-team-board 项目**：SC-05 只规格化导入；若后续需要同等限制，属新规格，不在本单放大。
- **7777 端口冲突**：沿既有占用提示路径（serve 探活 refused / responded / unconfirmed 三态与 EADDRINUSE 提示），本单不新增行为。
- **样式核对口径**：徽标视觉经 SC-06 / SC-07 页面断言 + 主题变量复用保证；无独立截图用例，人工验收时可对照 ui-demo.html。

## 实施记录（2026-12-07 开发轮）

- 按上述方案实施完毕；本单 7 条用例（serve-beta-mode-req-20261206-002）红灯先行确认后全绿。
- 实施中一处方案修正：bin/atb 最初用 `export` 环境变量传包装器标记，真实 sh 可行，但 lite os 命令集的启动脚本解释器不支持 `export` 语句（SC-02 / SC-05 / SC-07 启动即失败），且 lite 世界里脚本内赋值不进子进程环境——改用脚本参数首位注入 `--via-wrapper` 标记（两种世界行为一致），判定逻辑不变。
- 验证：`node --test scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs` 7/7 通过；定向 eslint（改动 8 个文件）0 错误 0 警告；相关既有用例回归通过——serve 生命周期（serve-probe-recovery-bug-20261127-002、service-lifecycle、confirm-multi-instance，17 例）、cron 关停与 bin/atb 安装链（cron-shutdown-*-bug-20261204-006 三件、cli-bin-bug-20261127-001，6 例）、i18n（i18n-wiring、site-i18n、site-i18n-bug-20261205-004，20 例）、项目注册 / 初始化（project、project-init，25 例）、顶栏布局（site-layout、site-poll-badge，9 例）。
- 未新增依赖、未改 lint 配置、未改既有用例断言；无 litenvi 能力缺口遗留。
