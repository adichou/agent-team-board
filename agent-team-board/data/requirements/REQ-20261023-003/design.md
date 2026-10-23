# 设计 — REQ-20261023-003 对齐浏览器版的界面可见的功能，移植到 JavaFX 版。包括需求，发布，任务，命令和设置的所有界面可见的功能

> 由 Agent 在 /dev 开发前补充，人可随时批注。
> 按人工决策（2026-10-23）：q1=A 沿需求模块先例纯 Java 重写业务逻辑；q2 允许按模块/批次分轮实施；
> q3 真实验收环境可用。本文随批次追加，本轮为「命令」模块批次。

## 背景

REQ-20261023-001 已建立 desktop/ MVVM 工程基线（board.core 规则/数据层 + board.vm 视图模型 +
board.ui JavaFX 布线；TestNG + JaCoCo board.core/board.vm 分支 100% 门禁）。本单在其上分轮把浏览器版
（scripts/web/）界面可见功能迁移到 JavaFX；本轮批次 = 命令模块（对应 done 单 REQ-20260920-004、
BUG-20260921-009、BUG-20260921-010、REQ-20260922-001，逐单对照见 alignment.md）。

## 方案

（技术选型、接口设计、影响面）

### 本轮批次：命令模块（q1=A 纯 Java 重写）

**数据与清单**
- 命令清单载体为结构化资源 `desktop/src/main/resources/board/cmd/cli-commands.json`
 （全量命令 + agentOnly/danger/serve/disabled/needsBoard/options/args 元数据，13 分组 64 命令），
  由 `board.core.CliRegistry` 装载（容错：损坏/非数组/坏记录跳过）。与 Node 唯一事实源
  `scripts/lib/cli-registry.mjs` 的同步性由 npm 门禁测试 `java-desktop-req-20261023-003.test.mjs`
  双向结构化比对兜底（G2，同 req-20260920-004「注册表↔CLI 双向同步」思路）——Java 侧不手抄漂移。
- 浏览器「经 /api/cli/commands 拉清单」的加载/失败态在桌面不适用（本地编译内数据，无网络读取）；
  白名单校验（`validateRunRequest`：精确命中、agentOnly/disabled 拒绝、args 逐项字符串、
  `--dir` 注入校验、必填位置参数/带值旗标）、可见清单过滤（`visibleGroups`）、参数装配纯函数
 （buildArgs/previewText/missingRequired）均 1:1 移植为 Java 语义。

**执行**
- `board.core.CliRunner`：`node <atb.mjs> <tokens> <args> --dir <项目根>`，cwd=项目根，参数数组不经
  shell 拼接；stdout/stderr 并发排空、单流 512KiB 截断（丢弃字节数统计，无分支实现）；per 项目内存
  互斥（冲突如实反馈不派生进程）；拉起失败/中断收尾不悬挂。桌面在后台线程等待子进程收敛（无 HTTP
  轮询，不存在「服务重启结果未知」态）；worker/apply 执行器注入（UI 用后台线程 + FX 线程，测试同步）。
- `board.core.AtbLocator`：沿项目根 → 进程工作目录向上定位 `scripts/atb.mjs`，未命中如实禁用执行
  并提示（不虚构执行能力）。

**最近执行持久化（BUG-20260921-010 桌面对应）**
- `board.core.CommandRecents`：按项目存 `agent-team-board/runtime/desktop/cmd-recents.json`
 （runtime 本地留存、不进 git，语义对齐浏览器 localStorage 客户端本地存储）；按命令去重前 10、
  仅成功计入、逐记录校验、损坏回退空、保存失败静默降级会话内行为；残留隐藏命令记录忽略不删除
 （REQ-20260922-001）。

**视图模型与界面**
- `board.vm.CommandsViewModel`：左缘页签（最近执行默认/全部命令）、搜索（命令名+说明包含匹配、
  分组内无匹配隐藏分组）、选择/回填（换命令重置参数、同命令保留）、执行前控制态（必填缺失/
  needsBoard 引导/在途禁用同一口径）、高危确认挂起（取消保留参数）、执行收敛（历史 20、成功记
  最近执行并持久化、conflict/spawnError/非零退出反馈）、迟到结果代际守卫（项目切换后只入会话内
  历史，不写新项目最近执行）。
- `board.ui.CommandsPane`：左（页签+搜索+平铺分组列表/最近执行列表）右（说明/参数表单/预览/告知/
  执行行/输出区/执行历史）布局对齐浏览器 commands 模块；高危确认用 JavaFX Alert（完整命令 + 取消
  参数保留）；仅布线不进门禁（沿用 REQ-20261023-001 design 口径）。
- `App.java`：顶栏新增模块页签（需求/命令，只列已实现模块，不新增空页签），主体按模块切换；
  命令模块经 BoardViewModel.projectRoot 监听共享项目上下文。

**测试与门禁**
- TestNG：C1-C10（core）/V1-V7（vm）见 test-cases.md；mvn verify 内 JaCoCo 断言
  board.core/board.vm 全类分支 100%（本轮新增 5 类自动入册）。
- npm 门禁 `scripts/tests/java-desktop-req-20261023-003.test.mjs`：G2 注册表双向同步 + G1 mvn verify
  与 jacoco.csv 自证（本轮新增类零漏分支断言）。

**风险与边界**：跨端并发（桌面与 serve 同时对同项目执行命令）无跨进程互斥——与浏览器多实例间口径
一致，数据完整性由既有原子写/锁机制保证；命令执行语义不绕过状态守卫（网页/桌面均为人工入口，
Agent 权限边界不变）。

### 开源选型（REQ-20260909-015）

本轮未引入新依赖：复用 REQ-20260923-001 既定 JavaFX 25（GPL-2.0 CPEx，人工批准例外，见该单
licenses.md）、Jackson 2.18（Apache-2.0）、TestNG（Apache-2.0）、JaCoCo（EPL-2.0 构建工具不入产物）。
自研理由：命令清单/白名单/执行编排为本仓库自有业务规则（cli-registry 同构移植），无合适第三方库；
清单同步测试为自有测试体系。未新增开源库，不新建 licenses.md。

## 风险与边界
