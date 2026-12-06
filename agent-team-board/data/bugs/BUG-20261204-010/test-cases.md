# 测试用例 — BUG-20261204-010

本文件对应 README 人工确认前的分析口径：预期行为 EXPECT-01～04（读取回显、保存落盘、读取失败反馈与重试、保存失败反馈与恢复）。用例通过真实看板页面（`atb serve` 启动 + 浏览器操作）黑盒驱动完整生产逻辑，只控制环境边界（内存文件卷、网络故障注入），不 Mock 自研业务函数。

## 用例统计

AI 测试（QA）补测轮（QA-dispatch-26）：新增 8 例路径分支用例 SC-RT-04～11（见文末「AI 测试补充用例」），全部绿灯；原有 3 例本单用例与 6 个既有用例在本轮实跑也全部绿灯（缺陷已由 BUG-20261204-005 恢复，实现 `scripts/web/actions/settings.mjs` 已自带 `f_fetchPublishConfig` / `f_savePublishConfig`；下文分析轮的「当前红灯」描述是修复前的记录，保留原文）。合计 17 个相关可执行用例（本单 11 例 + 既有回归 6 例），本轮实跑 17 绿 0 红。

以下为分析轮原始统计（修复前口径）：

共 9 个相关可执行用例：**3 个本单新登记的红灯用例**（SC-RT-01/02/03，缺陷未修复，当前全部红灯）+ **6 个受影响的既有用例**（SC-SETTING-04/05/17/18、SC-SETTING-TARGET-01、SC-SETTINGS-LAYOUT-02，本轮逐例实跑确认失败；行为规格不变，断言原样保留，修复后应整体转绿）。没有占位用例，没有未实现占位。

| 预期行为 | 本单新用例 | 既有回归保护用例 | 当前结果 |
| --- | --- | --- | --- |
| EXPECT-01 打开面板真实读取并回显当前项目配置 | SC-RT-01 | SC-SETTING-17、SC-SETTING-18（读取资格与跨项目矩阵） | 红灯（读取请求发不出、回显停在默认值） |
| EXPECT-02 保存真实落盘并即时反馈 | SC-RT-02 | SC-SETTING-04、SC-SETTINGS-LAYOUT-02、SC-SETTING-TARGET-01、SC-SETTING-17、SC-SETTING-18 | 红灯（保存按钮恒禁用，保存请求发不出） |
| EXPECT-03 读取失败就近反馈并可重试恢复 | 豁免专用用例（理由见下） | SC-SETTING-05 | 红灯（错误文案是脚本错误而非服务端原因） |
| EXPECT-04 保存失败反馈、草稿保留并可重试落盘 | SC-RT-03 | —（既有用例未覆盖此分支，本单补齐） | 红灯（保存不可达，失败分支无从触发） |

AI 测试补测轮新增（均绿灯）：

| 对应预期行为 | 新增用例 | 补的路径分支 |
| --- | --- | --- |
| EXPECT-01 读取回显 | SC-RT-04、SC-RT-10 | 空态（无配置文件）；同一项目重入设置后迟到的读取失败不覆盖新结果 |
| EXPECT-02 保存落盘 | SC-RT-06、SC-RT-08、SC-RT-09 | 保存忙态；未保存草稿不落盘、刷新丢弃；不改目标直接保存 |
| EXPECT-03 读取失败与重试 | SC-RT-05 | 故障持续时反复重试；解除后恢复 |
| EXPECT-04 保存失败与恢复 | SC-RT-07、SC-RT-11 | 失败后改草稿再重试按新草稿落盘；失败后点「重新读取」回到已落盘值 |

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

## AI 测试补充用例（QA 补测轮，SC-RT-04～11）

本轮由 AI 测试对照 README 四项预期并做路径分支头脑风暴后补写，代码在同一个本单专属测试文件 `scripts/tests/ui/setting/settings-release-target-bug-20261204-010.test.mjs`，装配沿用上文的 `i_openSettings`（内存文件卷 + lite-server / lite-http 故障注入与闸门）。等待只用可观察信号（请求账本、状态区文案、按钮状态），判定一律用 assert。8 例本轮全部绿灯，没有发现新的实现缺陷。

说明一个容易误解的存储口径：服务端保存「不涉及」时不会把 `none` 写进配置文件，而是删除该项目的键（`scripts/lib/build-publish-store.mjs`：none 不落盘、回到默认），读取时缺键即回显「不涉及」。README EXPECT-02 写的「`releaseTargets.<当前项目>` 更新为新值」没有点明这一点，已在回执里作为待人工确认的表述问题上报。

#### 对应 EXPECT-01：空态

##### SC-RT-04 无配置文件时读取回默认不涉及且不报错

- 前置数据：不播种发布配置文件（空态）。
- 操作：打开设置页「上架目标」面板。
- 预期：对该接口两次 GET（官网配置 + 上架目标）；回显默认「不涉及」；保存可用；不出现「上架目标读取失败」、脚本错误文案和「重新读取」按钮；零 POST。
- 观测位置：请求账本、单选与按钮状态、面板文案。
- 当前结果：绿灯。

```code-ref-js
{"path":"scripts/tests/ui/setting/settings-release-target-bug-20261204-010.test.mjs","method":"test_SC_RT_04_无配置文件时读取回默认不涉及且不报错"}
```

#### 对应 EXPECT-03：读取失败持续与反复重试

##### SC-RT-05 读取故障持续时反复重新读取保持失败态且解除后恢复

- 前置数据：当前项目为 App Store；注入该接口 GET 持续 503「目标不可读」。
- 操作：打开面板 → 故障期间连点两次「重新读取」 → 清除故障后再点一次。
- 预期：每轮失败文案都是「上架目标读取失败：目标不可读」、无脚本错误、单选与保存禁用；每次重试恰增一次 GET（共五次）；解除后回显 App Store、保存恢复、「重新读取」消失；全程零 POST，配置文件逐项不变。
- 观测位置：状态区文案、请求账本 GET/POST 数、配置文件内容。
- 当前结果：绿灯。

```code-ref-js
{"path":"scripts/tests/ui/setting/settings-release-target-bug-20261204-010.test.mjs","method":"test_SC_RT_05_读取故障持续时反复重新读取保持失败态且解除后恢复"}
```

#### 对应 EXPECT-02：保存忙态、草稿与同值保存

##### SC-RT-06 保存忙态按钮显示保存中并禁用完成后恢复

- 前置数据：默认配置；挂起当前项目保存回包（闸门，不用真实睡眠）。
- 操作：选 App Store → 保存 → 在途时检查 → 放行回包。
- 预期：在途期间按钮文字「保存中…」且禁用、两个单选禁用、所选保持 App Store、恰一次 POST；放行后按钮恢复「保存」并可用、状态「已保存」、配置文件仅当前项目键更新为 App Store。
- 当前结果：绿灯。

```code-ref-js
{"path":"scripts/tests/ui/setting/settings-release-target-bug-20261204-010.test.mjs","method":"test_SC_RT_06_保存忙态按钮显示保存中并禁用完成后恢复"}
```

##### SC-RT-08 未保存草稿不落盘且刷新后回显配置文件真实值

- 前置数据：默认配置（当前项目不涉及）。
- 操作：改选 App Store 不点保存 → 刷新页面。
- 预期：改选后状态区提示「有未保存的更改」；零 POST；配置文件逐项不变；刷新后回显「不涉及」。
- 当前结果：绿灯。

```code-ref-js
{"path":"scripts/tests/ui/setting/settings-release-target-bug-20261204-010.test.mjs","method":"test_SC_RT_08_未保存草稿不落盘且刷新后回显配置文件真实值"}
```

##### SC-RT-09 不改目标直接保存按当前值落盘且内容不变

- 前置数据：默认配置。
- 操作：不改选直接点「保存」。
- 预期：恰一次 POST，载荷 `{ releaseTarget: 'none' }`；状态「已保存」；配置文件当前项目键按存储口径清除、其他项目键不变、其余字段逐项不变。
- 当前结果：绿灯。

```code-ref-js
{"path":"scripts/tests/ui/setting/settings-release-target-bug-20261204-010.test.mjs","method":"test_SC_RT_09_不改目标直接保存按当前值落盘且内容不变"}
```

#### 对应 EXPECT-04：保存失败后的两种恢复路径

##### SC-RT-07 保存失败后更改草稿重试按新草稿落盘

- 前置数据：默认配置；保存 POST 一次 400「目录不可用」。
- 操作：选 App Store 保存失败 → 改选「不涉及」 → 再保存 → 刷新。
- 预期：失败时显示「保存失败：目录不可用」、配置文件不变；重试 POST 载荷为新草稿 `none`、共两次 POST；状态「已保存」且无残留失败文案；配置文件当前项目键清除、其他键不变；刷新回显「不涉及」。
- 当前结果：绿灯。

```code-ref-js
{"path":"scripts/tests/ui/setting/settings-release-target-bug-20261204-010.test.mjs","method":"test_SC_RT_07_保存失败后更改草稿重试按新草稿落盘"}
```

##### SC-RT-11 保存失败后重新读取回到已落盘值并清除失败反馈

- 前置数据：默认配置；保存 POST 一次 400「目录不可用」。
- 操作：选 App Store 保存失败 → 点「重新读取」。
- 预期：失败后出现「重新读取」；点击后恰增一次 GET、POST 仍为一次；状态区不再显示保存失败；单选回显配置文件的「不涉及」；保存可用；配置文件逐项不变。
- 当前结果：绿灯。

```code-ref-js
{"path":"scripts/tests/ui/setting/settings-release-target-bug-20261204-010.test.mjs","method":"test_SC_RT_11_保存失败后重新读取回到已落盘值并清除失败反馈"}
```

#### 对应 EXPECT-01：同一项目内的迟到读取隔离

##### SC-RT-10 同项目重入设置后迟到的读取失败不覆盖新结果

- 前置数据：默认配置；首轮读取回包被闸门挂起并改为 503「迟到的读取失败」（只作用一次）。
- 操作：打开设置页 → 离开 → 重新进入（新一轮读取正常） → 放行首轮回包。
- 预期：重入后再发两次 GET（共四次）、回显「不涉及」、保存可用；首轮迟到失败落定后仍无读取失败文案、无「重新读取」、保存可用、回显不变；零 POST。
- 当前结果：绿灯。

```code-ref-js
{"path":"scripts/tests/ui/setting/settings-release-target-bug-20261204-010.test.mjs","method":"test_SC_RT_10_同项目重入设置后迟到的读取失败不覆盖新结果"}
```
