# BUG-20261221-007 codex 的 marketplace.json 的描述中关于端口描述有误

- 状态：accepted（已接受）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：未定位（排查过程见 design.md「引入来源」节）
- 创建：2026-12-21T00:43:58.338Z
- 本轮修订：2026-12-21（完善轮：核实现行端口口径并落定修复方案）

## 问题现象

本机个人插件市场给 agent-team-board 写的插件简介里，把 Status Board 网页看板说成「端口 7736」。这个数字是老版本的缺省端口，现行缺省端口是 8888（源码启动的 beta 模式为 7777）。用户在宿主的插件市场/插件列表里看到这段简介时，会被引导去错误的地址打开看板。

登记时核实，同样的过时描述存在于**两份**市场注册文件（内容逐字一致）：

- `/Users/adichou/plugins/marketplace.json`（2026-08-29 写入，Codex 侧个人市场「personal」的注册文件）
- `~/.zcode/cli/plugins/marketplaces/personal/marketplace.json`（2026-12-11 建立，ZCode 侧同一市场的注册副本）

两份文件中 agent-team-board 的 description 均为：

> 智能体团队看板：需求与 Bug 的文件化管理、Agent TDD 开发流程、人工确认守卫与本地 Status Board 网页看板（端口 7736）。

而仓库内各处描述都是对的，不随本 Bug 改动：

- `.codex-plugin/plugin.json` 的 longDescription 写的是「本地端口 8888」（正确）；
- `.zcode-plugin/plugin.json` 的 description 不提端口号；
- README.md / GUIDE.md 引导打开 `http://127.0.0.1:8888`。

## 复现步骤

1. 准备环境：本机（macOS）已安装 agent-team-board 插件，个人市场注册文件在上述两处路径。
2. 查看注册文件内容：`cat /Users/adichou/plugins/marketplace.json`，再 `cat ~/.zcode/cli/plugins/marketplaces/personal/marketplace.json`；两份文件的 description 都含「（端口 7736）」。
3. 对照实际行为：按仓库口径启动看板（安装后的 atb 命令 `serve`，或源码 `node scripts/atb.mjs serve`），看板打开在 `http://127.0.0.1:8888`（源码启动为 7777），`GET /api/health` 返回的端口与 7736 不符——简介与事实对不上，问题确认。

## 预期行为

### EXPECT-01 描述不再携带过时端口

两份市场注册文件中 agent-team-board 的 description 都不再出现「7736」。推荐文案（与 `.zcode-plugin/plugin.json` 的表述风格一致，不写死端口号，避免端口再演进时描述再次过时）：

> 智能体团队看板：需求与 Bug 的文件化管理、Agent TDD 开发流程、人工确认守卫与本地 Status Board 网页看板。

备选口径：保留端口提示但写成「（默认端口 8888）」——信息更直观，但源码启动的 beta 缺省 7777 与 `--port` / `ATB_PORT` 覆盖都会让固定数字再次失去意义，不推荐。

**验收**：两份文件的 description 均不含「7736」子串；采用推荐文案时与上文引文逐字一致。

### EXPECT-02 注册信息其余字段不受影响

修复只改 description 一处：两份文件的 `name`（personal / agent-team-board）、`source`（`./agent-team-board`）、`author`、`category`、`owner` 等其余字段保持原样，JSON 仍然合法。宿主按 source 安装插件的链路不变（该路径现指向 npm 全局安装目录 `/usr/local/lib/node_modules/agent-team-board`）。

**验收**：改前改后 diff 仅 description 一行；`node -e "JSON.parse(...)"` 两份文件均解析通过。

### EXPECT-03 仓库侧清单与本 Bug 口径一致（不改仓库）

本 Bug 的修复动作全部在仓库外的本机文件上，仓库源码、配置、文档均无改动。仓库侧现行描述已是正确口径，保持不动：`.codex-plugin/plugin.json`（本地端口 8888）、`.zcode-plugin/plugin.json`（不提端口）、README / GUIDE（8888）。今后若简介再提端口，必须与现行缺省端口口径一致：命令启动缺省 8888、源码启动（beta）缺省 7777、显式 `--port` 与环境变量 `ATB_PORT` 优先（REQ-20261206-002）。

**验收**：本轮修复不产生仓库内文件差异；`.codex-plugin/plugin.json` 的 8888 描述保持原样。

### 界面设计

不涉及界面改动——修复对象是市场注册文件里的简介文本，不改看板页面与任何控件。

#### 界面展示

不涉及界面改动。
