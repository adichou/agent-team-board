# 测试用例 — REQ-20261210-008 标准模式的反馈按钮要支持截图功能

## 用例统计

本条目共登记 **10 例**真实行为黑盒用例（浏览器页面驱动，TDD 红灯：分析阶段登记，实现前全部为有效断言红灯，已实际运行确认 10 红 0 绿、退出码 1、stderr 干净；无占位断言、无未实现占位），全部登记在本单唯一用例文件：

- 用例文件：`scripts/tests/ui/requirements/feedback-shot-req-20261210-008.test.mjs`（ui 分区；10 个方法对应 SC-01 至 SC-10 各 1 例）。
- 各规格维度用例分布：SC-01 × 1、SC-02 × 1、SC-03 × 1、SC-04 × 1、SC-05 × 1、SC-06 × 1、SC-07 × 1、SC-08 × 1、SC-09 × 1、SC-10 × 1（组内先正常流程后异常流程；SC-01～SC-06 为正常流程，SC-07～SC-10 为异常与防呆）。
- 入口与装配（Node 测试入口口径）：真实页面经 `atb serve`（package.json `bin.atb → scripts/atb.mjs`，`uiTest.startup` 约定）启动的生产前后端，浏览器导航到业务首页 `http://127.0.0.1:{port}/`；helper 链 `i_openReqBoard → i_openBoard`（litenvi-node lite 链装配：内存卷文件系统、lite-server、共享真实浏览器、`environment.http.injectFault` 注入）。环境边界只控制文件系统、服务进程与网络故障；不 Mock 自研业务函数、不预置业务结果。
- 运行命令：`node --test scripts/tests/ui/requirements/feedback-shot-req-20261210-008.test.mjs`（实现前预期 10 例全红，退出码 1；开发实现后预期转绿）。
- lint：`npx eslint scripts/tests/ui/requirements/feedback-shot-req-20261210-008.test.mjs --max-warnings 0`——0 错误 0 警告（2026-12-11 实测）。

**用例影响**：本单为反馈面板叠加新增能力（截图添加区、入列校验、随单附件落盘、大图预览、能力预检、失败保留、中英文案），不改变反馈渠道既有行为（落单去向、Bug 日志附带、目标不可识别拒绝、标题必填、复制反馈信息）与新建表单截图行为。已核查既有用例——`scripts/tests/ui/requirements/feedback-channel-req-20261126-002.test.mjs`（反馈渠道既有用例）与 `scripts/tests/ui/requirements/requirements-create.test.mjs`（新建表单截图用例）：两者的输入、断言与预期均不受本单规格影响，**无受影响用例、无修改、无删除、无新增护栏登记**（护栏口径：无截图提交在旧服务环境照常成功等「保持不变」断言已并入 SC-08 用例的红灯路径内验证，不单独登记）。命令钩子与进程状态无涉（未使用 `t_onRun`、未改进程状态），无需额外复位登记。

**用例影响（2026-12-11 交回分析轮修订）**：开发实现就位后本单 9 绿 1 红，SC-06 红灯经开发排查为**该已确认用例自身的图片夹具无法被浏览器解码**，不是业务实现缺陷（证据：主仓 `agent-team-board/runtime/dispatch/runs/run-20261211-918/finding-sc06-fixture.md`，实施记录见工作区 design.md「SC-06 交回分析」）。按影响修订如下：

| 用例编号与名称 | 实际文件/方法 | 对应规格变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-06 反馈截图大图预览开关 | `scripts/tests/ui/requirements/feedback-shot-req-20261210-008.test.mjs` / `test_SC_06_反馈截图大图预览开关` | 规格文字不变：SC-06 预览开关行为照旧（打开显示文件名与图片、✕ / Esc 关闭、只读） | 输入夹具原为「`d.png` + `image/png` MIME + SVG 字节」：FileReader 按 MIME 产出 `data:image/png` 数据源，Chromium 强制按 PNG 解码 SVG 字节失败触发 `error`，既有 `#shotPreview` 预览层按既有失败态契约把内容区替换为「图片无法加载」并撤大图——断言「预览内容区应渲染大图」在遵守规格（复用既有预览层）的任何实现下都无法满足 | 仅改输入夹具为真实可解码组合 `d.svg` + `image/svg+xml`（与新建表单预览既有用例 `example.svg + image/svg+xml` 同口径，独立探针实测同字节 `image/svg+xml` → load）；断言文案 `d.png` 同步为 `d.svg`，断言意图与预期条目（7 条）逐字不变。开发实现已在停放工作区就位，修订后该例转绿属预期 | `node --test scripts/tests/ui/requirements/feedback-shot-req-20261210-008.test.mjs`（2026-12-11 实测 10 pass / 0 fail、退出码 0；lint 同文件 `--max-warnings 0` 0 错误 0 警告） |

其余 9 例不受影响、不改不动：SC-01～SC-05、SC-07～SC-10 的夹具虽同为「PNG 名 + SVG 字节」，但断言只核对落盘字节保真、命名、计数与文案，不依赖浏览器解码结果（开发轮已全绿），无解码诉求即无夹具缺陷。

## 具体用例

### SC-01 反馈面板提供截图添加区且随面板打开复位

完整规格文字：反馈面板提供截图添加区且随面板打开复位：默认模式非 ATB 项目看板打开反馈面板，描述字段下方有截图添加区——计数（0 / 9）、「上传图片」按钮、隐藏的多选图片文件入口与空态提示；需求与 Bug 类型下截图区均显示，不受类型切换影响；每次打开面板截图区为空（与标题、描述随打开复位同口径）。

#### 正常流程

##### SC-01 反馈面板提供截图添加区且随打开复位

场景：默认模式非 ATB 项目看板打开反馈面板，核对截图添加区元素齐全、Bug 类型下保持显示、重开面板复位为空。输入：注册表登记 /mock/project 与 /mock/atb-repo；点「反馈」打开面板 → 类型切 Bug 再切回 → ✕ 关闭 → 再次打开。预期：截图添加区 #fbShotRow 存在（红灯点：未实现时立即取值断言快速红灯）、计数 0 / 9、上传按钮与空态提示可见、隐藏文件入口存在、Bug 类型下截图区保持可见、重开面板计数复位 0 / 9。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/feedback-shot-req-20261210-008.test.mjs",
  "method": "test_SC_01_反馈面板提供截图添加区且随打开复位"
}
```

### SC-02 选择图片按规则入列并显示缩略图与移除

完整规格文字：选择图片按规则入列并显示缩略图与移除：经「上传图片」选择 1 至 9 张白名单图片（png / jpg / jpeg / gif / webp / svg / ico / bmp / avif），按添加顺序入列，每项显示缩略图、文件名与大小，计数随实际张数更新，空态提示隐藏；每项提供「查看大图」按钮与移除按钮，移除后计数同步回落。

#### 正常流程

##### SC-02 选择图片按序入列显示缩略图并支持移除

场景：经文件入口选择两张白名单图片，核对按添加顺序入列、缩略图元信息、计数与空态切换、查看大图与移除控件、移除后回落，全程零创建请求。输入：文件入口选择 a.png、b.svg → 点第一条 ✕ 移除。预期：计数 2 / 9、两条缩略图按序显示文件名、空态提示隐藏、.shot-view 与 .shot-x 各两条、移除后 1 / 9 且剩余 b.svg、全程零 POST 请求。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/feedback-shot-req-20261210-008.test.mjs",
  "method": "test_SC_02_选择图片按序入列显示缩略图并支持移除"
}
```

### SC-03 粘贴图片同样入列（自动命名）

完整规格文字：粘贴图片同样入列（自动命名）：复制图片后在反馈面板内粘贴，图片按粘贴自动命名（paste-<时间戳>.<扩展名>，与新建表单同规则）入列，与选择入口同校验、同上限。

#### 正常流程

##### SC-03 粘贴图片自动命名入列

场景：复制图片后在反馈面板内粘贴（真实 paste 事件与 DataTransfer 派发），图片自动命名入列且零创建请求。输入：页面派发含 PNG 图片文件的 paste 事件。预期：计数 1 / 9、缩略图命名匹配 paste-<数字>.png 形态、全程零 POST 请求。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/feedback-shot-req-20261210-008.test.mjs",
  "method": "test_SC_03_粘贴图片自动命名入列"
}
```

### SC-04 带截图反馈提交成功：附件按字节落盘并写入引用行

完整规格文字：带截图反馈提交成功：附件按字节落盘并写入引用行：带截图提交成功后，截图按字节原样写入 ATB 项目条目目录 attachments/（按添加顺序，同名自动加序号不覆盖），条目 README 描述节（需求）/ 现象节（Bug）末尾按添加顺序追加 ![截图](attachments/<文件名>) 引用行，引用文件名与落盘文件一致；成功提示含新单号、面板关闭；再次打开面板截图区为空（提交成功后截图草稿不残留）；当前项目零落单。

#### 正常流程

##### SC-04 带截图反馈附件按字节落盘并写入引用行

场景：带两张截图的需求反馈提交成功，从页面回显与内存卷两个项目独立观测落盘事实。输入：填标题与描述 → 文件入口按序选择 a.png、b.svg → 点「提交反馈」→ 成功后重开面板。预期：成功提示含 REQ-<当天>-001、面板关闭、attachments/ 恰有 a.png 与 b.svg 且字节与所选图片逐字一致、README 含描述原文与按序两条引用行、ATB 项目状态文件 requirement/submitted、当前项目零落单、重开面板计数 0 / 9、POST /api/feedback 恰好一次。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/feedback-shot-req-20261210-008.test.mjs",
  "method": "test_SC_04_带截图反馈附件按字节落盘并写入引用行"
}
```

### SC-05 Bug 反馈截图与自动日志共存

完整规格文字：Bug 反馈截图与自动日志共存：Bug 类型带截图提交成功，条目 attachments/ 有截图、logs/ 有自动日志附件，README 现象节同时含截图引用行与日志附件引用，两者互不影响、不互相覆盖。

#### 正常流程

##### SC-05 Bug 反馈截图与自动日志共存

场景：Bug 类型带一张截图提交成功，截图附件与自动日志附件共存且 README 两类引用齐全。输入：类型切 Bug → 填标题 → 选择 c.png → 点「提交反馈」。预期：成功提示含 BUG-<当天>-001、attachments/ 恰有 c.png 且字节一致、logs/ 恰有一个日志附件、README 现象节同时含截图引用行与日志附件引用、当前项目零落单、POST /api/feedback 恰好一次。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/feedback-shot-req-20261210-008.test.mjs",
  "method": "test_SC_05_Bug_反馈截图与自动日志共存"
}
```

### SC-06 截图大图预览开关

完整规格文字：截图大图预览开关：双击缩略图或点「查看大图」打开大图预览层，显示文件名与图片，✕ 或 Esc 关闭；预览只读，不改变截图列表、顺序与表单内容。

#### 正常流程

##### SC-06 反馈截图大图预览开关

场景：双击缩略图与「查看大图」两个入口打开预览层，✕ 与 Esc 两个出口关闭，预览只读。输入：选择 d.svg（image/svg+xml，真实可解码夹具，与新建表单预览用例同口径）→ 双击缩略图 → ✕ 关闭 → 点「查看大图」→ 按 Esc。预期：预览层打开且显示文件名 d.svg 与图片、两路关闭均生效、计数保持 1 / 9、全程零 POST 请求。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/feedback-shot-req-20261210-008.test.mjs",
  "method": "test_SC_06_反馈截图大图预览开关"
}
```

### SC-07 截图格式、大小与张数校验

完整规格文字：截图格式、大小与张数校验：非白名单类型（如 PDF）、单张超过 8MB、第 10 张均被拒；被拒项不入列、既有截图与计数不受影响，错误行就地提示（文案与新建表单同口径：仅支持 <白名单>：<文件名> / 截图 <n>MB 超过 8MB 上限（<文件名>） / 截图最多 9 张，已达上限）。

#### 异常流程

##### SC-07 截图格式大小张数校验

场景：三类不合规输入（PDF、8MB+1 图片、第 10 张）均被就地拒绝且不破坏既有截图。输入：依次尝试 document.pdf、large.png（8MB+1）、9 张 svg 通过后再加 extra.svg。预期：PDF 被拒提示「仅支持」且计数 0 / 9、无缩略图；超大图片被拒提示「8MB 上限」；第 10 张被拒提示「已达上限」且既有 9 条缩略图与计数 9 / 9 不变；全程零 POST 请求。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/feedback-shot-req-20261210-008.test.mjs",
  "method": "test_SC_07_截图格式大小张数校验"
}
```

### SC-08 服务不支持反馈截图时拦截提交并给自愈指引

完整规格文字：服务不支持反馈截图时拦截提交并给自愈指引：带截图提交前先探测看板服务能力（探测契约：只读 GET /api/feedback/capability，本功能上线的服务返回成功；服务进程早于本功能上线时该路由未注册，落进统一「未知接口」404 兜底）。探测命中「未知接口」（提交会静默丢图）时，提交被拦截、不发出任何创建请求，面板内提示引导重启过旧服务（含「运行 atb serve 自动重启」指引），标题、描述与截图全部保留可重试；不带截图的提交不做该探测、照常提交（不受旧服务影响）。

#### 异常流程

##### SC-08 服务过旧拦截带截图提交并给自愈指引

场景：注入旧服务口径（能力探测 404 未知接口）后带截图提交被拦截，输入与截图保留；移除截图后同一环境提交照常成功。输入：加截图 → 填标题 → 注入 GET /api/feedback/capability 404（once）→ 提交（被拦截）→ 点 ✕ 移除截图 → 再提交。预期：错误行含「版本过旧」与「atb serve」指引、拦截时零 POST /api/feedback、标题与截图（1 / 9）保留、无截图重试成功落单且条目目录无 attachments、重试恰好新增一次 POST。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/feedback-shot-req-20261210-008.test.mjs",
  "method": "test_SC_08_服务过旧拦截带截图提交并给自愈指引"
}
```

### SC-09 提交失败保留截图与输入，重试不重复落单

完整规格文字：提交失败保留截图与输入，重试不重复落单：提交被服务端拒绝时，错误行展示服务端文案，标题、描述与截图列表全部保留；修正后重试成功，截图随重试恰好落单一次（不重复创建条目、附件不重复）。

#### 异常流程

##### SC-09 提交失败保留截图与输入重试不重复落单

场景：首次提交被注入的服务端 500 拒绝，失败不落单且输入与截图保留；重试成功恰好落单一次。输入：加截图 → 填标题描述 → 注入 POST /api/feedback 500（once）→ 提交（失败）→ 再点提交（重试成功）。预期：错误行展示服务端文案、标题 / 描述 / 截图（1 / 9）保留、失败时两个项目均零落单且恰好一次 POST、重试成功提示含 REQ-<当天>-001 且面板关闭、ATB 项目恰一条且 attachments/ 恰一份 retry.png 字节一致、两次提交共两次 POST。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/feedback-shot-req-20261210-008.test.mjs",
  "method": "test_SC_09_提交失败保留截图与输入重试不重复落单"
}
```

### SC-10 截图界面文案中英同步

完整规格文字：截图界面文案中英同步：看板切换英文后，截图空态提示显示英文、「上传图片」按钮显示 Upload images、「查看大图」显示 View image、校验错误提示显示英文，与看板「中文原文为键、静态精确 EN」的文案基线一致。

#### 异常流程

##### SC-10 英文界面截图文案同步

场景：英文界面下核对截图区各状态文案（空态提示、上传按钮、查看大图控件、格式校验错误）。输入：点顶栏语言切换按钮切英文 → 打开面板 → 加一张白名单图片 → 注入 PDF 触发校验错误。预期：空态提示为英文完整文案（Paste or choose images; they are submitted with the feedback (png / jpg / webp etc., ≤ 8MB each)）、上传按钮 Upload images、查看大图控件 View image、校验错误提示含 Supports only。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/feedback-shot-req-20261210-008.test.mjs",
  "method": "test_SC_10_英文界面截图文案同步"
}
```
