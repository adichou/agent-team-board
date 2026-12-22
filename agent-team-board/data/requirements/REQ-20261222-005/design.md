# 设计 — REQ-20261222-005 构建一致性检查的端口探测去硬编码，并优先探测 beta 模式端口

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

调度执行入口（合回、全量测试、自动提交）在 `scripts/lib/build-consistency.mjs` 里探测本机看板服务做构建同源比对。原实现有两处问题（README「背景与痛点」，2026-12-22 实测事故为动机）：

1. **端口写死**：`f_BOARD_PORTS = [8888, 7777]` 是一份独立字面量数组，与 `scripts/lib/launch-mode.mjs` 的 `i_modeDefaultPort`（beta 7777 / default 8888）重复维护，改缺省端口时两处会漂移。
2. **顺序固定**：探测先 default（8888）后 beta（7777），不看模式——两个模式的服务并存且都登记同一项目时，永远选中 default 服务做比对；实测里 8888 是旧全局安装目录启动的服务（自报构建根在磁盘上已不存在），7777 才是当前源码目录的服务，CLI 与 7777 同源却被判「构建不一致，已拒绝合回」。

## 方案

（技术选型、接口设计、影响面）

- **端口序列改为每次探测现取**：删除 `f_BOARD_PORTS` 字面量，新增文件私有 `f_boardPorts()`，返回 `[ATB_PORT（合法时最优先）, i_modeDefaultPort('beta'), i_modeDefaultPort('default')]`；`i_assertDispatchBuildConsistency` 的探测循环改为沿该序列遍历。缺省端口从此只在 launch-mode 定义一处，build-consistency 不再保留端口字面量（SPEC-01 / SPEC-02）。
- **ATB_PORT 合法性口径（SPEC-03）**：文件私有 `f_envPortOf()` 读 `process.env.ATB_PORT`，`Number` 转换后必须是 1–65535 的整数才参与探测（与 serve 命令解析端口的 `Number(...)` 语义一致）；未设置、空串、非数字、非整数、0、负数、超范围一律返回 null 忽略，不报错、不影响后两个端口。serve 还接受 `--port` 参数，那个端口号只存在于当次启动参数里、其他 CLI 执行看不到，不参与探测（README 已知限制）。
- **每次调用现取、不在模块加载期固定**：build-consistency 是进程级单例模块（同一进程串行处理多个执行的调度入口），执行侧环境可能不同；加载期固定会把首个执行的环境固化到后续执行，也给测试世界（同进程多世界）留坑。
- **探测与比对逻辑不动（SPEC-04）**：仍沿端口依次 `f_probeBoardHealth`，第一个承载本项目（health.projects 含项目根）的服务决定结论；探测按端口做、不判模式——服务自报的 `build.root` 才是同源比对依据。命中异构服务仍走既有 `f_mismatchError`（文案点名服务端口与两侧构建根），ATB_PORT 命中时自然点名该端口。
- **头注释同步（SPEC-05）**：「探测本机两个模式的缺省端口（default 8888 / beta 7777）」改为如实描述（ATB_PORT 优先 + launch-mode 模式缺省端口 beta 在前），注释不复述具体端口号——单点定义在 launch-mode，复述数字会重新引入第二处来源。
- **接口面不变**：无新增 / 修改 / 删除公开或 i_ 导出（`f_envPortOf`、`f_boardPorts` 均为文件私有 f_）；launch-mode 只读不改。叶子属性保住：launch-mode 只依赖 lite-fs 与 node:path，不会把依赖环带回 build-consistency（SC-01 的真实命令冒烟守护这一点）。
- **测试装配**：新用例文件 `scripts/tests/bin/tasks/build-consistency-port-probe-req-20261222-005.test.mjs`，夹具沿既有 BUG-20261218-013 用例同款（mock agent 内存 Git 世界 + lite-http / lite-server 内存假服务，不触真实端口）；执行侧环境变量经 mock agent 宿主环境注入（适配器 env 不继承测试进程环境——宿主工具 spawn 的 env 即 adapter env，BUG-20261217-026 同款）。静态结构守卫用 espree（既有 dependencies，纯逻辑库直接使用）做 AST 字面量扫描。

**开源选型（REQ-20260909-015）**：本单不引入任何新依赖（自研理由：改动是既有模块内部的小规模重构，无合适的现成库对应「本仓两模块间的单点取值」这种仓内约定）；测试使用的 espree 已在 dependencies（1.3.0 清单既有），未使用新开源库、不创建 licenses.md。

## 风险与边界

- **ATB_PORT 覆盖不了 `--port` 显式端口**（README 已定案的已知限制）：显式端口只存在于当次启动参数，其他执行探测不到，服务放行口径不变。
- **beta 端口先探的延迟面**：beta 端口被无关进程占用且不应答时，探测超时 1.5 秒后回落 default——与既有超时口径一致（EXPECT-05：不给放行路径增加可感知延迟）。
- **ATB_PORT 与模式缺省端口取值相同**：探测命中即返回，重复项无副作用，不去重。
- **真实服务隔离**：开发机 7777 有正在使用的看板服务，全部用例经 lite-http / lite-server 内存世界挂虚拟服务，不触真实 8888 / 7777。

## 开发轮记录（2026-12-22，owner zcode-probe-beta-first）

- **红灯**：4 条新增用例在 dev 版实现（`git checkout --` 还原）上实跑：# tests 4 / # pass 0 / # fail 4——SC-01 红在源码字面量扫描得 [8888, 7777]，SC-02 / SC-03 / SC-04 各红在「应拒绝（实际退出码 0）：merged=1」（旧实现先探 default、忽略 ATB_PORT）。换本单实现后同一份用例代码 4 例全绿。
- **实现**：`scripts/lib/build-consistency.mjs`——删 `f_BOARD_PORTS` 字面量；新增文件私有 `f_envPortOf()` / `f_boardPorts()`（每次调用现取）；导入 `i_modeDefaultPort`；探测循环沿 `f_boardPorts()` 遍历；头注释同步为如实描述（不复述端口号）。无其他文件改动，接口面不变。
- **测试**：新增 `scripts/tests/bin/tasks/build-consistency-port-probe-req-20261222-005.test.mjs`（SC-01 ～ SC-04，四要素注释、具名回调、断言带中文诊断）；既有 `build-consistency-bug-20261218-013.test.mjs` 8 例与 `serve-beta-mode-req-20261206-002.test.mjs` 13 例实测保持通过，均不修订。
- **验证**：`npm run lint` 0 错误 0 警告；本单关联用例（新 4 例 + 既有 17 例）全部通过。
- **全量 npm test 结果（如实记录）**：本单工作区 2490 例中 36 例失败、dev 基线（还原本单实现后同工作区实跑）40 例失败——失败清单逐例比对：本单实现下 0 个新增失败，dev 基线多出的 4 例正是本单 4 条新用例（实现前红灯语义）。36 例既有失败与本单无关（其中 3 个失败文件已在主仓 dev 同样单跑复现，与本单改动无交集）：守卫夹具 / hooks / mock-agent 集群约 30 例（报错如 Write 工具「File has not been read yet」、apply_patch 找不到补丁上下文）、skills 打包文档含完整单号（SC-PACK-01 点名 BUG-20261221-009 等轮次写入）、AGENTS.md 缺「新增、修改、删除公共接口」约定文本（REQ-20261221-005 SC-20）、eslint.config 接线与若干 ui 用例。链接本地 litenvi-node（--no-save）后该 3 文件失败不变，排除依赖版本因素。按约定不在本单修复越界问题，如实交由人工处置（建议按 /bug 另行登记排查）。
- **CHANGELOG**：按仓库既有约定不逐条目更新——CHANGELOG 仅随版本发布流程编写（近期各条目收口提交均不改 CHANGELOG，本单照此处理，版本收录时由发布检查需求统一整理）。
