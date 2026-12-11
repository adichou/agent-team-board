# 测试用例 — REQ-20261210-006 官网配置页面下线

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。下文引用块里的用例实现前全部为红灯（红灯原因见统计表），随本单实现逐例转绿。

## 用例统计

本单共登记 **12 个 TDD 红灯用例**（分析阶段登记、实现前必红的有效断言失败，无占位断言、无源码字符串检查、无业务函数替身），覆盖 README 规格 SC-1 至 SC-5 全部 5 项。其中新增用例 3 个（`scripts/tests/ui/setting/settings-homepage-offline-req-20261210-006.test.mjs`），修订既有用例 9 个（分布在 4 个既有文件）；另按规格取消删除既有用例 7 个与 1 个装配 helper（影响表见下）。全部用例为真实行为用例（黑盒：从设置页真实入口驱动完整生产前后端，核对页面结构、请求账本与配置文件三处独立事实）。

| 规格 | 用例（注册名） | 文件 / 方法 | 红灯原因（当前代码） |
| ---- | ---- | ---- | ---- |
| SC-1 | HP-OFFLINE-01 设置页四类分区且无官网入口 | ui/setting/settings-homepage-offline-req-20261210-006.test.mjs / testSettingsNavHasFourSectionsWithoutHomepage | 左栏仍有「官网配置」入口，导航按钮数 5≠4 |
| SC-1 | SC-SETTINGS-LAYOUT-01 面板切换保留未保存输入 | ui/setting/settings-layout-req-20261031-001.test.mjs / testSettingsPanelSwitchKeepsDrafts | 同上：左栏按钮数 5≠4（官网入口仍在） |
| SC-2 | HP-OFFLINE-02 设置页不再读写官网配置且历史数据保留 | ui/setting/settings-homepage-offline-req-20261210-006.test.mjs / testSettingsPageStopsReadingHomepageConfig | 打开设置页对该接口 2 次 GET≠1（官网读取仍在） |
| SC-2 | SC-RT-01 上架目标面板真实读取并回显当前项目配置 | ui/setting/settings-release-target-bug-20261204-010.test.mjs / test_SC_RT_01_上架目标面板真实读取并回显当前项目配置 | 同上：2 次 GET≠1 |
| SC-2 | SC-RT-04 无配置文件时读取回默认不涉及且不报错 | 同上 / test_SC_RT_04_无配置文件时读取回默认不涉及且不报错 | 同上：2 次 GET≠1 |
| SC-2 | SC-RT-05 读取故障持续时反复重新读取保持失败态且解除后恢复 | 同上 / test_SC_RT_05_读取故障持续时反复重新读取保持失败态且解除后恢复 | 首次失败账本 2 次 GET≠1 |
| SC-2 | SC-RT-10 同项目重入设置后迟到的读取失败不覆盖新结果 | 同上 / test_SC_RT_10_同项目重入设置后迟到的读取失败不覆盖新结果 | 重入后累计 4 次 GET≠2 |
| SC-3 | SC-SETTING-17 配置加载资格与目标单飞 | ui/setting/settings.test.mjs / test_SC_SETTING_17_配置加载资格与目标单飞 | 「官网配置」入口仍存在，count 1≠0 |
| SC-3 | SC-SETTING-18 配置读取保存迟到成功与错误矩阵 | ui/setting/settings.test.mjs / test_SC_SETTING_18_配置读取保存迟到成功与错误矩阵 | 同上：count 1≠0 |
| SC-3 | SC-SETTING-TARGET-01 保存中切项目后目标可独立编辑 | ui/setting/settings-target-project-isolation.test.mjs / test_SC_SETTING_TARGET_01_保存中切项目后目标可独立编辑 | 同上：count 1≠0 |
| SC-4 | HP-OFFLINE-03 读取失败只落上架目标分区且恢复零写入 | ui/setting/settings-homepage-offline-req-20261210-006.test.mjs / testConfigReadFailureStaysInTargetPanel | 官网根目录字段仍在，count 1≠0 |
| SC-5 | SC-SETTINGS-LAYOUT-04 任务设置加载失败仍可重试与切换 | ui/setting/settings-layout-req-20261031-001.test.mjs / testTaskSettingsFailureRetryAndSwitch | 「官网配置」入口仍存在，count 1≠0（其余分区互不拖累主链保留） |

**文件分区与入口**：三个用例文件均属 `ui/` 分区——启动命令 `atb serve`（`uiTest.startup`，入口 ∈ package.json `bin` 声明），首页 `http://127.0.0.1:{port}/?project=…`（端口动态分配）；helper 链：`i_openSettings` / `i_switchSettingsPanel`（scripts/tests/lib/setting_util.mjs）→ `i_openBoard`（scripts/tests/lib/lite-board.mjs）→ litenvi-node lite 链（内存卷 + lite-server + lite-http 故障注入，项目依赖 litenvi-node 1.1.0）。数据播种 `i_seedHomepageData` / `i_CONFIG_FILE` / `i_INITIAL_CONFIG`（lite-board.mjs）。不 Mock 业务函数、不预置业务结果。

### 用例影响与修订（规格下线官网面板连带影响的既有用例，已按修订依据直接修改）

| 用例编号与名称 | 实际文件/方法 | 影响与修订动作 | 本轮执行结果 |
| ---- | ---- | ---- | ---- |
| SC-SETTINGS-LAYOUT-01 面板切换保留未保存输入 | settings-layout-req-20261031-001.test.mjs / testSettingsPanelSwitchKeepsDrafts | SC-1 使面板数 5→4：**修订**——面板数断言 5→4、新增无「官网配置」入口断言；官网草稿段（#homepageRoot 填写/回显）随面板取消，改用上架目标单选验证跨面板草稿保留。**交回分析再修订（run-20261211-915 交回、run-20261211-090820-54bb 处理）**：上架目标单选 change 会 `updateReleaseTarget` + 整页 `f_paintSettingsView` 重绘（SC-3 禁改的上架目标既有接线），任务流程草稿只存 DOM、重绘即丢，前次修订把单选操作放在自动计划草稿断言之前，预期 2 按已合入行为必失败——按 SC-1「点按切换、面板内草稿保留与现状一致」口径改为：自动计划草稿（DOM 承载）的跨面板往返断言先于单选操作；单选草稿由模型承载，重绘与跨面板往返后仍保留（重绘后仍可恢复）；无官网入口、面板隐藏与零保存断言不变，断言意图不变 | 复跑绿灯（实现已合入；引用块为领取时已有，按交回口径不要求红灯） |
| SC-SETTINGS-LAYOUT-04 任务设置加载失败仍可重试与切换 | settings-layout-req-20261031-001.test.mjs / testTaskSettingsFailureRetryAndSwitch | SC-5：**修订**——新增「设置页无官网配置入口」断言（其余分区互不拖累的新口径）；任务设置失败就近报错、重试恢复、面板切换不受影响主链保留 | 红灯：入口 1≠0 |
| SC-RT-01 上架目标面板真实读取并回显 | settings-release-target-bug-20261204-010.test.mjs / test_SC_RT_01_… | SC-2 使设置页对该接口的读取 2→1：**修订**——GET 次数断言 2→1（官网读取移除），回显/落盘断言保留 | 红灯：2≠1 |
| SC-RT-04 无配置文件时读取回默认 | 同上 / test_SC_RT_04_… | 同上：GET 次数断言 2→1，其余保留 | 红灯：2≠1 |
| SC-RT-05 读取故障持续与恢复 | 同上 / test_SC_RT_05_… | 同上：首次 2→1、每次重试 `2+轮`→`1+轮`、恢复终态 5→4，失败态与零写入断言保留 | 红灯：2≠1 |
| SC-RT-10 同项目重入与迟到隔离 | 同上 / test_SC_RT_10_… | 同上：重入累计 4→2、迟到回包落账 4→2，迟到隔离断言保留 | 红灯：4≠2 |
| SC-SETTING-17 配置加载资格与目标单飞 | settings.test.mjs / test_SC_SETTING_17_… | SC-2/SC-3：官网面板「加载禁用→恢复可用」断言随面板取消（目标自己的在途禁用断言保留）；**替换**为「设置页无官网配置入口」断言；目标加载恢复、ASC 提示、单飞、落盘断言保留 | 红灯：入口 1≠0 |
| SC-SETTING-18 配置读取保存迟到成功与错误矩阵 | settings.test.mjs / test_SC_SETTING_18_… | SC-2/SC-3：官网草稿分支（官网配置页签切换、#homepageProductId 填写、官网保存）随面板取消；read 轮改断言目标读取在途保存禁用、read 轮终态改「零保存」断言；**替换**为「设置页无官网配置入口」断言；目标迟到隔离与新项目保存绑定断言保留 | 红灯：入口 1≠0 |
| SC-SETTING-TARGET-01 保存中切项目后目标可独立编辑 | settings-target-project-isolation.test.mjs / test_SC_SETTING_TARGET_01_… | SC-3：切项目后 `#homepageSave` 可用断言随面板取消；**替换**为「设置页无官网配置入口」断言；目标跨项目隔离全链保留 | 红灯：入口 1≠0 |

**按规格取消删除的既有用例**（验证对象随页面下线被本单规格取消，非为凑通过而删；替代验证见各行的承接说明）：

| 删除的用例 | 原文件 | 取消依据与替代验证 |
| ---- | ---- | ---- |
| SC-HOMEPAGE-01 初始化查看官网仓库设置、SC-HOMEPAGE-02 修改保存官网仓库设置 | homepage-repository.test.mjs（整文件删除） | SC-1/SC-2 取消官网面板的存在与读写行为，两例的全部断言对象（面板回显、保存归一、修订递增）不再存在；替代：HP-OFFLINE-01（无入口与字段）、HP-OFFLINE-02（无读取/保存、数据原样保留） |
| SC-SETTING-06 官网保存失败保留草稿重试 | settings.test.mjs | 官网保存通道随页面下线取消；失败就近反馈口径由 HP-OFFLINE-03（读取失败只落上架目标分区）承接 |
| SC-SETTING-07 官网读取失败重试 | settings.test.mjs | 官网读取随页面下线取消；替代：HP-OFFLINE-03 |
| SC-SETTING-11 旧官网读取不回填新草稿 | settings.test.mjs | 官网读取与草稿随页面下线取消，该竞态无可观测对象；跨项目迟到隔离保障由 SC-SETTING-18（上架目标）继续覆盖 |
| SC-SETTING-16 官网保存跨项目迟到与再次保存 | settings.test.mjs | 同上（保存通道取消）；由 SC-SETTING-18 继续覆盖 |
| SC-SETTING-21 官网配置校验拒绝与修订幂等 | settings.test.mjs | 页面保存入口取消；后端 build-publish-store 的官网字段校验不在本单下线范围（README「待确认」第 1 条的后续清理单承接） |
| i_openHomepageSettings 装配 helper | tests/lib/setting_util.mjs | 随 homepage-repository.test.mjs 删除失去唯一调用方，装配退役（`i_openSettings` / `i_switchSettingsPanel` 保留） |

其余既有用例核查：全仓检索 `homepage*` 元素 id、`官网配置` 页签与 `panel: '官网配置'` 装配，除上表外无其他用例引用官网面板；build 域用例命中的 `homepageRepoRoot` 均为后端配置播种（不在本单范围、不受影响）。

### 红灯与执行事实

- 12 条登记用例均已实际运行确认为**有效断言红灯**（全部 `ERR_ASSERTION`，红灯点全部落在「官网分区仍在 / 官网读取仍发出」上，非 lint 失败、非装配错误）：新文件 3/3 红（fail 3）；settings-layout 文件 2/4 红（仅 SC-SETTINGS-LAYOUT-01/04）；settings-target-project-isolation 文件 1/1 红；settings-release-target-bug-20261204-010 文件 4/11 红（仅 SC-RT-01/04/05/10，其余 7 例绿）；settings.test.mjs 2/15 红（仅 SC-SETTING-17/18，其余 13 例绿）。
- **交回分析修订复跑（run-20261211-090820-54bb）**：SC-SETTINGS-LAYOUT-01 按上表修订依据改写草稿路径后整文件复跑，4/4 绿（实现已合入，修订用例转绿属交回条目预期；引用块为领取时已有，按交回口径不要求红灯）。
- 未实现占位 0；护栏用例 0（本单全部为下线后的新行为/修订预期，登记时必红）。
- 未覆盖范围（如实说明）：SC-2 的「保存载荷无官网键」以「全程零 POST」断言覆盖（页面不再有任何官网保存入口，无独立载荷可核对）；后端官网残留（site-scan 端点、`sitePrompt` 等）不在本单规格内，不登记用例（见 README「待确认」第 1 条）。
- lint：`npm run lint`（`eslint . --max-warnings 0`）→ 0 错误 0 警告，退出码 0。

### 运行命令

```bash
# 本单新增 3 条用例
node --test scripts/tests/ui/setting/settings-homepage-offline-req-20261210-006.test.mjs
# 修订涉及的既有文件（各自整文件回归）
node --test scripts/tests/ui/setting/settings-layout-req-20261031-001.test.mjs
node --test scripts/tests/ui/setting/settings-release-target-bug-20261204-010.test.mjs
node --test scripts/tests/ui/setting/settings-target-project-isolation.test.mjs
node --test scripts/tests/ui/setting/settings.test.mjs
```

lint 命令（项目配置 `eslint.config.mjs`，不得改规则）：

```bash
npm run lint
```

## 具体用例

### SC-1 设置页分区收敛为四类，无「官网配置」入口（中英文）

规格原文（与 README「## 规格」清单逐字一致）：
- **SC-1 设置页分区收敛为四类，无「官网配置」入口（中英文）**：设置页左栏只保留 任务流程 / 上架目标 / Git 工作流 / 数据布局 四个分类入口；不再渲染「官网配置」入口与面板——无「官网仓库根目录」「官网产品 id 映射」输入框，无「保存」「重新读取」「返回发布」按钮，无「官网仓库同步机制说明」折叠块；整页不出现上述官网文案。英文界面同步：分类入口为 Task workflow / Release target / Git workflow / Data layout，不出现「Website configuration」。默认面板保持「任务流程」，四个面板的点按切换、面板内草稿保留行为与现状一致【推导，沿用 REQ-20261031-001 的单屏面板交互】。

#### 正常流程

##### SC-1 设置页四类分区且无官网入口（中英文对照）

对应规格：SC-1（四类入口、无官网面板/字段/文案、默认任务流程、四面板可切换、英文无 Website configuration）。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/settings-homepage-offline-req-20261210-006.test.mjs",
  "method": "testSettingsNavHasFourSectionsWithoutHomepage"
}
```

##### SC-1 四面板切换保留未保存输入（修订既有用例）

对应规格：SC-1（默认任务流程、四面板切换、草稿保留；修订点：面板数 5→4、无官网入口断言、官网草稿段改上架目标单选；交回分析再修订：自动计划草稿为 DOM 承载，其跨面板往返断言先于单选操作执行——单选 change 触发整页重绘属上架目标分区既有交互（SC-3 禁改），重绘路径上只断言模型承载的单选草稿，重绘与跨面板往返后仍保留）。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/settings-layout-req-20261031-001.test.mjs",
  "method": "testSettingsPanelSwitchKeepsDrafts"
}
```

### SC-2 设置页不再读取与保存官网配置，历史数据原样保留

规格原文（与 README「## 规格」清单逐字一致）：
- **SC-2 设置页不再读取与保存官网配置，历史数据原样保留**：打开或刷新设置页对 `/api/build-publish/config` 只发出「上架目标」的那一次读取（官网配置读取随页面下线移除）；页面任何操作都不发送含 `homepageRepoRoot` / `productId` 的保存载荷；既有 `build-publish.json` 中的 `homepageRepoRoot`、`productIds` 等字段原样保留——打开、切换、刷新设置页都不修改该文件，「上架目标」的读写继续只动 `releaseTargets` 键。

#### 正常流程

##### SC-2 打开/切换/刷新全程只发一次读取且数据保留

对应规格：SC-2（每次打开设置页恰一次 GET、零 POST、无官网字段回显、配置文件逐字段原样）。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/settings-homepage-offline-req-20261210-006.test.mjs",
  "method": "testSettingsPageStopsReadingHomepageConfig"
}
```

##### SC-2 上架目标读取回显（读取次数 2→1 修订既有用例）

对应规格：SC-2（打开设置页对该接口恰一次 GET；其余为目标分区自身行为的非回归断言）。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/settings-release-target-bug-20261204-010.test.mjs",
  "method": "test_SC_RT_01_上架目标面板真实读取并回显当前项目配置"
}
```

##### SC-2 空态读取回默认不涉及（读取次数 2→1 修订既有用例）

对应规格：SC-2（空态同样只发一次 GET、零 POST）。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/settings-release-target-bug-20261204-010.test.mjs",
  "method": "test_SC_RT_04_无配置文件时读取回默认不涉及且不报错"
}
```

##### SC-2 读取故障反复重试（读取次数基准 2→1 修订既有用例）

对应规格：SC-2（打开设置页恰一次 GET，重试每次恰增一次；SC-3 的失败态与恢复断言同例覆盖）。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/settings-release-target-bug-20261204-010.test.mjs",
  "method": "test_SC_RT_05_读取故障持续时反复重新读取保持失败态且解除后恢复"
}
```

##### SC-2 同项目重入与迟到隔离（读取次数 4→2 修订既有用例）

对应规格：SC-2（每次打开设置页恰一次 GET，重入共两次；SC-3 的迟到隔离断言同例覆盖）。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/settings-release-target-bug-20261204-010.test.mjs",
  "method": "test_SC_RT_10_同项目重入设置后迟到的读取失败不覆盖新结果"
}
```

### SC-3 「上架目标」分区行为保持不变（非回归）

规格原文（与 README「## 规格」清单逐字一致）：
- **SC-3 「上架目标」分区行为保持不变（非回归）**：读取回显当前项目目标、保存仅更新当前项目键（其他项目键保留）、缺 ASC 凭据提示、保存失败就近反馈且草稿保留、失败后重试落盘、保存忙态「保存中…」禁用与单飞、读取失败展示服务端原因并提供「重新读取」、读取/保存在途时切换项目的迟到响应不覆盖新项目——以上行为全部与现状一致。本单只移除官网分区，不触碰上架目标分区自己的逻辑。

#### 正常流程

##### SC-3 配置加载资格与目标单飞（修订既有用例）

对应规格：SC-3（读取在途禁用→恢复、ASC 提示、保存单飞、真实落盘；修订点：官网面板断言替换为无官网入口断言）。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/settings.test.mjs",
  "method": "test_SC_SETTING_17_配置加载资格与目标单飞"
}
```

##### SC-3 目标读取/保存迟到成功与错误矩阵（修订既有用例）

对应规格：SC-3（读取/保存×成功/失败四轮迟到隔离、新项目保存绑定新项目；修订点：官网草稿分支移除、read 轮改零保存断言、无官网入口断言）。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/settings.test.mjs",
  "method": "test_SC_SETTING_18_配置读取保存迟到成功与错误矩阵"
}
```

##### SC-3 保存中切项目后目标可独立编辑（修订既有用例）

对应规格：SC-3（跨项目保存迟到隔离；修订点：#homepageSave 断言替换为无官网入口断言）。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/settings-target-project-isolation.test.mjs",
  "method": "test_SC_SETTING_TARGET_01_保存中切项目后目标可独立编辑"
}
```

（SC-3 其余非回归面由未修订的既有绿用例继续覆盖：读取回显/保存落盘/失败重试 = SC-RT-02/03/07/11，忙态 = SC-RT-06，草稿不落盘 = SC-RT-08，同值保存 = SC-RT-09，项目键隔离 = SC-SETTING-04——均不引用官网分区，本轮不改不登记。）

### SC-4 配置读取失败只落在「上架目标」分区内

规格原文（与 README「## 规格」清单逐字一致）：
- **SC-4 配置读取失败只落在「上架目标」分区内**：`GET /api/build-publish/config` 失败时，错误信息（「上架目标读取失败：<服务端原因>」）只出现在上架目标分区内并提供「重新读取」；整页不再有官网分区的错误文案（现状官网面板会显示「官网配置读取失败：<原因>」，下线后该文案与面板一并消失）与官网字段残留；故障解除后点「重新读取」恢复回显，恢复过程零写入、不改既有官网配置数据。

#### 异常流程

##### SC-4 读取失败只落上架目标分区且恢复零写入

对应规格：SC-4（失败文案带服务端原因只落在上架目标分区内、整页无官网错误文案与字段、恰一次 GET、恢复回显且零写入）。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/settings-homepage-offline-req-20261210-006.test.mjs",
  "method": "testConfigReadFailureStaysInTargetPanel"
}
```

### SC-5 设置页其余分区互不拖累保持

规格原文（与 README「## 规格」清单逐字一致）：
- **SC-5 设置页其余分区互不拖累保持**：任务流程、Git 工作流、数据布局分区的加载、局部失败就近报错与重试、跨面板切换不受本次下线影响（现状这些分区与官网分区互不阻塞，下线只是减少一个分区）。

#### 异常流程

##### SC-5 任务设置加载失败仍可重试与切换（修订既有用例）

对应规格：SC-5（其余分区互不拖累；修订点：新增无「官网配置」入口断言，任务设置失败重试与面板切换主链保留）。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/settings-layout-req-20261031-001.test.mjs",
  "method": "testTaskSettingsFailureRetryAndSwitch"
}
```

（SC-5 其余非回归面由未修订的既有绿用例继续覆盖：任务/派发设置失败只落所在分区且其余面板照常切换 = SC-SETTING-03（settings.test.mjs）——不引用官网分区、本单不改其行为，本轮不改不登记。）
