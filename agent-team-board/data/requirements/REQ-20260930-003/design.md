# 设计 — REQ-20260930-003 内测任务流程收敛：上传后下一步指引、版本号锁定版本计划、What's New 自动取 CHANGELOG 同步

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

内测推送链路（REQ-20260929-004 引入、REQ-20260930-002 增强）当前存在三处体验缺口：
上传成功后无下一步指引（用户不知道要去 TestFlight 把构建加入测试组）；推送表单版本号可随意
修改（与版本计划脱钩，有推错版本风险）；What's New 手填与项目 CHANGELOG 重复劳动且易漏同步。

## 方案

改动面集中在四层：`scripts/lib/beta-flow.mjs`（流程与纯函数）、`scripts/server.mjs`
（beta 路由）、`scripts/web/build.js`（内测页签渲染与动作）、`scripts/web/i18n.js`（中英同步）。
不动 ASC 适配器对外协议（updateBetaInfo 链路沿用），不动状态机既有状态集合。

### 1. 版本号锁定版本计划

- beta-flow 导出 `planVersionOf(v)`：`v.version`（x.y.z）优先，回退 `versionNumberOf(v.id)`
  （计划编号派生，与 publish-plan 的 `versionNumber` 同一来源链，import 自 publish-flow，
  无循环依赖）。
- beta-flow 导出 `assertPlanVersion({ given, plan })`：请求体携带非空 version 且与计划值
  不同 → 抛 `AtbError`（API 层拒改，防绕过界面直改）；一致或缺省 → 放行。
- server `/api/build/version/beta/push`：版本号改为服务端强制取 `planVersionOf(v)`，
  入参先过 `assertPlanVersion`；不再从 body 透传 whatsNew（What's New 改由 CHANGELOG
  自动同步，见 3）。计划无版本号（存量无 version 且计划号非法派生不出）→ 明确报错指引
  先在版本计划填写版本号，不再提示「请填写内测版本号」。
- `/api/build/version/beta/info` 同口径：version 强制取计划值 + 拒改；whatsNew 不再从
  body 接收，改由服务端解析 CHANGELOG 驱动（见 3）。
- fix-capabilities 自动续跑推送路径的版本号同样改取 `planVersionOf(v)`。
- 构建号维持现状：UI 无手填；服务端 `body.build ?? null` 保留（重试经版本记录
  `prev.build` 续用同一构建号，不重复上传）。

### 2. 上传成功后的下一步指引

- `betaView` 新增 `nextStep` 字段：状态为 `processing`（构建已上传）或 `testing`
  （处理完成）且 build 已知时为 `{ build, testFlightUrl, ascEntry }`（原始记录值，不做
  兜底拼接），其余状态 / 无 build → `null`；`done`（内测完成）后即隐藏——满足
  「指引在内测完成操作前持续可见」。
- build.js 内测任务卡渲染指引块：「▶ 下一步：到 TestFlight 把构建 `<build>` 加入相应
  测试组」+ 入口按钮（`testFlightUrl` 缺失回退 `ascEntry`，再缺失回退通用 ASC 入口，
  按钮文案随实际目标切换）。数据仍来自既有 `beta.links` 兜底口径，不在视图层重复实现。

### 3. What's New 自动取 CHANGELOG 同步

- beta-flow 新增纯函数 `parseChangelogSection(md, version)`（解析规则，design 阶段落定）：
  - **标题层级**：ATX 标题 `#`~`###`（1–3 级）行首匹配；
  - **版本号匹配格式**：标题文本中含「独立版本 token」——允许前缀 `v`、可选方括号包裹
    `[1.1.0]`，token 前后边界为非 `[A-Za-z0-9._-]` 字符（`1.1.0` 不误命中
    `11.1.0` / `1.1.0-beta.1` / `1.1.01`）；兼容 `## 1.0.1 标题文字`（本产品自身
    CHANGELOG 形态）、`## [1.1.0] - 2026-09-30`（Keep a Changelog）、`## v1.1.0（date）`、
    `## [1.1.0](compare)` 等变体；
  - **小节文本**：命中标题行之后，至下一个 ≤ 该标题层级（# 数不多于）的标题行之前；
    更深层级子标题（如 `### Added`）属小节内容保留；剥离尾部空行与 Markdown 链接引用
    定义行（`[x]: url`，Keep a Changelog 尾部 compare links）；
  - 多处命中取首个（CHANGELOG 惯例新版本在前）；小节文本为空 → 视为未命中；
  - 长度上限 4000 字符（ASC whatsNew 字段上限），超出截断加省略号；
  - 返回 `{ found: true, text }` / `{ found: false, text: null }`。
- beta-flow 新增 `syncWhatsNewFromChangelog({ dataDir, verId, projectRoot, version, adapter })`：
  - 未定位应用（无 sku）→ `infoSync` 置 failed 指引先推送（沿用 syncBetaInfo 语义）；
  - 项目根无 `CHANGELOG.md` → `infoSync { state: 'missing' }` 如实提示；
  - 解析未命中 → `infoSync { state: 'missing', error: '未找到 CHANGELOG 对应版本小节…' }`，
    **不调用 adapter、不写空文本、不阻塞推送**；
  - 命中 → 置 syncing → 复用 `syncBetaInfo`（沿用 updateBetaInfo 链路）→ synced /
    failed；函数自身不抛错（结果全部落 `v.beta.infoSync`）。
- `syncBetaInfo` 增加可选 `source` 参数：synced 时落 `infoSync.source`（本需求取
  `CHANGELOG · <版本号> 小节`），供前端展示同步来源。
- `runBetaPush` 到达 VALID（置 testing）后 fire-and-forget 触发
  `syncWhatsNewFromChangelog`（不 await、不阻塞推送返回；同步状态经 publish-plan
  轮询透出——既有 `infoSync.state === 'syncing'` 轮询条件继续生效；失败只落
  infoSync，不影响已推送构建）。
- 前端「同步 / 重试」入口走 `/api/build/version/beta/info`（只发 `{ id }`），即失败
  后的重试路径。

### 4. 界面（build.js 内测页签）

- 版本信息区收敛：版本号只读展示（取 `plan.versionNumber`）＋「（取自版本计划，只读）」
  标注；构建号只读展示（无值时提示「推送时自动生成」）；删除版本号输入控件与
  What's New 手填 textarea（含 `#bldBetaVersion` / `#bldBetaWhatsNew` 草稿回写与
  已发布锁控件清单条目，`betaForm` 状态随之移除）。
- What's New 展示区：同步状态（同步中 / ✓ 已同步含来源「CHANGELOG · <版本号> 小节」＋
  小节文本摘要 / △ 未找到对应版本小节 / ✕ 失败含错误摘要）＋「同步 What's New 到 ASC」
  按钮（失败态文案为「重试同步」，同一接口）。
- 推送 / 同步动作只发 `{ id }`；移除「请填写内测版本号」类前端校验 toast。
- 中英文同步：新增 / 变更文案全部登记 `scripts/web/i18n.js`（静态 EN / 动态
  EN_DYNAMIC），随界面移除的旧词条一并清理。

### 开源选型（REQ-20260909-015）

CHANGELOG 解析（几百行 Markdown 的标题级小节切分）为单文件、规则明确的轻量文本处理，
npm 无须引入整库（markdown AST 解析器如 marked / remark 为重量依赖且引入 HTML 渲染
语义，与「纯文本提取」目标不符）；自研一个纯函数（约 30 行，含边界与截断规则）引入
成本低于引入并维护依赖，故自研。未引入开源库，不创建 licenses.md。

## 风险与边界

- **解析规则宽松性**：标题层级限定 1–3 级 ATX、版本 token 边界化匹配，覆盖主流格式
  （Keep a Changelog / 本产品自身 / 常见 `v` 前缀）；非常规格式（版本号写在正文、非
  ATX setext 标题）按「未找到小节」如实提示，不阻塞推送主流程。
- **不阻塞原则**：CHANGELOG 缺失 / 未命中 / 同步失败均只落 `infoSync` 展示态，推送
  与已上传构建不受影响；不写空文本到 ASC。
- **兼容性**：`betaView` 仅新增字段；`runBetaPush` / `syncBetaInfo` 保持既有签名
  （新增参数全部可选），存量调用（fix-capabilities 自动续跑、既有测试）零回归；
  `infoRoute` 返回值从原始 beta 记录改为 betaView 视图（前端只读 `infoSync`，字段
  透传一致）。
- **已发布锁定**：版本只读展示与移除输入控件不改变已发布写守卫语义（按钮仍在
  已发布锁清单内）。
