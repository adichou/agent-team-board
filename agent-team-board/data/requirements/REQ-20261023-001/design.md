# 设计 — REQ-20261023-001 使用 Java+JavaFx 重写，先实现需求管理模块

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

现有实现为 Node.js 本地服务（scripts/server.mjs）+ Web 页面（scripts/web/）+ Electron 壳。
本单用 Java + JavaFX 重写桌面应用，首期交付需求管理模块（六档浏览、登记与维护、人工状态操作、
详情与文档、外部刷新反馈），并在首期一并纳入人工确认的 AI 分析/开发快捷入口、文档讨论、
待决作答、结构化测试证据与提交面板（q3 决策「都要」）。

## 人工定界结论（开发前落档，run-20261023-446 第 1 轮 hold 决策，2026-10-23 人工已答）

| # | 待确认事项 | 人工结论 |
| -- | ---------- | -------- |
| q1 | 平台与工具链 | 目标 OS 为 macOS（最低版本按业界建议，当前取 macOS 13+）；JDK 25；JavaFX 使用配套 25.x；构建工具 Maven（本地已装 3.8.5）。安装包/运行时交付：首期 `mvn javafx:run` / `exec:java` 启动，打包（jlink/jpackage）不在本单范围。 |
| q2 | 架构共存 | **完全替代**：Java 版是全新独立应用程序（desktop/ Maven 工程），与现有 Node 服务/CLI 进程隔离，不共享端口与进程；只在功能与**磁盘数据格式**上对齐——直接读写同一 `agent-team-board/data/`（用户文档）与 `agent-team-board/runtime/`（状态/账本）分域数据，格式逐字段兼容（未知字段原样保留往返），与旧 CLI 并用不冲突（沿用既有锁与原子写约定）。旧版回退：Java 版不写任何新格式字段，Node 版可继续打开同一项目。 |
| q3 | 首期范围 | AI 分析/开发快捷入口、文档讨论、待决作答、结构化测试证据、提交面板**全部纳入首期**。 |
| q4 | 开源合规 | OpenJFX（GPL-2.0 with Classpath Exception）允许例外引入，条目目录记 licenses.md。 |
| q5 | 测试口径 | Java 代码的 TDD 与分支覆盖率门槛**重设 Java 体系**（见下）；JavaFX 依赖经中国镜像（阿里云 Maven 镜像）拉取。 |

## 方案

### 工程与依赖

- 新建 `desktop/` Maven 单模块工程（`desktop/pom.xml`）：JDK 25（`maven.compiler.release=25`），
  JavaFX 25.0.x（javafx-base/graphics/controls，`mac` classifier 原生包）。
- 依赖经阿里云镜像拉取：pom 内 `<repositories>/<pluginRepositories>` 指向
  `https://maven.aliyun.com/repository/public`（q5 决策；本机联网构建即走镜像，不依赖全局 settings）。
- 运行依赖：OpenJFX（q4 例外）、Jackson databind（Apache-2.0，白名单）——JSON 读写。
- 测试依赖：TestNG（Apache-2.0，白名单；JUnit 为 EPL-2.0 不在白名单故不选）、
  JaCoCo（Apache-2.0）覆盖率与门禁。licenses.md 记录全部引入项。
- `desktop/target/` 入根 .gitignore；`desktop/` 其余源码进 git。

### 架构（MVVM，逻辑与 UI 分层）

```
desktop/src/main/java/board/
  core/   纯逻辑层（不 import JavaFX）——移植 scripts/lib/core.mjs 等的规则与数据层
  vm/     视图模型层（仅用 javafx.beans 属性，可在无工具包环境跑单测）
  ui/     JavaFX 视图（Stage/Scene/控件装配；只做布线，不含业务分支）
```

- `board.core`（移植口径与既有 Node 实现逐条对齐）：
  - 常量与纯规则：`Lanes`（六档派生：in-progress 按 `agentCompletedAt` 分 developing/confirming）、
    `TransitionRules`（TRANSITIONS + 网页人工操作白名单 boardTransitionAllowed：submitted→accepted、
    accepted→planned/submitted、planned→accepted、in-progress→done/planned、done→in-progress）、
    `SortKeys`（updated/created 升降 + id-asc，同值回退单号）、`SearchRules`（去空白、id/标题包含匹配、
    已完成档默认最近 100 + 截断提示、关键词可搜更早）、`TitleRules`（去空白非空、≤120 码位）、
    `AttachmentRules`（≤9 张、图片白名单、单张 ≤8MB、防穿越名、同名加序号、README 引用行）。
  - 数据层：`BoardPaths`（板根向上定位、status 落 runtime/status/）、`JsonUtil`（原子写 tmp+rename；
    未知字段保留）、`Locks`（O_EXCL + 过期接管）、`IdGenerator`（config.lock + 按日计数器 REQ/BUG-YYYYMMDD-NNN）、
    `StatusStore`/`ItemRepo`（listItems 含需求内嵌 Bug 与独立 Bug、getItemDetail、resolveItemDir、
    createItem（模板四件、创建并接受失败回滚）、editItem/renameItem（仅 submitted、描述节整节替换、
    文档首行标题同步）、deleteItem（仅 submitted、下属 Bug 阻止）、setStatus（状态机 + hold 完成防呆与
    force 越过、退回已计划 hold 拦截、完善中不可驳回、锁与 agentCompletedAt 清理、refine 索引钩子、
    默认 note）、readDoc（.md 白名单 + 防穿越）、orderedDocs（四件套顺序 + 附加文档，排除留痕文档））。
  - 账本层：`RefineStates`（runtime/refine/states.json 三态）、`HoldStore`（runtime/holds/holds.json：
    active/unanswered、作答、复工（in-progress→planned 专用通路）、作废、随完成闭环）。
  - 聚合层：`BoardService`（项目三态：无项目/未初始化/已接入；badges：accepted→refineState、
    holding→hold 概要）、`BatchOperations`（当前档内勾选逐项接受/移入/移出/驳回，逐项成功/失败，
    部分失败不谎报全成功）、`ProjectRegistry`（~/.agent-team-board/projects.json，注册/移出/removed 闸门/
    默认播种）、`GitTrail`（创建/删除留痕提交 `doc: 创建条目|删除待接受条目 <单号>`，只 commit 不 push、
    非 git/无差异跳过、失败区分数据与留痕；itemCommitStatusIndex 宽口径主题含单号即关联）。
  - 模块功能（q3）：`Prompts`（AI 分析调度提示词 / AI 开发调度提示词，与 Node 版 generatePrompt /
    buildRefinePrompt 同文；复制即用）、`Discussions`（runtime/discussions/：清单/详情/轮次纪要读取、
    启动与收尾提示词、发起收尾、归档确认）、`TestingEvidence`（条目目录 tests/*.json + coverage/summary.json，
    ok/partial/broken 状态如实标记）、提交面板数据源即 `GitTrail.itemCommitStatusIndex`。
- `board.vm.BoardViewModel`：项目切换代际令牌（迟到的读取结果不覆盖新项目）、忙碌态与重复提交阻断、
  失败保留输入可重试、表单校验结果、按状态计算可用操作（用 core 规则，不含 UI 分支）。
- `board.ui.App`：顶部产品/项目与完整路径/新建/刷新；左侧六档计数；中部搜索+排序+列表（截断横幅、
  批量勾选条）；右侧详情（元信息、README/design/test-cases/test-report 切换与缺失提示、附件预览重试、
  合法操作按钮、待决作答、提交面板、测试证据、讨论、AI 快捷入口）；新建/编辑右面板；窄窗纵向堆叠；
  加载/保存走后台线程不冻结 UI；键盘可定位字段与按钮。

### 数据与权限兼容（对齐 README「数据与权限兼容」）

- 只读写 `agent-team-board/data/` 与 `agent-team-board/runtime/` 既有格式；status.json 未知字段往返保留；
  不静默迁移/重建用户数据；创建/删除留痕提交与 CLI 同口径（数据成功但留痕失败时明确区分，不提示重复创建，
  不自动 push）。
- 接受/计划/确认完成仅由本应用的人工界面触发（与网页端同口径）；Agent 认领/上报流程不变，
  桌面端不提供绕过锁、待决与状态守卫的入口（完善中驳回、待决未答确认完成等拦截与二次确认逻辑移植）。
- 六档为展示分类，不新增持久状态；待测试 = in-progress + agentCompletedAt。

### 风险与边界

- 打包（jlink/jpackage、签名、安装包）与 macOS 原生材质（Liquid Glass）不承诺，后续单独立。
- 批量执行/派发引擎（spawn 子代理进程）不在首期：AI 入口以「生成调度提示词 + 复制」形态提供
  （与网页「复制提示词」同口径），不伪装已自动派发。
- UI 层（board.ui）不含业务分支、只做布线，不纳入 JaCoCo 门禁范围（见下）；其行为验收依赖编译 +
  逻辑层用例 + 人工启动核对（`mvn -f desktop/pom.xml javafx:run`）。

## Java TDD 与分支覆盖率体系（q5 决策落档）

- 测试框架 TestNG（Apache-2.0）+ JaCoCo `check` 规则：`board.core.*` 与 `board.vm.*` 包
  **BRANCH CoveredRatio = 1.0**（`desktop/pom.xml` jacoco-check `BUNDLE`/`BRANCH` 规则 + includes），
  `mvn verify` 低于 100% 即构建失败——门禁落在构建系统内，自证退出码即证据。
- `board.ui` 排除门禁：视图类仅装配控件与绑定（业务条件一律下沉 core/vm 规则），JaCoCo excludes
  `board/ui/*`；设计上保证「任何 if/switch 不出现在 ui 包」。
- 仓库统一入口：`npm test` 全量新增 `scripts/tests/java-desktop-req-20261023-001.test.mjs`
  （文件按 REQ-20261021-011 口径**无函数定义**、顶层直线断言，新增文件函数覆盖率要求天然满足）：
  校验 JDK 25 与 mvn 存在 → 执行 `mvn -f desktop/pom.xml verify`（断言退出码 0）→
  解析 `desktop/target/site/jacoco/jacoco.csv`，断言 core/vm 各类 `BRANCH_MISSED == 0`。
  冷缓存首次构建可能超过单文件 180s 上限，run-all 自带失败重试一次兜底；本机已预热情境为目标态。
- 用例先落 `test-cases.md` 再实现（先红后绿）；Java 侧红 = 用例先行、实现未落编译失败，绿 = mvn verify 通过。

**开源选型（REQ-20260909-015）**：引入 OpenJFX 25（人工批准例外，GPL-2.0 with Classpath Exception
 不在白名单）、Jackson 2.x（Apache-2.0）、TestNG（Apache-2.0）、JaCoCo（Apache-2.0，构建期）；
licenses.md 见条目目录。未 vendor 任何库源码；数据层/规则层为对既有自有 Node 实现的移植自研。
