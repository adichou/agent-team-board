# 用例 — BUG-20261225-004 设置模块中的模块开关改为特性开关

## 用例统计

本单交付物是**两处用户可见文案改名**（设置页左栏入口 + 面板标题，「模块开关」→「特性开关」，英文 Module flags → 复用既有词条 Feature flags）+ **修订 5 个断言旧文案的既有用例**。用例分两块：

- **红灯登记（本单新行为，共 3 例，refine done 逐例核验红灯）**：
  1. SC-01 `scripts/tests/ui/setting/feature-flag-copy-bug-20261225-004.test.mjs` / `test_SC_01_特性开关文案`（EXPECT-01：中文入口与面板标题）；
  2. SC-02 同文件 / `test_SC_02_英文FeatureFlags`（EXPECT-02：英文入口与面板标题）；
  3. SC-3 `scripts/tests/ui/build/build-flag-default-req-20261219-004.test.mjs` / `test_SC_04_设置开关切换`（EXPECT-03：经更名后的入口驱动开关切换即时生效，REQ-20261219-004 既有用例按文案修订后登记为本单复现回归）。
- **用例影响（修订登记）**：断言「模块开关 / Module flags」文案的既有用例共 5 个文件，随文案修订同步（修订依据与前后状态见下方影响表）；仅引用内部标识（存储键 `atb.moduleFlags.build`、面板 id、开关选择器）的用例不受影响。
- **执行结果（如实，本单工作区实测）**：修订前 6 个相关文件全量绿（build-flag-beta 2/2、build-flag-default 4/4、project-dirs-panel 4/4、settings-homepage-offline 3/3、settings-layout 4/4、settings.test.mjs 15/15，基线共 32 例）；修订并新增红灯后：新文件 2/2 红（ERR_ASSERTION）、build-flag-beta 2 例红、build-flag-default 恰 SC-04/SC-05 2 例红（SC-01/SC-03 绿）、project-dirs-panel 恰 SC-01 1 例红、settings-homepage-offline 恰 HP-OFFLINE-01 1 例红、settings-layout 4/4 绿（仅消息文字同步，断言不变）。红灯均红在「特性开关 / Feature flags 入口缺失或清单失配」的断言（ERR_ASSERTION，`false !== true` 或 deepEqual 失配），非等待超时、非加载错误——这正是文案未落地时的预期方向；文案落地后全批转绿由开发上报时以同一批命令留证。
- **分区与入口（lint 合同登记）**：新文件放 `scripts/tests/ui/setting/`（UI 分区）——经 `i_openSettings`（`scripts/tests/lib/setting_util.mjs`）调用 `i_openBoard`（`scripts/tests/lib/lite-board.mjs`），实际执行 `uiTest.startup` 约定的 `atb serve` 启动并导航到首页；helper 链为 `i_openSettings → i_openBoard → lite-board` 装配，全部被用例直接调用。等待一律用定位器自动等待，不使用页面内 `document` 回调，无需登记浏览器全局（对照同目录 project-dirs-panel 的装配形态）。
- **未覆盖范围**：UC-1、UC-2，见文末登记。

### 四道固定检查的核对留痕

1. **影响通道（写预期行为前列全）**：受影响对象是「设置页第八分区的用户可见文案」。从用户入口看，它经两个显示位到达用户——左栏入口按钮、面板标题——加上英文界面翻译层这一个变体通道（i18n 词典按键渲染）；从对象出发反查（这个文案被谁读取、断言、复述）：生产代码命中 3 处（app.js 两处渲染 + i18n.js 一词条），测试侧 5 个文件断言它，根产品文档与 aria / 帮助文本 0 命中。每个通道都有去处：显示位与词条改（design.md 方案），测试修订（本表），其余留核查依据。
2. **控件清单（写用例前逐控件列「点击后独立结果」）**：本单改动后可点击控件仍是「设置页左栏分区入口按钮」——点下去的独立结果是切入对应面板（`#settings-modules` 可见、面板标题与开关项可见），SC-01 / SC-02 逐字断言该结果；「发布模块」开关的点击结果（切换即时生效、持久化、失败回弹）属 REQ-20261219-004 已交付行为，由其自有用例继续守护（SC-3 登记其一），本单不重复登记。
3. **测试数据形状**：断言对象是导航按钮清单与面板标题的页面真实文本（`allTextContents` / `textContent` / `getByRole`），无工具输出提取；词条复用按真实词典键（`'特性开关': 'Feature flags'` 既有）核对，不臆造词条。
4. **上下文调用链（Bug 定根因）**：文案产生点 `f_paintSettingsView`（左栏按钮）与 `f_moduleFlagsSettingsHtml`（面板标题），经 i18n 运行时翻译层（键 = 中文原文）渲染英文；消费方为真实页面与 5 个测试文件。全仓检索「模块开关」无第三处用户可见命中；无其他使用点存在同类问题，不扩大改动范围（详见 design.md 根因分析）。

### 用例影响（修订登记）

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-01 设置页分区入口与面板标题为特性开关（本单新增） | scripts/tests/ui/setting/feature-flag-copy-bug-20261225-004.test.mjs / test_SC_01_特性开关文案 | EXPECT-01 | 新增断言：「特性开关」入口存在、「模块开关」清零、第八项位置、面板标题逐字「特性开关」、「发布模块」开关项保留 | 新增（登记红灯）：文案未落地时红在「特性开关」入口缺失（ERR_ASSERTION，实测 false !== true，约 3.9s 快速收口） | `node --test scripts/tests/ui/setting/feature-flag-copy-bug-20261225-004.test.mjs`（修订前不存在；本轮 2/2 红） |
| SC-02 英文界面分区入口为 Feature flags（本单新增） | 同上文件 / test_SC_02_英文FeatureFlags | EXPECT-02 | 新增断言：英文「Feature flags」入口存在、「Module flags」清零、英文面板标题逐字 Feature flags | 新增（登记红灯）：红在 Feature flags 入口缺失（ERR_ASSERTION） | 同上（本轮 2/2 红） |
| SC-04 设置页特性开关分区与切换立即生效（修订 REQ-20261219-004 既有用例，用例标题同步） | scripts/tests/ui/build/build-flag-default-req-20261219-004.test.mjs / test_SC_04_设置开关切换 | EXPECT-01 / EXPECT-03 | 入口选择器与消息「模块开关」→「特性开关」（文件内 f_waitModulesNav / f_openModulesPanel 两个 helper，SC-04 / SC-05 共用）；开关交互断言（[data-module-flag] 勾选态、导航页签即时变化）逐字保留 | 修改（登记红灯）：文案落地前红在 helper 的「设置页左栏应出现『特性开关』分区按钮」（ERR_ASSERTION，实测 6.3s 布尔化收口）；文案落地后经同一入口验证切换即时生效 | `node --test scripts/tests/ui/build/build-flag-default-req-20261219-004.test.mjs`（修订前 4/4 绿；修订后恰 SC-04/SC-05 2 红、SC-01/SC-03 绿） |
| SC-02 / SC-06（REQ-20261219-004，调试模式） | scripts/tests/ui/build/build-flag-beta-req-20261219-004.test.mjs / test_SC_02_调试模式默认开、test_SC_06_调试模式显式关闭 | EXPECT-03（回归守护，不登记） | 同上 helper 选择器与消息修订；默认勾选态与显式关闭持久化断言逐字保留 | 修改：与 default 文件同口径（护栏用例不登记；红灯来源同为文案缺失） | `node --test scripts/tests/ui/build/build-flag-beta-req-20261219-004.test.mjs`（修订前 2/2 绿；修订后 2/2 红） |
| SC-01 设置导航新增项目目录面板且默认面板不变（REQ-20261224-003） | scripts/tests/ui/setting/project-dirs-panel-req-20261224-003.test.mjs / testProjectDirsPanelAddedAndSwitchable | EXPECT-01（中文清单） | deepEqual 清单末项「模块开关」→「特性开关」；计数 8 与次序断言不变；英文 Project directories 断言不变 | 修改：清单断言与消息文字同步（等值断言不放宽，旧文案装配下必然失配） | `node --test scripts/tests/ui/setting/project-dirs-panel-req-20261224-003.test.mjs`（修订前 4/4 绿；修订后恰 SC-01 1 红） |
| HP-OFFLINE-01 设置页八类分区且无官网入口（REQ-20261210-006，方法名按既有注记保留） | scripts/tests/ui/setting/settings-homepage-offline-req-20261210-006.test.mjs / testSettingsNavHasFiveSectionsWithoutHomepage | EXPECT-01 / EXPECT-02 | 三处同步：中文 deepEqual 清单末项、面板遍历名、英文 deepEqual 清单末项 Module flags → Feature flags；计数 8 与官网下线断言逐字保留 | 修改：中英文清单与遍历同步（BUG-20261225-002 先例同口径：精确 deepEqual 不放宽） | `node --test scripts/tests/ui/setting/settings-homepage-offline-req-20261210-006.test.mjs`（修订前 3/3 绿；修订后恰 HP-OFFLINE-01 1 红） |
| SC-SETTINGS-LAYOUT-01 面板切换保留未保存输入（REQ-20261031-001） | scripts/tests/ui/setting/settings-layout-req-20261031-001.test.mjs / testSettingsPanelSwitchKeepsDrafts | EXPECT-01（仅消息文字） | 计数断言为数量等值（8），不绑定文案名——断言本身不受文案影响；仅诊断消息「模块开关为第八分区」→「特性开关为第八分区」 | 修改（消息文字同步，断言与结果不变）：保持诊断与页面实际一致 | `node --test scripts/tests/ui/setting/settings-layout-req-20261031-001.test.mjs`（修订前 4/4 绿；修订后 4/4 绿） |
| settings.test.mjs（15 例）、site-nav / site-layout / layout-req / project 等 storageSeed 用例 | scripts/tests/ui/setting/settings.test.mjs 等 | EXPECT-03（存储键契约守护） | 无变化：只引用存储键 `atb.moduleFlags.build`、面板 id 与开关选择器，不引用「模块开关」文案（全仓检索核查） | 保留（核查后未动）：文案改名不触碰这些标识 | `node --test scripts/tests/ui/setting/settings.test.mjs`（本轮交叉验证 15/15 绿） |

## 具体用例

### EXPECT-01 设置页分区入口与面板标题显示「特性开关」（中文）

#### 正常流程

##### SC-1 入口与面板标题逐字「特性开关」、旧名清零、位置与面板内容不变

对应预期行为：EXPECT-01。前置数据：标准看板（无种子要求，任何模式）。入口操作：`i_openSettings` 打开真实设置页，等左栏导航绘制完成，清点导航按钮并切入第八分区。预期：`getByRole('button', { name: '特性开关', exact: true })` 在位（布尔化等待）；`getByRole('button', { name: '模块开关', exact: true })` 计数 0；`allTextContents()[7] === '特性开关'` 且 `[6] === '数据布局'`（第八项、插在数据布局之后）；点按后 `#settings-modules` 可见、其 `h4` 的 `textContent` 逐字等于「特性开关」、`[data-module-flag="build"]` 可见且面板含「发布模块」。独立观测：真实页面 DOM 文本（Playwright 定位器逐条断言带中文诊断），不是读源码或单词典。实际文件/方法：scripts/tests/ui/setting/feature-flag-copy-bug-20261225-004.test.mjs / test_SC_01_特性开关文案。本轮结果：红灯（ERR_ASSERTION，特性开关入口缺失）。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/feature-flag-copy-bug-20261225-004.test.mjs",
  "method": "test_SC_01_特性开关文案"
}
```

#### 异常流程

豁免专用用例：文案改名不新增错误处理行为；「保存失败回弹」属既有失败路径（EXPECT-03 回归范围），无新增异常分支。

### EXPECT-02 英文界面同步为 Feature flags

#### 正常流程

##### SC-2 英文入口与面板标题逐字 Feature flags、旧译名清零

对应预期行为：EXPECT-02。前置数据：同上。入口操作：打开设置页后点 `#btnLang` 切英文，等「Settings sections」标签的导航绘制完成，清点英文导航并切入面板。预期：`Feature flags` 入口在位（布尔化等待）、`Module flags` 计数 0；切入后 `#settings-modules h4` 的 `textContent` 逐字等于「Feature flags」（i18n 词典按键 `'特性开关': 'Feature flags'` 渲染）。独立观测：翻译后页面真实文本。实际文件/方法：scripts/tests/ui/setting/feature-flag-copy-bug-20261225-004.test.mjs / test_SC_02_英文FeatureFlags。本轮结果：红灯（ERR_ASSERTION，Feature flags 入口缺失）。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/feature-flag-copy-bug-20261225-004.test.mjs",
  "method": "test_SC_02_英文FeatureFlags"
}
```

#### 异常流程

豁免专用用例：英文词条复用既有 `'特性开关'` 词条、无新增动态插值；翻译层未命中保持原文的降级路径属 i18n 既有机制（REQ-20260911-005），不属本单行为。

### EXPECT-03 除文案外行为与标识零改动

#### 正常流程

##### SC-3 经更名后的入口切换「发布模块」开关仍即时生效（复现回归）

对应预期行为：EXPECT-03。前置数据：标准看板，标准模式无显式选择。入口操作：打开设置页 → 点「特性开关」入口切入面板 → 把「发布模块」开关切为开。预期：面板含「发布模块」开关且默认未勾选（标准模式默认关）；切换后导航立即出现「发布」页签（`f_navViews` 含 build）、发布视图可进入——交互断言逐字保留，仅入口文案按新名驱动。独立观测：导航 `data-view` 序列与 `#buildView` 可见性（存储写入经既有 SC-05 / settings.test.mjs 种子用例交叉核对键契约）。实际文件/方法：scripts/tests/ui/build/build-flag-default-req-20261219-004.test.mjs / test_SC_04_设置开关切换（REQ-20261219-004 既有用例，本单修订其入口选择器后登记为复现回归）。本轮结果：红灯（ERR_ASSERTION「设置页左栏应出现『特性开关』分区按钮」，文案落地后经同一入口转绿）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-flag-default-req-20261219-004.test.mjs",
  "method": "test_SC_04_设置开关切换"
}
```

#### 异常流程

豁免专用用例：存储写入失败回弹（`f_bindModuleFlagSettings` 失败路径）为 REQ-20261219-004 已交付行为，本单零改动；其观测点（`[data-module-flag]` 勾选态与 `#moduleFlagMsg` 提示）不随文案变化，由该单既有用例继续覆盖，本单不重复登记。

## 场景登记

- SCEN-1 中文界面设置页左栏入口与面板标题显示旧名「模块开关」，与面板内说明「发布模块特性开关」同屏两套叫法（对应：EXPECT-01 SC-1）
- SCEN-2 英文界面入口为自造词 Module flags，与产品既有词条 Feature flags 分叉且无第二使用点（对应：EXPECT-02 SC-2）
- SCEN-3 文案改名后分区数量与次序（第八项、数据布局之后）、面板 id、开关选择器、存储键、切换即时生效与失败回弹零改动（对应：EXPECT-03 SC-3）
- SCEN-4 断言旧文案的既有用例随文案修订同步且不放宽（5 文件修订清单与前后状态见用例统计影响表）（对应：EXPECT-01 SC-1 / EXPECT-02 SC-2 / EXPECT-03 SC-3）
- SCEN-5 修复落地后全部修订用例转绿、`npm run lint` 0 错误 0 警告的全量回归留证（处置：UC-1）
- SCEN-6 历史条目文档（REQ-20261219-004 的 README / ui-demo 等）中「模块开关」旧名词的口径统一（处置：UC-2）

## 未覆盖范围

- UC-1 修复落地后的全绿回归与 lint 通过：本轮以红灯形态验证断言方向（红在未落地的文案上，ERR_ASSERTION 快速收口），全绿留待开发上报收口时以同一批命令执行留证——流程正常态，非能力缺口。（结论：不处理——全绿回归属开发收口的正常落证步骤，本单分析阶段以红灯形态完成断言方向验证，不是分析阶段可提前完成的验证项。）
- UC-2 REQ-20261219-004 条目目录内的历史文档与演示稿中的「模块开关」旧名词：属历史存档，如实反映当时交付口径（其 SPEC-04 确实写「模块开关」），本单不回改；如需统一口径由发布检查类流程处理，不在本单范围。（结论：不处理——历史存档回改会改写当时交付的事实记录，统一口径属发布检查类流程的文档核对范畴。）
