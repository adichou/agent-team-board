# 测试用例 — REQ-20261224-003 受保护目录应该合并到项目目录的配置中

> v2 模式（项目已引入 litenvi-node）：本文件登记本单新行为的红灯用例。登记时全部用例实测跑红
> （红灯原因：「项目目录」面板尚未实现——左栏仅六入口、受保护路径分区仍挂在「任务流程」面板末尾，
> 定位 `#settings-dirs` 分区的断言不成立），开发按 README 规格与 design.md 契约实现后跑绿。
> 各规格条目下的首段文字与 README 规格清单逐字一致。
> 规格同时修订了既有用例（见「用例影响」表）：修订是布局确认后的如实更新，不属于本单新登记红灯。

## 场景登记

按影响通道推导的关键场景（步骤一：受保护路径分区经「设置页分区」一个界面通道到达用户，数据面（清单装载、收口拦截、`GET /api/protected-paths`）通道不变；步骤二：按「设置页左栏」与「分区内控件」列清单——分区只读、无点击控件，用例核验分区内容与读取请求；步骤三：清单种子用真实形状 `{"version": 1, "paths": [...]}`）：

- SCEN-01 打开设置页默认落在「任务流程」面板，该面板不再渲染受保护路径分区（对应：SPEC-03 SC-03）
- SCEN-02 切到「项目目录」面板查看清单正常的受保护路径：文件位置 + 生效模式列表，读取恰好一次（对应：SPEC-02 SC-02）
- SCEN-03 人工调整保护范围走仓库内编辑 `arch/protected-paths.json` + git 提交（不走页面），面板如实反映清单内容（对应：SPEC-02 SC-02）
- SCEN-04 清单未配置时「项目目录」面板内如实提示，分区只读、无任何编辑控件（对应：SPEC-04 SC-04）
- SCEN-05 面板切换往返（项目目录 → 其他面板 → 回来），分区块内容保留、不重复发起读取（对应：SPEC-04 SC-04）
- SCEN-06 左栏恰七入口且「项目目录」在第二位，英文界面同步 Project directories（对应：SPEC-01 SC-01）
- SCEN-07 清单损坏 / 读取失败两种形态随分区迁入「项目目录」面板如实展示（处置：UC-01）
- SCEN-08 收口拦截与清单存储不受界面迁移影响（处置：UC-02）

## 用例统计

- 总数：本单新登记红灯用例 4 条（全部实测跑红，无绿灯、无占位）；另按规格直接修订既有用例 6 条（3 个文件，修订不登记红灯，见下方「用例影响」）。
- 规格对应：SPEC-01 → SC-01（1 例）；SPEC-02 → SC-02（1 例）；SPEC-03 → SC-03（1 例）；SPEC-04 → SC-04（1 例）。
- 测试文件与分区：`scripts/tests/ui/setting/project-dirs-panel-req-20261224-003.test.mjs`（ui 分区：经 `i_openSettings` 打开真实设置页与生产前后端）。
- 入口与 helper 链：`scripts/tests/lib/setting_util.mjs` 的 `i_openSettings`（内部调用 `scripts/tests/lib/lite-board.mjs` 的 `i_openBoard` 装配内存世界并 goto 首页），随后经「设置分区」导航按钮切换面板；读取请求账本用 fixture 的 `requests(method, target)`。
- 执行命令：`node --test scripts/tests/ui/setting/project-dirs-panel-req-20261224-003.test.mjs`
- lint 命令：`npm run lint`（登记时 0 错误 0 警告）。
- 未实现占位：无；未覆盖范围见文末 UC-01～UC-02。
- 2026-12-25 重新分析复核：本单被人工移出计划退回分析后重做核验——dev 自上一轮基座以来只有其他条目的文档提交、无源码变化，四个引用块原样保留（按领取记录不再重跑核验）；实测复验 4 例仍全部断言红灯（ERR_ASSERTION，失败点与本文件登记一致），三个修订用例文件复验仍因「项目目录面板未实现」红灯、无加载错误。

## 用例影响（规格变化对既有用例的修订，已直接修订）

| 用例编号与名称 | 实际文件/方法 | 对应规格变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| HP-OFFLINE-01 `testSettingsNavHasFiveSectionsWithoutHomepage` | `scripts/tests/ui/setting/settings-homepage-offline-req-20261210-006.test.mjs` | SPEC-01：设置分区六类→七类，「项目目录」插在「任务流程」之后 | 导航计数断言 6→7；中英文入口清单各插入一项（项目目录 / Project directories）；可切换面板清单加入「项目目录」 | 修订计数、两份清单与面板遍历断言及注释（沿用本文件历次分区演进 4→5→6 的如实更新口径）；官网下线断言原样保留 | `node --test scripts/tests/ui/setting/settings-homepage-offline-req-20261210-006.test.mjs` |
| SC-SETTINGS-LAYOUT-01 `testSettingsPanelSwitchKeepsDrafts` | `scripts/tests/ui/setting/settings-layout-req-20261031-001.test.mjs` | SPEC-01：同上 | 导航计数断言 6→7 | 修订计数断言与注释；草稿保留、零保存请求断言原样保留 | `node --test scripts/tests/ui/setting/settings-layout-req-20261031-001.test.mjs` |
| BUG-20261224-004 SC-01～SC-04（`testProtectedPathsListRendered` / `testProtectedPathsMissingNotice` / `testProtectedPathsBrokenNotice` / `testProtectedPathsFetchErrorShown`） | `scripts/tests/ui/setting/protected-paths-settings-render-bug-20261224-004.test.mjs` | SPEC-02 / SPEC-03：分区从「任务流程」迁入「项目目录」面板 | 分区定位 `#settings-flow section[aria-label="受保护路径"]` → `#settings-dirs …`；打开面板「任务流程」→「项目目录」 | 修订文件头注释、分区选择器常量与准备函数（panel 名），四种形态的回填断言逐字保留（BUG-20261224-004 的展示行为规格未变，只随迁移挪定位） | `node --test scripts/tests/ui/setting/protected-paths-settings-render-bug-20261224-004.test.mjs` |

核查后不受影响的既有用例（反查依据）：

- `scripts/tests/bin/agent/protected-paths-closeout-req-20261220-004.test.mjs`：收口拦截数据面用例，本单不改清单装载（`scripts/lib/protected-paths.mjs`）与拦截判定，行为不变。
- 清单对比补充文件系列（`release-diff-declare-settings-req-20261220-009`、`declare-config-review-req-20261220-009`、`release-diff-scroll-bug-20261220-014`）：该分区按 SPEC-03 留在「任务流程」面板，不受迁移影响。
- 其余以 `panel: '任务流程'` 打开设置页的用例（并发度、V1/V2 模式、Swift lint 草稿、清单语言声明、测试运行器、`settings.test.mjs`、`settings-layout-retry` 等）：「任务流程」面板仍存在且均不断言导航数量，新增第七入口不影响。
- SC-SETTINGS-LAYOUT-03（响应式）：不断言入口数量，窄屏横滑自适应口径不变（异常流程已声明七入口沿既有布局）。

## 具体用例

### SPEC-01 设置导航新增「项目目录」面板（骨架）

设置导航新增「项目目录」面板（骨架）：设置页左栏在「任务流程」之后新增「项目目录」入口（面板 id `settings-dirs`），全页共七个分区入口，顺序为：任务流程 / 项目目录 / 定时发布 / 依赖库调试 / 上架目标 / Git 工作流 / 数据布局；默认打开的面板仍是「任务流程」，点击「项目目录」入口切换到项目目录面板，面板内展示内容、其余面板隐藏（左栏切换沿用既有口径：只翻面板可见性、不重绘，未保存草稿天然保留）；英文界面入口文案为 Project directories（`scripts/web/i18n.js` 静态词条，中文原文「项目目录」为键，两语言同步）。

#### 正常流程

##### SC-01 七入口导航、默认面板不变、可切换且英文同步

打开设置页：默认面板为任务流程；左栏恰七个入口且「项目目录」在第二位；点「项目目录」切到 `#settings-dirs` 且分区内容可见、任务流程面板隐藏；切英文后导航出现 Project directories。登记时红灯：左栏仅六入口、无「项目目录」（names 数量断言先失败，红灯快速收口）。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/project-dirs-panel-req-20261224-003.test.mjs",
  "method": "testProjectDirsPanelAddedAndSwitchable"
}
```

### SPEC-02 「受保护路径」分类迁入「项目目录」面板

「受保护路径」分类迁入「项目目录」面板：现有只读分区整体迁入「项目目录」面板，分区结构（`section.cx-config.protected-paths-settings`）、`aria-label="受保护路径"`、回填块 `#protectedPathsBlock`、标题与说明文案均不变，只是所在面板从「任务流程」换为「项目目录」；展示内容不变——清单文件位置 `arch/protected-paths.json`、当前生效模式列表，数据经 `GET /api/protected-paths` 现读、打开设置页恰好读取一次（分区随面板装配渲染后异步回填，占位语「正在读取受保护路径清单…」在结果到达前展示）；存储与收口行为不变——清单文件仍在仓库根 `arch/protected-paths.json`、随 git 管理（REQ-20261221-011 决定不变），收口拦截、确认合回流程不受本单影响。

#### 正常流程

##### SC-02 项目目录面板内展示清单文件位置与生效模式列表

种子合法清单（`paths: ["hooks/**", "arch/**"]`）打开设置页切到「项目目录」：分区在 `#settings-dirs` 内可见、离开占位语，显示「清单文件：arch/protected-paths.json」「当前生效 2 条模式」及两条模式本身；`GET /api/protected-paths` 恰好一次。登记时红灯：`#settings-dirs` 内分区计数为 0（分区仍在任务流程面板）。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/project-dirs-panel-req-20261224-003.test.mjs",
  "method": "testProtectedPathsCategoryInProjectDirsPanel"
}
```

### SPEC-03 「任务流程」面板原分区移除

「任务流程」面板原分区移除：`#settings-flow` 下不再渲染 `section[aria-label="受保护路径"]`，任务流程面板末尾不再出现受保护路径分区；任务流程面板其余分区（任务设置、测试运行器、清单对比补充文件、V1 / V2 模式、完善声明）不动，既有相关用例不受本单影响（受影响用例清单见 test-cases.md）。

#### 正常流程

##### SC-03 任务流程面板无受保护路径分区且其余分区照常

种子合法清单打开设置页（默认任务流程面板）：`#settings-flow` 内受保护路径分区计数为 0；任务设置分区保存按钮照常可见；受保护路径读取仍恰好一次（迁移不产生重复读取）。登记时红灯：任务流程面板内分区计数为 1。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/project-dirs-panel-req-20261224-003.test.mjs",
  "method": "testProtectedPathsRemovedFromFlowPanel"
}
```

### SPEC-04 只读形态与异常形态在迁入后保持

只读形态与异常形态在迁入后保持：分区内不提供任何编辑控件（无输入框、无保存按钮），调整保护范围仍走仓库内编辑清单文件 + git 流程；清单未配置、损坏、读取请求失败三种形态的提示文案与位置（分区块内）不变（BUG-20261224-004 修复后的形态原样跟随分区迁入新面板）；面板切换往返（项目目录 → 其他面板 → 回到项目目录）分区块内容保留，不重复发起受保护路径读取。

#### 正常流程

##### SC-04 未配置提示、只读形态与面板往返保留

无清单项目打开设置页切到「项目目录」：分区块显示「未配置（仓库根没有 arch/protected-paths.json）」与「所有上报照常自动合回」；分区内无 input / textarea / button（只读）；往返「定时发布」再回来提示保留；读取累计恰好一次。登记时红灯：`#settings-dirs` 内分区计数为 0。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/project-dirs-panel-req-20261224-003.test.mjs",
  "method": "testProtectedPathsUnconfiguredReadOnlyInProjectDirs"
}
```

## 未覆盖范围

- **UC-01 清单损坏 / 读取失败形态随分区迁入（SCEN-07，SPEC-04）**：两种形态在「项目目录」面板内的可视提示不由本单新用例重复覆盖——分区迁移后的形态断言由修订后的 BUG-20261224-004 用例（同文件 SC-03 / SC-04）承接（展示文案与迁移前逐字一致，仅定位面随分区移动），开发收口时随修订用例一并跑绿。（结论：不处理——形态展示规格未变，迁移后由修订承接用例回归，不属本单需新增红灯的新行为）
- **UC-02 收口拦截与清单存储行为（SCEN-08，SPEC-02 边界）**：本单无行为变化（存储仍在仓库根 `arch/protected-paths.json` 随 git 管理、拦截判定不动），由 REQ-20261220-004 既有收口拦截用例回归保障，开发实现时不得使其行为变化，本单不重复登记。（结论：不处理——纯界面迁移不触碰数据面，护栏属既有行为，由 REQ-20261220-004 既有用例回归保障）
