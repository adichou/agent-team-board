# 测试用例 — REQ-20261206-002 ATB 支持 beta模式，以隔离 ATB 项目开发过程中对其他项目的影响。

> 本文记录本单的用例与当前红绿结果。用例从真实启动入口驱动看板：源码启动经宿主终端直接以 node 运行源码入口 `scripts/atb.mjs serve`，命令启动经 npm 全局安装的 `atb` 命令（`bin/atb` 包装器 → node_modules 内安装产物，测试在真实临时目录按 npm 产物布局备好安装形态源码根再安装）；模式结论经看板公开健康接口 `/api/health` 独立观测，项目限制经 `/api/register`、`/api/init`、`/api/board` 公开接口观测，徽标经浏览器页面观测。

## 用例统计

**总用例 7 例，全部是真实行为用例，都是本单新行为的红灯用例。** 没有占位用例，没有加载护栏。每条规格各对应 1 例（SC 编号与用例编号一致）。

| 规格维度 | 正常流程 | 异常流程 | 数量 | 测试文件 |
| --- | --- | --- | --- | --- |
| SC-01 源码启动判定为 beta 模式 | SC-01 | — | 1 | `scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs` |
| SC-02 命令启动判定为默认模式 | SC-02 | — | 1 | 同上 |
| SC-03 beta 模式缺省端口 7777 | SC-03 | — | 1 | 同上 |
| SC-04 beta 模式项目仅限 agent-team-board | — | SC-04 | 1 | 同上 |
| SC-05 默认模式拒绝导入 agent-team-board 项目 | — | SC-05 | 1 | 同上 |
| SC-06 beta 模式显示 beta 徽标 | SC-06 | — | 1 | 同上 |
| SC-07 默认模式不显示 beta 徽标 | SC-07 | — | 1 | 同上 |

SC-04、SC-05 是拒绝类规格（对被限项目的请求必须失败），整条规格落在异常流程上，用例计入异常流程列；SC-01、SC-02、SC-06、SC-07 的健康接口缺失（mode 字段不存在）同属「实现未完成」的预期红灯，不是装配故障。

**当前红绿结果**（2026-12-07 第 1 轮分析，在条目工作区执行）：

```bash
node --test scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs
node node_modules/eslint/bin/eslint.js scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs --max-warnings 0
```

7 例全部红灯（`ERR_ASSERTION`，业务未实现，属预期红灯）：SC-01 / SC-02 / SC-07 健康接口无 `mode` 字段；SC-03 守护进程监听端口实际 8888（`beta 缺省端口应为 7777，实际 8888`）；SC-04 导入普通项目返回 200；SC-05 导入 agent-team-board 项目返回 200；SC-06 页面 `#betaBadge` 元素 0 个。ESLint 0 错误 0 警告。没有未捕获异常、没有加载错误与超时。

### 测试入口分区与 helper 链（项目启用 `atb/no-undeclared-entry-in-test`）

- 全部用例放在 `scripts/tests/bin/` 分区，每例的入口证据：SC-01、SC-03、SC-04、SC-06 的源码启动经宿主实例终端工具发起（`i_createMockAgent` → `initAdapter` → Bash 执行 `node <仓库根>/scripts/atb.mjs serve`，静态核验按宿主实例发起认定）；SC-02、SC-05、SC-07 的命令启动 spawn `package.json` 声明的 `atb` 命令（`bin/atb`）。
- 实际调用的 helper 链：用例 → `i_createMockAgent` / `i_hookPluginRoot`（`scripts/tests/lib/mock-agent.mjs`，宿主实例与钩子夹具）；命令启动安装形态经本文件自备的安装前缀（内存卷内 `npm install -g <安装形态源码根>` 链接式安装），不依赖 `i_installedAtbEnv`。
- litenvi 装配：文件与子进程、网络、服务、进程面走 `lite-fs`、`lite-http`、`lite-server`、`lite-child_process`、`lite-process` 门面，浏览器走 `lite-browser`；真实盘白名单只含仓库根、litenvi 库、安装形态源码根与钩子夹具根；SC-03 经 `litenvi-node/lite-cmd-mgr.mjs` 的 `mgr.command('node').t_onRun` 观测守护进程 spawn，用例收尾 `t_onRun(null)` 恢复。复用项目已有 `litenvi-node` 依赖（npm 正式版 0.1.0），本单没有新增依赖，没有发现 litenvi 能力缺口。
- UI 首跳页面：`/`（带 `?project=` 查询参数指向被测项目，符合首页查询参数口径）。

### 用例影响与既有用例核查

本轮核查了与本单行为变化相关的既有用例与共享夹具，结论是**本单不需要修改任何既有用例**：按判定口径（入口路径含 node_modules，或经 `bin/atb` 安装包装器发起），既有用例经安装命令入口的启动全部判为默认模式，行为与现状一致。

| 用例编号与名称 | 实际文件/方法 | 核查内容 | 结论 |
| --- | --- | --- | --- |
| 首次探活失败后恢复时 serve 应复用现有看板 / 健康检查持续失败提示（BUG-20261127-002） | `scripts/tests/bin/tasks/serve-probe-recovery-bug-20261127-002.test.mjs` | 经安装命令 spawn serve（显式 `ATB_PORT`），断言复用与「端口已有监听」文案 | 保留，不受影响。该流经包装器入口判为默认模式；探活与复用行为不随模式变化，显式端口优先级不变 |
| 看板 UI 共享夹具（多文件复用） | `scripts/tests/lib/lite-board.mjs` / `f_ensureServer` | spawn 声明 `atb` 命令 + 显式 `ATB_PORT` + 多项目注册表播种 | 保留，不受影响。包装器入口判为默认模式，beta 项目限制不触发；空闲端口预检与本单无关 |
| 服务生命周期与关机路径用例 | `scripts/tests/bin/tasks/service-lifecycle.test.mjs`、`cron-shutdown-*-bug-20261204-006.test.mjs`、`confirm-multi-instance.test.mjs` | 同为安装命令入口 + 显式 `ATB_PORT` | 保留，不受影响（默认模式不变） |
| 分支切换重写脚本后全局 atb 仍可执行（BUG-20261127-001） | `scripts/tests/bin/commands/cli-bin-bug-20261127-001.test.mjs` | npm 安装链路与 help/list 命令输出 | 保留，不受影响。不涉模式判定与缺省端口 |
| 全仓 `scripts/tests/` 检索 `8888` | — | 是否有既有用例断言 serve 缺省端口 8888 | 无任何既有用例断言缺省端口数值（仅夹具注释提及开发态 8888 常驻），缺省值改为按模式区分不影响既有断言 |

### 未覆盖范围

- 显式 `--port` / `ATB_PORT` 优先于缺省值（两模式一致的既有行为护栏）：SC-03 规格文字内声明优先级不变，不单独设用例；SC-01、SC-02、SC-04、SC-05、SC-06、SC-07 的启动均显式传端口，已在事实上覆盖「显式端口生效」。
- 徽标悬停提示的双语文案质量：提示须经 `scripts/web/i18n.js` 双语登记（中文原文为键），登记完整性由 i18n 既有测试与人工核对，本单不写字句匹配测试。
- 源码检出目录经自身 `bin/atb` 启动按命令启动处理的口径边界：由人工核对实现与 README「模式判定口径」文字一致。
- 7777（或默认模式 8888）端口被占用时的提示文案：沿既有 EADDRINUSE 处理路径，本单不新增行为断言。

## 具体用例

### SC-01 源码启动判定为 beta 模式

完整规格文字（与 README 规格清单逐字一致）：源码启动判定为 beta 模式：前置为源码工作区可执行 node；操作为不经安装包装器直接以 node 运行源码入口 scripts/atb.mjs serve 启动看板，读取启动输出中的服务地址并请求其健康接口 /api/health；预期为 serve 以退出码 0 完成，健康接口返回 JSON 携带 mode 字段且值为 beta，表明本次为源码启动的 beta 模式。

#### 正常流程

##### SC-01 源码启动进入 beta 模式

对应规格：SC-01。验证开发者不经安装包装器、直接以 node 运行源码入口起看板后，健康接口标明 beta 模式。

- 前置数据：内存卷中的 agent-team-board 项目 `/mock/beta-board`（项目根 package.json name 为 agent-team-board）与独立注册表。
- 入口操作：宿主终端执行 `node <仓库根>/scripts/atb.mjs serve`（显式空闲端口，模式判定与端口无关）。
- 预期：
  1. serve 退出码为 0，启动输出含服务地址。
  2. 该地址的 `/api/health` 返回 200。
  3. 健康接口 JSON 的 `mode` 字段为 `beta`。
- 观测位置：serve 进程退出码与 stdout；健康接口回包 JSON。
- 不应发生的变化：不写入真实磁盘，业务数据全部落内存卷。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs",
  "method": "testSourceStartRunsBetaMode"
}
```

### SC-02 命令启动判定为默认模式

完整规格文字（与 README 规格清单逐字一致）：命令启动判定为默认模式：前置为已按 npm 流程将 agent-team-board 安装为全局命令且安装产物位于 node_modules 目录内；操作为经安装的 atb 命令执行 serve（显式指定端口），读取启动输出中的服务地址并请求其 /api/health；预期为 serve 以退出码 0 完成，健康接口返回 JSON 携带 mode 字段且值为 default，表明本次为命令安装启动的默认模式。

#### 正常流程

##### SC-02 命令启动进入默认模式

对应规格：SC-02。验证经 npm 全局安装的 `atb` 命令（`bin/atb` 包装器 → node_modules 内安装产物）起看板后，健康接口标明默认模式。

- 前置数据：内存卷中的普通项目 `/mock/project`（package.json name 为 plain-app）与独立注册表；真实临时目录按 npm 产物布局备好的安装形态源码根（物理路径含 node_modules 段），经 `npm install -g --prefix` 链接安装进内存前缀。
- 入口操作：spawn 安装的 `atb serve`（显式空闲端口，无 `ATB_PORT` 传入之外的端口参数）。
- 预期：
  1. serve 退出码为 0，启动输出含服务地址。
  2. 该地址的 `/api/health` 返回 200。
  3. 健康接口 JSON 的 `mode` 字段为 `default`。
- 观测位置：serve 进程退出码与 stdout；健康接口回包 JSON。
- 不应发生的变化：安装与运行产物不落真实磁盘（内存卷前缀）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs",
  "method": "testInstalledCommandRunsDefaultMode"
}
```

### SC-03 beta 模式缺省端口 7777

完整规格文字（与 README 规格清单逐字一致）：beta 模式缺省端口 7777：前置为源码工作区；操作为以 node 直接运行 scripts/atb.mjs serve 启动看板且不传 --port、不设 ATB_PORT，同样条件下再经安装的 atb 命令启动一次作对照，观测两次启动各自传给看板守护进程的监听端口（ATB_PORT）；预期为源码启动的监听端口为 7777、命令启动的监听端口保持 8888，显式 --port 与 ATB_PORT 仍优先于缺省值。

#### 正常流程

##### SC-03 beta 缺省端口 7777、默认缺省端口 8888

对应规格：SC-03。验证两种启动方式都不带端口参数时，serve 交给看板守护进程的监听端口按模式区分。守护进程 spawn 账本是独立观测点：命中即不执行内置，缺省端口的实际绑定成败不参与断言——本机开发态看板可能占用缺省端口，绑定成败是环境差异而非本单行为。

- 前置数据：内存卷中的 agent-team-board 项目 `/mock/beta-board` 与普通项目 `/mock/project`（各自独立注册表）；`node` 命令 spawn 观测已登记。
- 入口操作：先 `node <仓库根>/scripts/atb.mjs serve`（不带端口），后 `atb serve`（不带端口）。
- 预期：
  1. 两次启动各观测到一次看板守护进程 spawn（argv 含 server.mjs）。
  2. 第一次（源码启动）spawn 环境的 `ATB_PORT` 为 `7777`。
  3. 第二次（命令启动）spawn 环境的 `ATB_PORT` 为 `8888`。
- 观测位置：`mgr.command('node')` 的 spawn 调用账本（argv 与 options.env）。
- 不应发生的变化：被拦截的守护进程不执行内置实现，不进行真实端口绑定；显式端口的启动行为不因此改变。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs",
  "method": "testBetaDefaultPortIs7777"
}
```

### SC-04 beta 模式项目仅限 agent-team-board

完整规格文字（与 README 规格清单逐字一致）：beta 模式项目仅限 agent-team-board：前置为 beta 模式看板已启动且项目注册表可写；操作为向看板分别请求导入 /api/register（path 指向普通项目目录与 agent-team-board 项目目录）、初始化 /api/init（path 指向普通项目目录）以及带 ?project= 指向普通项目目录的数据接口 /api/board；预期为对普通项目的导入、初始化与 ?project= 读取一律返回 400 且错误信息说明 beta 模式仅支持 agent-team-board 项目，对 agent-team-board 项目的导入返回 200 并进入项目列表。

#### 异常流程

##### SC-04 beta 导入、初始化与深链拒绝普通项目

对应规格：SC-04。验证 beta 看板对 agent-team-board 项目之外的全部项目入口（导入、初始化、`?project=` 深链）返回 400 并说明原因；agent-team-board 项目导入不受限。

- 前置数据：内存卷中的 agent-team-board 项目 `/mock/beta-board`、普通项目 `/mock/plain-project`（含看板数据骨架）与独立注册表。
- 入口操作：显式空闲端口启动 beta 看板后，依次请求 `POST /api/register`（path=/mock/plain-project）、`POST /api/register`（path=/mock/beta-board）、`POST /api/init`（path=/mock/plain-project）、`GET /api/board?project=/mock/plain-project`。
- 预期：
  1. 导入普通项目返回 400，错误信息含「仅支持 agent-team-board」。
  2. 导入 agent-team-board 项目返回 200。
  3. 初始化普通项目返回 400。
  4. `?project=` 指向普通项目的看板数据接口返回 400。
- 观测位置：各公开接口回包的状态码与 JSON（`error` 字段）。
- 不应发生的变化：被拒请求不写入注册表、不创建目录数据（注册表只含启动前播种的 agent-team-board 项目与对照允许项）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs",
  "method": "testBetaOnlyAcceptsAtbProject"
}
```

### SC-05 默认模式拒绝导入 agent-team-board 项目

完整规格文字（与 README 规格清单逐字一致）：默认模式拒绝导入 agent-team-board 项目：前置为默认模式看板已启动；操作为向 /api/register 传入项目根 package.json 的 name 为 agent-team-board 的目录；预期为导入返回 400 且错误信息说明默认模式不支持导入 agent-team-board 项目，同请求对普通项目目录仍返回 200。

#### 异常流程

##### SC-05 默认模式导入 agent-team-board 项目被拒

对应规格：SC-05。验证默认模式看板拒绝把 agent-team-board 项目当普通项目导入，且不影响普通项目导入。

- 前置数据：内存卷中的普通项目 `/mock/project`（name 为 plain-app）、agent-team-board 项目目录 `/mock/atb-checkout`（name 为 agent-team-board）与独立注册表。
- 入口操作：显式空闲端口启动默认模式看板后，依次请求 `POST /api/register`（path=/mock/atb-checkout）、`POST /api/register`（path=/mock/project）。
- 预期：
  1. 导入 agent-team-board 项目返回 400，错误信息含「不支持导入 agent-team-board」。
  2. 普通项目导入返回 200。
- 观测位置：各公开接口回包的状态码与 JSON（`error` 字段）。
- 不应发生的变化：被拒请求不写入注册表。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs",
  "method": "testDefaultRejectsAtbProjectImport"
}
```

### SC-06 beta 模式显示 beta 徽标

完整规格文字（与 README 规格清单逐字一致）：beta 模式显示 beta 徽标：前置为 beta 模式看板已启动并可在浏览器打开；操作为打开看板首页并等待看板内容渲染完成，检查顶栏左上角品牌区；预期为品牌区渲染 beta 徽标元素 #betaBadge、徽标文本为 beta，页面加载后立即可见，悬停提示说明当前为源码开发模式。

#### 正常流程

##### SC-06 beta 看板顶栏渲染 beta 徽标

对应规格：SC-06。验证 beta 模式看板页面加载完成后，顶栏品牌区存在文本为 beta 的徽标元素。

- 前置数据：内存卷中的 agent-team-board 项目 `/mock/beta-board` 与独立注册表；显式空闲端口启动的 beta 看板。
- 入口操作：浏览器打开看板首页（`/?project=/mock/beta-board`），等待 `#reqView` 渲染完成。
- 预期：
  1. 顶栏品牌区存在恰好 1 个 `#betaBadge` 元素。
  2. 徽标文本为 `beta`。
- 观测位置：页面 DOM（`#betaBadge` 数量与 innerText）。
- 不应发生的变化：页面其余布局（logo、标题、模块页签、操作按钮）不受徽标影响。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs",
  "method": "testBetaBoardShowsBetaBadge"
}
```

### SC-07 默认模式不显示 beta 徽标

完整规格文字（与 README 规格清单逐字一致）：默认模式不显示 beta 徽标：前置为默认模式看板已启动并可在浏览器打开；操作为打开看板首页并等待看板内容渲染完成，检查顶栏左上角品牌区并请求 /api/health；预期为页面不渲染 #betaBadge 元素，健康接口 mode 字段为 default。

#### 正常流程

##### SC-07 默认模式看板不渲染 beta 徽标

对应规格：SC-07。验证默认模式看板页面与现状一致：品牌区没有徽标元素，健康接口标明默认模式。

- 前置数据：内存卷中的普通项目 `/mock/project` 与独立注册表；显式空闲端口启动的默认模式看板。
- 入口操作：浏览器打开看板首页（`/?project=/mock/project`），等待 `#reqView` 渲染完成后检查 DOM，并请求 `/api/health`。
- 预期：
  1. 页面 `#betaBadge` 元素数量为 0。
  2. 健康接口 JSON 的 `mode` 字段为 `default`。
- 观测位置：页面 DOM；健康接口回包 JSON。
- 不应发生的变化：页面其余布局不变。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs",
  "method": "testDefaultBoardHidesBetaBadge"
}
```
