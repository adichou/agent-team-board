# 测试用例 — BUG-20261204-010

本文件对应 README 人工确认前的分析口径：预期行为 EXPECT-01～04（读取回显、保存落盘、读取失败反馈与重试、保存失败反馈与恢复）。用例通过真实看板页面（`atb serve` 启动 + 浏览器操作）黑盒驱动完整生产逻辑，只控制环境边界（内存文件卷、网络故障注入），不 Mock 自研业务函数。

## 用例统计

共 9 个相关可执行用例：**3 个本单新登记的红灯用例**（SC-RT-01/02/03，缺陷未修复，当前全部红灯）+ **6 个受影响的既有用例**（SC-SETTING-04/05/17/18、SC-SETTING-TARGET-01、SC-SETTINGS-LAYOUT-02，本轮逐例实跑确认失败；行为规格不变，断言原样保留，修复后应整体转绿）。没有占位用例，没有未实现占位。

| 预期行为 | 本单新用例 | 既有回归保护用例 | 当前结果 |
| --- | --- | --- | --- |
| EXPECT-01 打开面板真实读取并回显当前项目配置 | SC-RT-01 | SC-SETTING-17、SC-SETTING-18（读取资格与跨项目矩阵） | 红灯（读取请求发不出、回显停在默认值） |
| EXPECT-02 保存真实落盘并即时反馈 | SC-RT-02 | SC-SETTING-04、SC-SETTINGS-LAYOUT-02、SC-SETTING-TARGET-01、SC-SETTING-17、SC-SETTING-18 | 红灯（保存按钮恒禁用，保存请求发不出） |
| EXPECT-03 读取失败就近反馈并可重试恢复 | 豁免专用用例（理由见下） | SC-SETTING-05 | 红灯（错误文案是脚本错误而非服务端原因） |
| EXPECT-04 保存失败反馈、草稿保留并可重试落盘 | SC-RT-03 | —（既有用例未覆盖此分支，本单补齐） | 红灯（保存不可达，失败分支无从触发） |

**EXPECT-03 豁免专用用例的理由**：既有用例 SC-SETTING-05「上架目标读取失败恢复」已完整覆盖本预期（503「目标不可读」→ 状态区显示服务端原因 + 重新读取按钮 + 故障解除后重试恢复且零写请求），本轮保留原预期不改断言；当前它因本缺陷红灯（面板显示的是脚本错误而非「目标不可读」），修复后转绿即为验收。不重复登记一个等价新用例。

### 测试入口与装配（ui 分区）

- 分区：`scripts/tests/ui/setting/`（ui）。启动命令是 `uiTest.startup` 约定的 `atb serve`（入口映射 `package.json.bin.atb`），由 helper 链实际启动；业务首页 `http://127.0.0.1:{port}/?project=/mock/project`，用例在首页点「设置」进入设置页，再切「上架目标」面板。
- helper 链：`scripts/tests/lib/setting_util.mjs`（`i_openSettings`）→ `scripts/tests/lib/lite-board.mjs`（`i_openBoard`：spawn `atb serve`、内存文件卷复位、`lite-server` 网络账本与故障注入、`lite-browser` 页面）；种子写入 `i_CONFIG_FILE`（`~/.agent-team-board/build-publish.json` 内存卷映射）。
- 独立观测：网络请求账本 `f.requests(method, path)`（读/写请求是否真实发出、次数）；配置文件 `f.environment.fs.readTextFile(i_CONFIG_FILE)`（落盘事实，与界面回显互相独立）；页面控件状态（单选、按钮启禁、状态文案）。
- 新用例文件：`scripts/tests/ui/setting/settings-release-target-bug-20261204-010.test.mjs`。

### 用例影响（既有用例核查与处置）

本单是通道修复，行为规格与既有用例预期完全一致——**全部保留、不修改断言**（「测试未通过本身不是修改规格或断言的理由」，失败原因是实现缺陷，正是本单要修的东西）。

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-SETTING-04 上架目标保存与项目隔离 | `scripts/tests/ui/setting/settings.test.mjs` / `test_SC_SETTING_04_上架目标保存与项目隔离` | 无变化（EXPECT-01/02 既有口径） | 失败点：`#rtSave` 恒禁用（读取通道断裂） | 保留。预期仍正确，修复后应转绿 | `node --test --test-name-pattern "SC-SETTING-04" scripts/tests/ui/setting/settings.test.mjs` → 失败（已实跑） |
| SC-SETTING-05 上架目标读取失败恢复 | 同文件 / `test_SC_SETTING_05_上架目标读取失败恢复` | 无变化（EXPECT-03 全部内容） | 失败点：状态区显示脚本错误而非「目标不可读」 | 保留。预期仍正确，修复后应转绿 | 同上 pattern "SC-SETTING-05" → 失败（已实跑） |
| SC-SETTING-17 配置加载资格与目标单飞 | 同文件 / `test_SC_SETTING_17_配置加载资格与目标单飞` | 无变化（EXPECT-01 读取资格 + EXPECT-02 单飞） | 失败点：读取放行后 `#rtSave` 仍禁用 | 保留。预期仍正确，修复后应转绿 | `node --test --test-name-pattern "SC-SETTING-1[78]" scripts/tests/ui/setting/settings.test.mjs` → 两例失败（已实跑） |
| SC-SETTING-18 配置读取保存迟到成功与错误矩阵 | 同文件 / `test_SC_SETTING_18_配置读取保存迟到成功与错误矩阵` | 无变化（EXPECT-01/02 跨项目迟到隔离矩阵） | 失败点：目标分区单选禁用导致 `check()` 超时 | 保留。预期仍正确，修复后应转绿 | 同上 → 失败（已实跑） |
| SC-SETTING-TARGET-01 保存中切项目后目标可独立编辑 | `scripts/tests/ui/setting/settings-target-project-isolation.test.mjs` / `test_SC_SETTING_TARGET_01_保存中切项目后目标可独立编辑` | 无变化（EXPECT-02 单飞与项目隔离） | 失败点：`#rtSave` 恒禁用 | 保留。预期仍正确，修复后应转绿 | `node --test --test-name-pattern "SC-SETTING-TARGET-01" …settings-target-project-isolation.test.mjs` → 失败（已实跑） |
| SC-SETTINGS-LAYOUT-02 面板内保存落盘且不离开面板 | `scripts/tests/ui/setting/settings-layout-req-20261031-001.test.mjs` / `testPanelSavePersistsAndStays` | 无变化（EXPECT-02 面板内保存） | 失败点：`#rtSave` 禁用、状态区无「已保存」 | 保留。预期仍正确，修复后应转绿 | `node --test --test-name-pattern "SC-SETTINGS-LAYOUT-02" …settings-layout-req-20261031-001.test.mjs` → 失败（已实跑） |

其余可能相关的既有用例核查结论（不受影响）：`scripts/tests/ui/setting/homepage-repository.test.mjs` 与各 build-beta 用例只通过配置文件种子消费 `releaseTargets`（不经上架目标分区读写通道），不受本单影响；设置页其余分区用例（任务流程、官网、Git、数据布局）不调用 `window.ATBActions.release.*`。

### 实际运行命令与结果（本轮分析）

```bash
# 新用例（3 例全部红灯，红灯点均为业务断言而非装配错误）
node --test scripts/tests/ui/setting/settings-release-target-bug-20261204-010.test.mjs
npx eslint scripts/tests/ui/setting/settings-release-target-bug-20261204-010.test.mjs --max-warnings 0
```

- 测试：3 例红灯。SC-RT-01 失败于「该接口 GET 应为 2 次，实际 1 次」（上架目标读取请求发不出）；SC-RT-02 / SC-RT-03 失败于「保存按钮应可用，实际禁用」（读取从未完成）。这正是预期红灯（缺陷未修复）。
- lint：新用例文件 0 错误 0 警告。

### 未覆盖范围（如实说明）

- EXPECT-02 的「保存中切项目、迟到响应隔离」等时序细节：由既有 SC-SETTING-17/18、SC-SETTING-TARGET-01 回归保护，本单不重复。
- EXPECT-03：由既有 SC-SETTING-05 回归保护（见豁免理由）。
- 真机浏览器的人工复核与 ASC 凭据存在时的提示分支（`~/.appstoreconnect/config.json` 存在）：内存世界未播种该凭据文件场景的专用断言，凭据提示逻辑由 SC-SETTING-17/18 覆盖。

## 具体用例

### EXPECT-01 打开面板真实读取并回显当前项目配置（正常流程）

#### 正常流程

##### SC-RT-01 打开上架目标面板后真实读取并回显当前项目配置

- 对应预期：EXPECT-01（验收条件：单选与配置文件一致、零写请求、其余分区照常）。
- 前置数据：内存卷配置文件 `~/.agent-team-board/build-publish.json` 当前项目目标为 App Store（判别种子——缺陷状态下面板停在默认「不涉及」且禁用），无 ASC 凭据文件。
- 操作：首页点「设置」→ 左栏点「上架目标」；随后刷新页面。
- 预期：对该接口恰好两次 GET（官网配置分区 + 上架目标分区各自一次）；单选回显 App Store；「保存」可用；出现「未检测到 ASC 凭据」提示；面板无「上架目标读取失败」、无「Cannot read properties of undefined」脚本错误；刷新后回显一致；全程零 POST。
- 观测位置：请求账本 `f.requests('GET', '/api/build-publish/config')`、页面单选与按钮状态、状态文案。
- 当前结果：红灯（GET 仅 1 次——上架目标读取请求发不出；回显停留默认值）。

```code-ref-js
{"path":"scripts/tests/ui/setting/settings-release-target-bug-20261204-010.test.mjs","method":"test_SC_RT_01_上架目标面板真实读取并回显当前项目配置"}
```

### EXPECT-02 保存真实落盘并即时反馈（正常流程）

#### 正常流程

##### SC-RT-02 选择目标保存后真实落盘且刷新回显一致

- 对应预期：EXPECT-02（验收条件：一次 POST、「已保存」反馈、独立落盘事实、刷新回显一致）。
- 前置数据：默认配置（当前项目「不涉及」、其他项目「App Store」，`i_seedHomepageData`）；面板读取成功、保存可用。
- 操作：选 App Store → 点「保存」；随后刷新页面。
- 预期：状态区显示「已保存…」、保存按钮恢复可用；恰好一次 `POST /api/build-publish/config`；配置文件 `releaseTargets` 变为 `{ project: 'app-store', other: 'app-store' }`（仅当前项目键变化）；单选保持 App Store；刷新后回显一致。
- 观测位置：请求账本 POST 数、配置文件内容（独立于界面回显）、页面单选与状态文案。
- 当前结果：红灯（保存按钮恒禁用，点击不可达——读取通道断裂）。

```code-ref-js
{"path":"scripts/tests/ui/setting/settings-release-target-bug-20261204-010.test.mjs","method":"test_SC_RT_02_上架目标保存真实落盘并刷新回显"}
```

##### 豁免专用用例：EXPECT-02 的单飞、跨项目迟到隔离与面板内保存由既有用例回归保护

SC-SETTING-17（单飞）、SC-SETTING-18（迟到矩阵）、SC-SETTING-TARGET-01（保存中切项目）、SC-SETTINGS-LAYOUT-02（面板内保存）已按同口径覆盖，本轮保留原预期，不重复登记（影响表见「用例统计」）。

### EXPECT-03 读取失败就近反馈并可重试恢复（异常流程）

##### 豁免专用用例：既有用例 SC-SETTING-05 已覆盖，本轮保留不重复登记

- 对应预期：EXPECT-03 全部内容（503「目标不可读」→ 状态区「上架目标读取失败：目标不可读」+「重新读取」按钮 → 故障解除重试后回显真实值、保存恢复可用、零写请求）。
- 既有用例：`scripts/tests/ui/setting/settings.test.mjs` / `test_SC_SETTING_05_上架目标读取失败恢复`。
- 当前结果：红灯（面板显示脚本错误「Cannot read properties of undefined (reading 'fetchPublishConfig')」而非服务端原因；重试无法恢复）。修复后转绿即为验收。

### EXPECT-04 保存失败反馈、草稿保留并可重试落盘（异常流程）

#### 异常流程

##### SC-RT-03 保存失败显示业务原因、草稿保留、重试成功落盘

- 对应预期：EXPECT-04（验收条件：失败文案带服务端原因、草稿保留、配置文件逐项不变、忙态解除、重试落盘）。
- 前置数据：默认配置（`i_seedHomepageData`，当前项目「不涉及」）；面板读取成功；注入一次保存 POST 400「目录不可用」。
- 操作：选 App Store → 点「保存」（触发失败）→ 故障消耗后直接再点「保存」（重试）。
- 预期：状态区显示「保存失败：目录不可用」且无脚本错误文案；单选草稿保持 App Store；配置文件与操作前逐项一致（`deepEqual i_INITIAL_CONFIG`）；保存按钮恢复可用；重试后状态「已保存」、配置文件 `releaseTargets` 仅当前项目键变为 App Store；POST 共两次（失败一次 + 重试一次）。
- 观测位置：状态区文案、请求账本 POST 数与结果、配置文件内容（独立落盘事实）。
- 当前结果：红灯（保存按钮恒禁用，失败分支不可达）。

```code-ref-js
{"path":"scripts/tests/ui/setting/settings-release-target-bug-20261204-010.test.mjs","method":"test_SC_RT_03_上架目标保存失败保留草稿重试落盘"}
```
