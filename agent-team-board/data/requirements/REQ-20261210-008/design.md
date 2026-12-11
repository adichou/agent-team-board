# 设计 — REQ-20261210-008 标准模式的反馈按钮要支持截图功能

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

反馈面板（REQ-20261126-002）目前只能提交类型 / 标题 / 描述，无法附截图；界面类反馈缺少关键上下文。仓库里已有两块可直接复用的能力：

- **前端截图区**（「＋ 新建」表单，REQ-20260909-009 / REQ-20260910-015 / REQ-20260910-017）：`scripts/web/index.html` 的 `#fShotRow` 截图区（计数 / 上传按钮 / 隐藏多选文件入口 / 缩略图列表 / 空态提示 / 错误行），`scripts/web/app.js` 的 `f_addShotFile` / `f_renderShots` / 大图预览层 `#shotPreview`，`scripts/web/actions/items.mjs` 的 `shotValidate`（白名单 / 8MB / 9 张）与 `f_itemAttachmentSupport`（服务能力预检）。
- **服务端附件落盘**（`scripts/lib/core.mjs` 的 `i_createItem`）：已接受 `attachments = [{ name, dataBase64 }]`，先全量校验再写 `<条目目录>/attachments/`（同名加序号不覆盖），README 描述 / 现象节末尾按添加顺序追加 `![截图](attachments/<文件名>)` 引用行。

缺口只有两处：`POST /api/feedback` 通道不透传附件；反馈面板没有截图区。

## 方案

（技术选型、接口设计、影响面）

**总原则**：反馈截图与「＋ 新建」表单同口径——同一套校验规则、同一套落盘与引用行规则、同一套预检思路，不另造第二套口径。

1. **前端界面**（`scripts/web/index.html` + `scripts/web/app.js`）：
   - 反馈面板表单描述字段后新增截图区，元素 id 用 `fbShot*` 前缀对齐新建表单 `fShot*`：`#fbShotRow / #fbShotCount / #fbShotPick / #fbShotFile / #fbShotList / #fbShotEmpty / #fbShotError`；列表项沿用 `.shot-item` 结构与样式。
   - 草稿独立于新建表单：反馈面板维护自己的截图列表（不混入 `state.newForm`），随面板打开复位、提交成功清空；校验复用 `items` 域 `shotValidate` / `shotPasteName` / `shotSizeText` 等既有纯规则，不复制逻辑。
   - 大图预览复用既有 `#shotPreview` 层，数据源按当前打开的面板切换（反馈面板 / 新建表单）。
   - 粘贴接线：现有全局 paste 监听只认新建面板（`#modalWrap`），为反馈面板补一条同规则的分支（面板打开时粘贴图片入列，`paste-<时间戳>.<扩展名>` 自动命名）。
2. **前端数据层**（`scripts/web/actions/items.mjs`）：
   - `f_submitFeedbackItem` 透传 `attachments`：`{ name, base64 }` 映射为 `{ name, dataBase64 }`（与 `f_submitNewItem` 同一映射），随 `POST /api/feedback` 一次提交。
   - 带截图提交前沿用 `f_itemAttachmentSupport` 思路做能力预检（探针命中「未知接口」= 服务进程早于本功能上线 → 拒绝提交并给重启指引）。**探针对象建议指向本单新增的反馈能力探测端点**（见下），比沿用条目附件探针更准确：只靠条目附件探针会放过「支持条目附件但不支持反馈截图」的中间版本服务，截图仍会被静默丢弃。
3. **服务端**（`scripts/server.mjs`）：
   - `f_submitFeedback` 接收 `body.attachments`，校验为数组后原样传给 `i_createItem`（校验、落盘、README 引用行全部由既有逻辑完成，服务端无需新写附件代码）。
   - 新增只读探测端点（建议 `GET /api/feedback/capability`，返回 `{ ok: true, shots: true }`；旧服务未注册该路由，落进统一「未知接口」404 兜底）——前端预检用它判定；替代方案（健康载荷 `health.feedback` 增加能力标记）也可，以开发最小改动为准，规格只约束可观察行为：旧服务带截图提交被拦截、零创建请求、给自愈指引。
4. **i18n**（`scripts/web/i18n.js`）：新增反馈截图空态提示词条（中文原文为键 + 静态精确 EN）；「上传图片 / 查看大图 / 移除 / 双击查看大图」与格式、大小、张数校验文案沿用既有词条（已覆盖英文），不重复登记。跑 i18n 相关测试（BUG-20260912-001 口径）。
5. **请求体上限**：附件走 base64 内嵌 JSON，既有 12MB 上限已为此放宽（`f_readBody` 附件口径注释），无需再改；超限请求由既有上限拒绝。

**影响面**：`scripts/web/index.html`（反馈面板表单）、`scripts/web/app.js`（截图区渲染与反馈提交流）、`scripts/web/actions/items.mjs`（反馈提交薄壳透传附件 + 预检）、`scripts/server.mjs`（`f_submitFeedback` 收附件 + 探测端点）、`scripts/web/i18n.js`（新词条）、`scripts/web/style.css`（如截图区样式需少量反馈面板适配）。新建表单与既有反馈行为（自动日志、目标校验、标题必填、复制反馈信息）不改动。

**开源选型（REQ-20260909-015）**：本单不引入任何新的开源库——所需能力（文件读取 FileReader、粘贴 DataTransfer、base64 编码、附件落盘）均为浏览器 / Node 标准能力，且项目内已有完整实现可复用；无合适第三方库可选，引入成本高于复用既有实现。不新增依赖，无需更新 licenses.md。

## 风险与边界

- **旧服务静默丢图**：页面资产按磁盘即时读取，npm 升级原地换文件后可能出现「新页面 + 旧服务进程」；带截图提交前必须预检（SC-08），拦截后给 `atb serve` 重启指引，绝不静默丢截图。
- **同名冲突**：两张同名截图由服务端既有「同名字动加序号不覆盖」兜底；README 引用行按落盘最终名生成，不冲突。
- **大图与多图**：单张 8MB、共 9 张沿用新建表单上限；超限在入列前被拒（SC-07），不会形成超大请求；极端 base64 体积超 12MB 请求体上限时由既有上限拒绝并提示（属既有口径，不单独立规格）。
- **beta 模式**：无反馈入口（既有 SC-02 / SC-08 口径），本功能天然不受影响，无需新增模式分支。
- **提交并发**：提交中禁用提交与移除（busy 口径），防止截图在途被改导致请求与界面不一致；失败后全部保留可重试（SC-09）。
- **待确认**：反馈截图是否需要在「复制反馈信息」纯文本里体现（当前口径：文本不携带截图，仅提示随单提交；如需携带图片链接待目标可识别场景讨论，不影响本单验收）。

## 实施记录（2026-12-11，dev-loop / run-20261211-918）

按本方案完成实现，本单 10 例中 9 例绿灯；SC-06 一例因已确认用例夹具无法被浏览器解码交回分析（见下「SC-06 交回分析」）。验证留痕在 `agent-team-board/runtime/dispatch/runs/run-20261211-918/`。

### 实际改动

- **服务端 `scripts/server.mjs`**：`f_submitFeedback` 接收 `body.attachments`（数组原样透传，缺省 / 非数组按无截图），校验、按字节落盘 `attachments/` 与 README 引用行全部复用 `i_createItem` 既有逻辑，非法附件在占号前整单拒绝；新增只读探测端点 `GET /api/feedback/capability`（返回 `{ ok: true, shots: true }`），旧服务未注册该路由时落统一「未知接口」404 兜底。
- **数据层 `scripts/web/actions/items.mjs`**：`f_submitFeedbackItem` 透传 `attachments`（`{ name, base64 }` → `{ name, dataBase64 }`，与 `f_submitNewItem` 同一映射）；新增 `probeFeedbackCapability` / `feedbackShotSupport`（探针命中「未知接口」= false；2xx / 业务 4xx / 网络异常保守放行，与条目附件预检同口径），已登记进 `i_itemsActions` 导出面。
- **状态层 `scripts/web/actions/app.mjs`**：新增反馈截图草稿族 `feedbackShotDraft / setFeedbackShotBusy / resetFeedbackShotDraft / addFeedbackShot / removeFeedbackShot / feedbackShotControls`（`state.feedbackForm`，独立于新建表单 `state.newForm`；校验复用 `prepareShot` → `shotValidate` 同一套规则），已登记进 app actions 导出面。
- **界面 `scripts/web/index.html` + `scripts/web/app.js`**：反馈面板描述字段后新增 `#fbShotRow` 截图区（计数 / `#fbShotPick` / 隐藏多选 `#fbShotFile` / `#fbShotList` / `#fbShotEmpty` / `#fbShotError`，样式复用 `.field` / `.shot-item` / `.shot-head`）；`f_fbRenderShots` 等渲染与新建表单同款；大图预览复用 `#shotPreview`，数据源经 `f_shotPreviewShots` 按当前打开面板切换（反馈面板优先）；粘贴接线在既有全局 paste 监听里加反馈面板分支（同规则、`paste-<时间戳>.<扩展名>` 自动命名）；面板打开复位草稿并清理预览层、关闭同步清理预览；提交流：带截图先 `feedbackShotSupport` 预检，命中「未知接口」在面板错误行（`#fbErrorText`）展示「反馈未提交：看板服务版本过旧…atb serve…」并零创建请求，成功清空草稿并关面板，失败保留全部输入与截图可重试，提交中移除按钮随忙态禁用。
- **文案 `scripts/web/i18n.js`**：新增静态词条 3 条——「截图」（Screenshots）、「粘贴或选择图片，随反馈一并提交（png / jpg / webp 等，单张 ≤ 8MB）」、「反馈未提交：看板服务版本过旧，提交会丢弃截图。请在终端运行 atb serve 自动重启过旧服务，然后重试」；上传 / 查看大图 / 移除 / 双击查看大图与三类校验文案均沿用既有词条。

### 与设计文档的两处落点说明

- **拦截与失败提示展示在 `#fbErrorText`（面板错误行）而非 `#fbShotError`**：SC-08 / SC-09 已确认用例断言的就是 `#fbErrorText`（`f_FB.error`）；规格清单 SC-08 / SC-09 只约束「面板内提示」不钉元素，`#fbShotError` 按用例口径只承担入列校验提示（SC-07 / SC-10）。实现以已确认用例为准，此处留痕说明差异来源。
- **探测端点采用方案 3 的 `GET /api/feedback/capability`**（与规格 SC-08 探测契约一致），未动健康载荷。

### 验证结果

- 红灯先行：实现前本单用例 10 例全红（红灯点 = `#fbShotRow` 缺失），退出码 1。
- lint：`npx eslint scripts/server.mjs scripts/web/actions/items.mjs scripts/web/actions/app.mjs scripts/web/app.js scripts/web/i18n.js --max-warnings 0` → 0 错误 0 警告。
- 本单用例：实现后 9 pass / 1 fail（SC-06，见下节）；反馈渠道既有用例 12/12 通过、新建表单截图与预览既有用例 16/16 通过（共享代码无回归）、i18n 相关测试 13/13 通过。

### SC-06 交回分析（用例夹具缺陷，非实现缺陷）

SC-06 夹具为「SVG 字节 + `image/png` MIME」（`d.png`），FileReader 产出 `data:image/png;base64,<svg 字节>`；Chromium（lite-browser 同引擎）按 PNG 解码失败触发 `error`，既有 `#shotPreview` 预览层按既有失败态契约把内容区替换为「图片无法加载 + 重试」，故「`#shotPreviewBody img` 可见」在遵守规格（复用既有预览层）的任何实现下都无法满足。独立探针实测：同字节声明 `image/svg+xml` → load，声明 `image/png` → error。旁证：新建表单预览既有用例（真实 svg 夹具）本轮通过，预览层实现无缺陷。按「开发不得删改已确认用例」铁律交回分析修订夹具（建议与新建表单预览用例同口径：`d.svg + image/svg+xml`，同步改断言中的 d.png 字样，或改用真实 PNG 字节）。完整证据见 run 目录 `finding-sc06-fixture.md`。

### 复工验证（2026-12-11，dev-loop / run-20261211-929）

重分析已按上述建议修订 SC-06 夹具（`d.svg` + `image/svg+xml`，断言文案同步 d.svg、断言意图不变），工作区合入 dev 最新无冲突，业务实现未再改动。验证结果：lint（server / items / app / app.js / i18n.js / 本单用例文件，`--max-warnings 0`）0 错误 0 警告；本单用例 `node --test scripts/tests/ui/requirements/feedback-shot-req-20261210-008.test.mjs` 10 pass / 0 fail、退出码 0。
