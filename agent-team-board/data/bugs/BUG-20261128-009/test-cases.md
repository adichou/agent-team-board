# 测试用例 — BUG-20261128-009 搜索按钮的图标要大一点

> 本单是外观 Bug：左下角搜索按钮里的放大镜图标太小。用例在真实页面里量图标的实际显示尺寸，同时确认按钮大小、位置和搜索的展开收起用法没有被改坏。

## 用例统计

- **本单用例共 3 例**，全部是新增的真实行为用例（黑盒，真实浏览器 + 生产前后端），分布在 1 个测试文件。修复前 3 例都红灯，且都红在「图标可见宽度不足 12px」这一条断言上。
- **没有未实现的占位用例，没有跳过的用例。**
- **未覆盖范围**（如实说明）：
  - 不同操作系统字体（PingFang、Segoe UI 等）下的图标宽度没有实测，只在测试浏览器的默认字体（Arial）下量过。
  - 「不应改变」里的颜色、悬停变色、焦点框没有逐一断言（这些样式本单不计划改动，用例只守住尺寸、位置和交互）。
  - 请求进行中的「…」提示、搜索失败反馈不在改动范围，未覆盖。

| 预期行为 | 用例 | 数量 | 实际文件 / 方法 | 修复前结果 |
| --- | --- | --- | --- | --- |
| EXPECT-01 收起状态图标放大，按钮与位置不变 | SC-01 | 1 | `scripts/tests/ui/site/search-icon-bug-20261128-009.test.mjs` / `testCollapsedSearchIconEnlarged` | 红（图标宽 8.44px） |
| EXPECT-02 展开状态图标放大，交互不变 | SC-02 | 1 | 同文件 / `testExpandedSearchIconEnlargedAndToggleWorks` | 红（图标宽 8.44px） |
| EXPECT-03 深色外观下一致 | SC-03 | 1 | 同文件 / `testDarkSchemeSearchIconEnlarged` | 红（图标宽 8.44px） |

### 入口与装配

- 分区：`scripts/tests/ui/`（ui 分区，按 `eslint.config.mjs` 的 `uiTest: { startup: 'atb serve' }` 约定）。
- 清单入口：`package.json` 的 `bin.atb` → `scripts/atb.mjs serve`。
- 调用的 helper 链：`i_openBoard`（`scripts/tests/lib/lite-board.mjs`）→ 经 CLI 启动服务，浏览器进入业务首页 `http://127.0.0.1:{port}/?project=/mock/project`；端口由装配动态预检，不写死。`i_boardData`、`i_item` 只播种一条待接受条目作为前置数据。选择器常量来自 `scripts/tests/lib/req-selectors.mjs` 的 `i_SEL`。
- 环境：沿用项目已有依赖 `litenvi-node`（`file:../litenvi-node`，本机可解析），文件、子进程、HTTP、浏览器均经 lite 门面。没有新增依赖，`package.json` 与锁文件未改。
- 文件内 helper `f_iconFacts` 只做读取（量图标宽度、按钮尺寸、中心偏移），断言全部留在用例本体。

### 用例影响与修订依据

**核查范围**：搜索工具条相关的既有用例文件 `scripts/tests/ui/site/layout-req-20261124-001.test.mjs`（SC-02 到 SC-06 涉及 `#searchToggle`），以及 `scripts/tests/lib/req-selectors.mjs` 里的 `i_openSearch`、`i_search`。

**结论：没有受影响的既有用例，本轮不修改任何既有用例。** 理由：

- 既有用例只断言按钮的位置（靠近左下角、滚动和切模块时不动）、显隐、`aria-expanded`、输入框焦点和关键词保留，没有任何断言涉及图标的尺寸或字号。图标变大、按钮尺寸不变，所以这些断言的输入与预期都不变。
- `i_openSearch`、`i_search` 通过点击 `#searchToggle` 展开搜索；按钮的点击区域仍是 38×38，点击行为不变。

| 用例编号与名称 | 实际文件 / 方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| REQ-20261124-001 SC-02 搜索入口固定在窗口左下角且默认收起 | `scripts/tests/ui/site/layout-req-20261124-001.test.mjs` / `testSearchDockPinnedBottomLeft` | 无 | 无：只量按钮位置，不量图标 | 保留 | `node --test scripts/tests/ui/site/layout-req-20261124-001.test.mjs` |
| REQ-20261124-001 SC-03 点击搜索图标展开输入框并聚焦 | 同文件 / `testSearchToggleExpandsInput` | 无 | 无 | 保留 | 同上 |

### 实际运行命令与结果

- 运行本单用例：`node --test scripts/tests/ui/site/search-icon-bug-20261128-009.test.mjs`
  - 修复前（2026-11-28 实跑）：3 例全部红灯，失败原因分别是「搜索图标可见宽度应不小于 12px（实得 8.44px，字号 14px）」「展开后搜索图标可见宽度应不小于 12px（实得 8.44px）」「深色下搜索图标可见宽度应不小于 12px（实得 8.44px）」。这是预期的红灯：功能尚未修复。
  - 修复后预期：3 例全部通过。
- 护栏回归（不登记为本单用例）：`node --test scripts/tests/ui/site/layout-req-20261124-001.test.mjs`，预期全部通过，证明搜索工具条的位置与交互没有改变。
- Lint：`npx eslint scripts/tests/ui/site/search-icon-bug-20261128-009.test.mjs`，0 错误 0 警告。

## 具体用例

### EXPECT-01 收起状态图标放大，按钮与位置不变

#### 正常流程

##### SC-01 收起状态搜索图标放大且按钮尺寸位置不变

对应 EXPECT-01 第 1 到 3 点。前置：一条待接受条目，页面加载后不做任何操作。操作：读取左下角搜索按钮里图标的实际显示数据。预期：工具条处于收起状态、输入框不显示；图标字符可见宽度在 12px 到 20px 之间（修复前 8.44px）；按钮宽高都是 38px；图标中心相对按钮中心的偏移不超过 1px；工具条 `position: fixed`，收起时 40×40，靠窗口左下角。独立观测：浏览器里用 Range 量图标文字本身的宽度（不含按钮留白），用 `getBoundingClientRect` 量按钮和工具条。修复前在「可见宽度不小于 12px」处红灯。

```code-ref-js
{"path":"scripts/tests/ui/site/search-icon-bug-20261128-009.test.mjs","method":"testCollapsedSearchIconEnlarged"}
```

### EXPECT-02 展开状态图标放大，交互不变

#### 正常流程

##### SC-02 展开状态图标放大且展开收起交互照旧

对应 EXPECT-02 第 1 到 3 点。前置：一条待接受条目。操作：点击搜索图标 → 量图标 → 再点一次。预期：点击后输入框展开并获得焦点，`aria-expanded` 为 true；图标可见宽度在 12–20px；按钮高度 38px，图标居中（偏移不超过 1px）；范围标签「需求」的左缘在图标右侧，输入框在工具条内且宽度不小于 100px；再点一次后收起，输入框不显示。独立观测：浏览器实际量出的图标、范围标签、输入框、工具条位置。修复前在「展开后图标可见宽度不小于 12px」处红灯。

```code-ref-js
{"path":"scripts/tests/ui/site/search-icon-bug-20261128-009.test.mjs","method":"testExpandedSearchIconEnlargedAndToggleWorks"}
```

### EXPECT-03 深色外观下表现一致

#### 正常流程

##### SC-03 深色外观下搜索图标同样放大

对应 EXPECT-03 第 1 点。前置：一条待接受条目。操作：把浏览器外观偏好切成深色 → 读取图标数据。预期：先确认深色变量已生效（页面 `--bg` 为 `#0e131b`，否则本例不能证明深色下的表现）；图标可见宽度在 12–20px；按钮高度 38px；图标居中。修复前在「深色下图标可见宽度不小于 12px」处红灯。

```code-ref-js
{"path":"scripts/tests/ui/site/search-icon-bug-20261128-009.test.mjs","method":"testDarkSchemeSearchIconEnlarged"}
```

#### 异常流程

本单是纯样式调整，没有失败、超时、取消或竞态分支；搜索请求失败与重试由 REQ-20261124-001 的既有用例覆盖，本单不改动也不重复登记。
