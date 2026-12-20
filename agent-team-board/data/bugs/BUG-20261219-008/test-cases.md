# 测试用例 — BUG-20261219-008 版本计划的“基本信息”等页签需要往左靠齐，标题的状态标签删除

> TDD 流程：开发阶段先在这里登记的可执行用例（code-ref-js 引用）跑红，再实现代码跑绿。
> 本阶段（AI 分析，2026-12-19）：登记 2 例新用例（新建 `scripts/tests/ui/build/release-plan-tabs-bug-20261219-008.test.mjs`），
> 当前均跑出有效断言红灯（红灯落点见「用例统计」执行结果）。

## 用例统计

总数 2 条（本轮新登记），按预期行为分组（README「### EXPECT-01 / EXPECT-02」）：

| 预期行为 | 用例编号 | 数量 | 文件 / 方法 |
| --- | --- | --- | --- |
| EXPECT-01 页签紧跟标题左靠齐，删除按钮仍靠右 | SC-01 | 1 | scripts/tests/ui/build/release-plan-tabs-bug-20261219-008.test.mjs：testTabsLeftAlignedBesideTitle |
| EXPECT-02 标题状态标签删除，状态保留在基本信息 | SC-02 | 1 | scripts/tests/ui/build/release-plan-tabs-bug-20261219-008.test.mjs：testTitleHasNoStatusChip |

- **用例影响说明（既有用例排查）**：按被改入口反查——布局改动点 `.rel-detail-head` 样式与 `renderDetail` 标题行；检索测试目录中对 `rel-detail-head`、`renderDetail`、`statusChipFor`、`版本计划页签` 的全部引用，命中文件仅 `scripts/tests/ui/build/release-header-req-20261218-016.test.mjs`（REQ-20261218-016 用例）。逐例核对：其 SC-01 断言「页签在标题右侧（titleBox.x + width ≤ tabBox.x）且与标题同行」与本单修复方向（左靠齐是右侧的最近特例）一致，**不受影响、不修订**，核查依据为该断言只约束相对位置不约束间距；其 SC-02 断言基本信息字段与标题栏不重复元信息，与本单无关。其余命中为 build 区其余用例（release-page、diff 等），不触及标题栏布局。
- 未覆盖范围：窄屏（<900px）换行形态只用人工核对（README 验收说明第 3 条）——lite-browser 装配的断言已覆盖宽屏几何与 DOM 结构，窄屏断言与 REQ-20261218-016 既有用例的窄屏口径重复，不再逐像素登记；「删除按钮靠右」作为 SC-01 内的第二组断言覆盖，不单独成例。
- **装配说明**：测试文件在 ui 分区（scripts/tests/ui/build/），经 litenvi lite-browser 共享浏览器 + lite-fs 内存卷：`i_openBuild`（tests/lib/lite-build-util.mjs → lite-board.mjs）装配页面、播种一条版本计划（`runtime/builds/versions/<id>/version.json`）并点「发布」进入 build 视图；helper 链 test → i_openBuild → i_openBoard（共享 fixture/page），几何观测用本文件 f_box（页面重建瞬间 boundingBox 可能为 null 的短暂重试），不访问生产内部接口。
- **执行命令（逐文件）**：`node --test scripts/tests/ui/build/release-plan-tabs-bug-20261219-008.test.mjs`；lint：`npx eslint scripts/tests/ui/build/release-plan-tabs-bug-20261219-008.test.mjs`。
- **执行结果（2026-12-19，分析阶段，工作区基线）**：2 例全红，均为有效断言失败——SC-01 断言「页签紧跟标题（间隔 ≤32px）」实测间隔 624.5px（标题块 `flex: 1 1 auto` 撑满所致），红灯落点；SC-02 断言「标题内无 `.st` 状态标签元素」实际 count=1（h3 内拼接的「计划中」徽标），红灯落点。`npx eslint` 对用例文件 0 错 0 警。
- **执行结果（2026-12-19，开发阶段，修复后）**：2 例全绿——SC-01 页签左缘紧跟标题右缘（间隔 ≤32px）、删除按钮贴标题栏右缘（≤8px）；SC-02 标题内 `.st` 计数 0、文本不含「计划中」，基本信息「版本计划状态」字段仍含「计划中」。回归：REQ-20261218-016 用例（release-header-req-20261218-016.test.mjs）与本单用例同跑 4 例全绿；lint 通过（见 test-report.md）。

## 具体用例

### EXPECT-01 页签紧跟标题左靠齐，删除按钮仍靠右

#### 正常流程

##### SC-01 宽屏页签左缘紧跟标题右缘，删除按钮贴标题栏右缘

- 对应预期行为：EXPECT-01（README「### EXPECT-01」原文：四个页签左缘应紧跟版本名称右缘，间隔 ≤32px；删除按钮仍贴标题栏右缘）。
- 前置数据：内存卷播种一条版本计划（BLD-20261008-001 · 2.0.2，draft），宽屏视口 1440×900。
- 真实入口操作：打开发布模块版本详情，量测标题 h3、页签 nav、标题栏容器、删除按钮四者的布局盒。
- 明确预期：1. 页签左缘 − 标题右缘 ∈ [0, 32]px——当前实测 624.5px，红灯落点；2. 删除按钮右缘距标题栏右缘 ≤8px（防左靠修复把操作键挤走）。
- 独立观测：全部经 Playwright boundingBox 读取真实几何，不读样式源码代替布局结果。
- 实际文件 / 方法：scripts/tests/ui/build/release-plan-tabs-bug-20261219-008.test.mjs；testTabsLeftAlignedBesideTitle。

```code-ref-js
{"path": "scripts/tests/ui/build/release-plan-tabs-bug-20261219-008.test.mjs", "method": "testTabsLeftAlignedBesideTitle"}
```

### EXPECT-02 标题状态标签删除，状态保留在基本信息

#### 正常流程

##### SC-02 标题 h3 无状态徽标，基本信息仍展示「版本计划状态」

- 对应预期行为：EXPECT-02（README「### EXPECT-02」原文：标题内不再渲染状态徽标、文本不含状态词；基本信息正文保留「版本计划状态」字段）。
- 前置数据：内存卷播种一条 draft（计划中）版本计划。
- 真实入口操作：打开版本详情，读取标题 h3 内 `.st` 元素数量与标题文本，再读基本信息面板的状态字段。
- 明确预期：1. 标题内 `.st` 元素数为 0 且文本不含「计划中」——当前实际 count=1，红灯落点；2. 基本信息正文「版本计划状态」字段仍包含「计划中」标签（状态信息不丢失）。
- 独立观测：DOM 结构经 Playwright locator 计数，文本经 innerText 直读。
- 实际文件 / 方法：scripts/tests/ui/build/release-plan-tabs-bug-20261219-008.test.mjs；testTitleHasNoStatusChip。

```code-ref-js
{"path": "scripts/tests/ui/build/release-plan-tabs-bug-20261219-008.test.mjs", "method": "testTitleHasNoStatusChip"}
```
