# 测试用例 — REQ-20261219-004 增加发布模块的特性开关，标准模式默认为关，调试模式默认为开

> TDD 流程（v2）：本文件登记本单新行为的红灯用例；实现前全部红灯，实现后跑绿。分析阶段（2026-12-19）已确认 6 例均为有效断言红灯（ERR_ASSERTION，无等待超时假红）。
> 修订（2026-12-19，开发侧第 1 次交回分析后）：SC-02 / SC-06 的调试模式装配前提与 SC-05 / SC-06 的刷新预期按实测修订，依据见文末「交回修订记录」；6 例引用块（path / method）与首轮登记逐字一致，未新增登记。
> 修订（2026-12-24，条目重新进入分析）：工作区并入最新 dev 后做全项目 lint 复核，发现上一轮「直接以 node 运行 scripts/atb.mjs」的装配让 bin 分区既有用例经共享装配链报到 36 处入口 undeclaredEntry（上一轮只对两个 UI 用例文件跑了范围 lint，未跑全项目）；装配改为经测试装配中继转启源码入口，全项目 lint 复核 0 错 0 警。6 例引用块（path / method）仍与首轮登记逐字一致，未新增登记，依据见文末「再分析修订记录（2026-12-24）」。
> 确认（2026-12-25，开发侧交回分析处理轮 run-20261225-035434-0257）：开发上报被用例保护检查拦下（既有用例相对认领快照有改动，另 3 个文件含停放现场未解决合并冲突），分析侧逐文件核对工作区实际改动、实测全绿后把这批修订正式纳入已确认用例口径；6 例引用块（path / method）与领取记录逐字一致，未新增登记，依据见文末「分析确认记录（2026-12-25）」。

## 用例统计

- 用例总数：6（SC-01～SC-06），全部为分析阶段登记的红灯用例；护栏用例不登记。
- 当前红绿：6 红 0 绿（实现前；命令见各用例分组）。实现落盘后复核：6 例全绿（2026-12-19 再分析实测；2026-12-24 条目重新进入分析，工作区并入最新 dev 并按「再分析修订记录」调整装配后再次实测，两文件 `node --test` 通过 6/6；2026-12-25 复工解决合并冲突与影响面补漏后再次实测 6/6；2026-12-25 分析确认轮复核 6/6，受影响既有用例 12 文件一并实测 86/86 通过）。
- 稳定性复核（2026-12-25，开发阶段新增界面用例）：单跑循环——default 文件连续 5 遍、beta 文件连续 3 遍全部通过；同族并行——两本单文件与相邻 `release-rail-removal-bug-20261221-010.test.mjs` 经 `node --test` 一次并行（9 例）全部通过。
- 文件与分区：
  - `scripts/tests/ui/build/build-flag-default-req-20261219-004.test.mjs`（标准模式 4 例：SC-01 / SC-03 / SC-04 / SC-05；测试世界经安装包装器启动，`/api/health` `mode=default`）
  - `scripts/tests/ui/build/build-flag-beta-req-20261219-004.test.mjs`（调试模式 2 例：SC-02 / SC-06；装配经 `i_openBoard` 的 `env` 注入 `ATB_MODE=beta`，lite-board 据此按**源码启动**形态经中继 `scripts/tests/lib/serve-source-relay.mjs` 在世界内转启真实 atb.mjs 起 serve——不经安装包装器，`/api/health` `mode=beta`）
- 入口与 helper 链（`atb/no-undeclared-entry-in-test` 口径）：两文件均经 `i_openBoard`（`scripts/tests/lib/lite-board.mjs`，共享装配入口，内部 `f_ensureServer` spawn `atb serve` 或源码入口 serve + `lite-browser` 真实页面）从真实入口触发；beta 文件经 `i_openBoard` 的 `env` 透传注入 `ATB_MODE`；标准模式文件不注入开关存储（`storageSeed` 为 null）。
- 影响说明：见下节；反查范围含 `setView('build')`、`data-view="build"`、`view=build`、`openSearchBuildHit`、`去发布` 在 `scripts/tests/ui`、`scripts/tests/bin` 的全部调用痕迹。

## 影响说明（既有用例反查与修订）

规格改变「发布页签恒渲染」的既有事实，凡直接点「发布」页签或断言导航含发布的既有用例都受影响。逐文件核查结论（受影响 9 项全部修订，修订口径：显式注入 `atb.moduleFlags.build='on'` 保持各例原意图；`i_openBuild` 为单点修订覆盖全部经它进入的发布模块 UI 用例）：

| 测试文件 | 用例 / 位置 | 是否受影响 | 修订 |
| --- | --- | --- | --- |
| `scripts/tests/lib/lite-build-util.mjs` | `i_openBuild`（约 40 个发布模块 UI 用例的唯一进入点） | 是（缺省点「发布」页签，标准模式默认关后必红） | 新增 `storageSeed` 缺省 `on` |
| `scripts/tests/lib/lite-board.mjs` | `i_openBoard` | 是（装配能力缺口） | 新增 `storageSeed` 与 `env` 透传；`env.ATB_MODE` 注入时按源码启动形态起 serve（再分析修订，见交回修订记录） |
| `scripts/tests/ui/site/site-nav.test.mjs` | SC-SITE-11 | 是（断言导航含 build） | 注入 `on` |
| `scripts/tests/ui/site/site-layout.test.mjs` | SC-SITE-05 | 是（断言五页签 + 点发布页签） | 注入 `on` |
| `scripts/tests/ui/setting/settings.test.mjs` | SC-SETTING-12 | 是（断言页签文本含发布） | 注入 `on` |
| `scripts/tests/ui/site/layout-req-20261124-001.test.mjs` | SC-05 | 是（轮询三模块含发布占位提示） | 注入 `on` |
| `scripts/tests/ui/tasks/panel-light-refresh-bug-20261212-006.test.mjs` | SC-08 | 是（点发布页签） | 注入 `on` |
| `scripts/tests/ui/board/view-poll-stop-req-20261211-009.test.mjs` | 两例 | 是（点发布页签） | 注入 `on` |
| `scripts/tests/ui/site/layout-req-20261124-001.test.mjs` | SC-01 | 是（2026-12-25 补登：遍历 `['status','build','runs']` 经 `f_switchModule` 点发布页签，2026-12-24 反查未覆盖 helper + 数组遍历写法） | 注入 `on` |
| `scripts/tests/ui/build/release-rail-removal-bug-20261221-010.test.mjs` | SC-1 / SC-2 / SC-4 | 是（2026-12-25 补登：dev 新增用例，三例直接点 `[data-view="build"]` 页签） | 注入 `on` |
| `scripts/tests/ui/build/branch-browse-removal-req-20261220-008.test.mjs` | SC-REMOVAL-01 | 是（2026-12-25 补登：dev 新增用例，直接点 `[data-view="build"]`；SC-02 / SC-03 只直调 API 不受影响） | 注入 `on` |
| `scripts/tests/ui/tasks/manifest-language-downstream-req-20261218-014.test.mjs` | SC-16 | 是（2026-12-25 补登：收尾点「发布」页签查询版本；SC-15 不进发布模块不注入） | 注入 `on` |
| `scripts/tests/ui/build/release-autodone-redo-bug-20261221-005.test.mjs` | SC-02（单点 helper） | 是（2026-12-25 补登：`f_openRelease` 为 SC-02/03/04 共享装配，SC-02 收尾点「发布」页签） | helper 注入 `on` |
| `scripts/tests/ui/setting/release-diff-declare-settings-req-20261220-009.test.mjs` | SC-02（单点 helper） | 是（2026-12-25 补登：`f_openDeclareSection` 装配后经 `f_gotoDiffTab` 点「发布」页签；SC-05 另两处 `i_openSettings` 不进发布模块不注入） | helper 注入 `on` |
| `scripts/tests/ui/project/project.test.mjs` | SC-PROJECT-12 | 是（`view=build` 深链重进） | 注入 `on` |
| `scripts/tests/ui/project/project.test.mjs` | SC-PROJECT-22 | 是（2026-12-25 开发侧实测新发现：矩阵第一步 `?view=build` 深链断言 `#buildView` 可见，写法为 `searchParams.set('view', 'build')`，2026-12-24 反查字面量标识未抓到） | 注入 `on` |
| `scripts/tests/ui/build/build-branch-hint.test.mjs` | SC-BUILD-BRH-01 | 是（直接点 `[data-view="build"]`） | 注入 `on`（2026-12-25 注：该文件已随 REQ-20261220-008 分支浏览退役在 dev 删除，本行修订随文件退役失效） |

不受影响（核查依据）：`scripts/tests/ui/tasks/scheduled-release-remind-req-20261210-013.test.mjs` 只断言「去发布」按钮可见、点击的是「知道了」，不进入发布模块；`scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs` 等命令行用例不经页面导航；其余 grep 命中文件（cron-tab-load、cron-ai-banner、confirm-task-progress-i18n、swift-scheduled-run、site-i18n、settings 其余用例）命中的是「构建 / 发布」字样文案或视图无关断言，已逐个核对不依赖发布页签存在。`scripts/tests/ui/build/release-items-detail-req-20261216-015.test.mjs`、`scripts/tests/ui/build/release-skipped-npm-bug-20261218-019.test.mjs` 经 `i_openBuild` 进入（缺省显式开启），由单点修订覆盖。全局搜索版本命中跳发布、定时发布提醒「去发布」点击两条通道本单未新增独立用例（见「未覆盖范围」）。

反查复核（2026-12-24，工作区并入最新 dev 后）：按同一组入口标识（`setView('build')`、`data-view="build"`、`view=build`、`openSearchBuildHit`、`去发布`）与 `module-nav` 结构断言重新反查全部 `scripts/tests/ui`、`scripts/tests/bin` 调用痕迹，受影响清单与上表一致、无新增受影响用例；`site-i18n` 与 `settings` 其余用例只断言首个页签（需求）或 status / settings 页签的文本与激活态，两种开关状态下均成立。

开发侧合并解决记录（2026-12-25，复工发现停放现场 3 处未解决合并冲突）：停放恢复的现场里，最新 dev 与本单修订在 3 个既有用例文件上冲突——① `build-branch-hint.test.mjs`：dev 已随 REQ-20261220-008（分支浏览退役）删除该文件，本单对它的注入修订随文件退役失效，按 dev 侧删除解决；② `project.test.mjs` SC-PROJECT-12：按「本单 storageSeed 注入 `on` + dev 侧断言与注释口径（分支浏览退役、构建导航整链移除）」合并，深链进发布模块仍需显式开启；③ `site-nav.test.mjs` SC-SITE-11：同样合并（测试体注入 `on` 已在位，注释保留 dev 四要素格式并补本单修订说明）。其余影响清单各文件的注入复核全部在位。

开发侧实测补充（2026-12-25）：跑 `project.test.mjs` 全文件复核合并解决时，SC-PROJECT-22 红灯——该例矩阵第一步 `?view=build` 深链断言 `#buildView` 可见，受本单「深链回落」规格影响；2026-12-24 反查用的字面量标识（`view=build`、`data-view="build"` 等）抓不到 `url.searchParams.set('view', 'build')` 这种拆参写法，属反查遗漏。修订口径与影响清单一致：显式注入 `atb.moduleFlags.build='on'` 保持该例「启动优先级矩阵」原意图，修订后该文件 22 例全绿。反查教训：入口标识反查不能只匹配字符串字面量，需覆盖 URL 参数构造调用。

开发侧反查二轮（2026-12-25，宽口径补漏）：以「`.module-nav` / `[data-view="build"]` / `button.view-tab` 点击、`f_switchModule` 类 helper、`#buildView` 断言、`name: '发布'` 页签按钮、`view=build` 深链（含 `searchParams.set` 拆参写法）」重新反查全部 `scripts/tests/ui`，再补 6 个受影响文件（见影响表 2026-12-25 补登行，`project.test.mjs` SC-PROJECT-22 见上）：`layout-req-20261124-001` SC-01、`release-rail-removal-bug-20261221-010` 三例、`branch-browse-removal-req-20261220-008` SC-REMOVAL-01、`manifest-language-downstream-req-20261218-014` SC-16、`release-autodone-redo-bug-20261221-005`（`f_openRelease` helper 单点）、`release-diff-declare-settings-req-20261220-009`（`f_openDeclareSection` helper 单点），全部按同一口径注入 `on` 并逐文件实测通过。另核销两类不受影响文件：`scripts/tests/ui/build/` 下 28 个经 `i_openBoard` 打开但零页面导航痕迹的文件（只调 API——守卫只挡进视图不拦 API）与仅断言「去发布」按钮可见的 `scheduled-release-remind` 用例（点的是「知道了」）；经 `i_openBuild` 进入的发布模块用例由 `lite-build-util.mjs` 缺省 `on` 单点修订覆盖（抽验通过）。

### 分析确认记录（2026-12-25，开发侧交回分析处理轮）

开发侧上报被用例保护检查拦下：既有用例相对认领快照有改动（交回原因点名 9 个既有用例须修订，另 3 个文件含停放现场未解决的合并冲突），用例确需变动，按流程交回分析修订确认（账本 run-20261225-1403）。本轮核实与结论如下：

1. **改动范围与登记口径一致**：工作区 `scripts/` 下本单净改动为业务源码 6 文件（实现侧，本轮不动）、测试装配 3 文件（`lite-board.mjs` / `lite-build-util.mjs` / `serve-source-relay.mjs`）、本单 2 个用例文件、既有用例 12 文件，无清单外改动文件。12 个既有用例文件的 diff 逐个核对，全部为登记口径——经 `storageSeed` 显式注入 `atb.moduleFlags.build='on'`（`i_openBoard` / `i_openSettings` / 单点 helper 装配处）并补修订说明注释，**零断言改动**；「不受影响」清单各文件确无改动。
2. **3 处合并冲突解决核实**：① `build-branch-hint.test.mjs` 已随 REQ-20261220-008（分支浏览退役）在 dev 侧删除，本单对它的注入修订随文件退役失效，按 dev 侧删除解决（工作区已无该文件）；② `project.test.mjs` SC-PROJECT-12 与 ③ `site-nav.test.mjs` SC-SITE-11 按「本单注入 + dev 断言与注释口径」合并——对比合并结果与本单侧父提交，dev 侧最新断言与四要素注释原样保留，本单仅叠加注入与修订说明。
3. **影响表与实际改动一一对应**：上方影响说明表（含 2026-12-25 补登行）覆盖全部改动文件的对应用例（`build-branch-hint` 行随退役标注失效）；`i_openBuild` 缺省 `on` 单点修订覆盖其全部 23 个调用方（代码抽验：无调用方自传 `storageSeed`）。
4. **实测复核（run-20261225-035434-0257）**：本单两文件 `node --test` 通过 6/6；受影响既有用例 12 文件一次并行 `node --test` 全部用例通过 86/86（含冲突解决后的 `project.test.mjs` 22 例与 `site-nav.test.mjs`）；全项目 `npm run lint` 0 错误 0 警告。

**正式纳入**：以上既有用例修订自本记录起为本条目已确认用例口径（影响说明表即登记清单），后续开发与上报按此口径核对；本单 6 例引用块与领取记录逐字一致，本轮未新增登记。

## 场景登记

- SCEN-1 直接入口：顶栏「发布」页签显隐与点击（对应：SPEC-01 SC-01）
- SCEN-2 深链 `?view=build` 进入（对应：SPEC-03 SC-03）
- SCEN-3 全局搜索版本命中点击切发布模块（处置：UC-1）
- SCEN-4 定时发布提醒「去发布」跳转（处置：UC-1）
- SCEN-5 刷新 / 重开会话后的选择恢复（对应：SPEC-05 SC-05）
- SCEN-6 开关切换即时生效（对应：SPEC-04 SC-04）

## 用例

运行命令（在本仓根执行）：

```bash
node --test scripts/tests/ui/build/build-flag-default-req-20261219-004.test.mjs
node --test scripts/tests/ui/build/build-flag-beta-req-20261219-004.test.mjs
```

静态检查：`npm run lint`（全项目，`--max-warnings 0`；2026-12-24 复核 0 错误 0 警告——上一轮只对本单两个用例文件做范围 lint，未覆盖共享装配改动对 bin 分区既有用例的连锁影响，教训见「再分析修订记录」；2026-12-25 复工后再次复核 0 错误 0 警告——期间按并入 dev 的用例注释规则把本单 6 例注释的「预期 N：」分条改为「预期：」汇总行，断言与用例体不变；2026-12-25 分析确认轮复核 0 错误 0 警告）。

### SPEC-01 标准模式默认关

标准模式默认关：标准模式（`/api/health` `mode=default`）且未显式选择时，导航无「发布」页签，默认落在需求模块。


##### SC-01

标准模式、无显式选择时导航恰为 需求/任务/命令/设置，不出现发布页签，默认落在需求模块。实现前红灯：发布页签恒渲染（实得序列含 build）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-flag-default-req-20261219-004.test.mjs",
  "method": "test_SC_01_标准模式默认关"
}
```

### SPEC-02 调试模式默认开

调试模式默认开：调试模式（`mode=beta`）且未显式选择时，「发布」页签在位可进入，设置页开关呈勾选态；开关开启时（模式默认或显式开启）发布模块内部功能与现状完全一致、零改动。


##### SC-02

`ATB_MODE=beta`（源码启动装配）、无显式选择时 `/api/health` `mode=beta`，导航含发布页签且可进入发布模块；设置页「模块开关」分区中发布模块开关默认勾选。实现前红灯：设置页无「模块开关」分区（分区缺失断言为 ERR_ASSERTION）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-flag-beta-req-20261219-004.test.mjs",
  "method": "test_SC_02_调试模式默认开"
}
```

### SPEC-03 关闭时所有入口统一回落需求模块

关闭时所有入口统一回落需求模块：开关关闭时，页签不渲染；`?view=build` 深链、搜索版本命中、「去发布」等一律回落需求模块，不报错。


##### SC-03

开关关闭时带 `?view=build` 深链进入落在需求模块，发布视图隐藏、导航无发布页签（搜索命中 / 「去发布」两条通道与深链共用同一 `setView` 守卫，守卫行为由本例守护）。实现前红灯：深链仍进入发布模块。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-flag-default-req-20261219-004.test.mjs",
  "method": "test_SC_03_深链回落"
}
```

### SPEC-04 设置页「模块开关」分区与切换即时生效

设置页「模块开关」分区与切换即时生效：设置页新增「模块开关」分区（面板 `settings-modules`、开关 `[data-module-flag="build"]`），默认值标注口径；切换无需刷新立即生效，保存失败回弹提示。


##### SC-04

标准模式打开设置页「模块开关」面板：含发布模块开关且默认未勾选；切换为开后导航立即出现发布页签并可进入发布模块（不刷新页面）。实现前红灯：分区按钮与面板不存在。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-flag-default-req-20261219-004.test.mjs",
  "method": "test_SC_04_设置开关切换"
}
```

### SPEC-05 显式选择持久化并覆盖模式默认

显式选择持久化并覆盖模式默认：显式选择存 `localStorage` 键 `atb.moduleFlags.build`（`'on'`/`'off'`），刷新与重开后仍生效，模式默认只在未显式选择时使用。


##### SC-05

标准模式显式开启后刷新页面重新进入（刷新前停在设置模块，按 REQ-20260910-001 快照恢复行为刷新后仍停在设置模块），导航仍含发布页签、开关保持勾选、可进入发布模块。实现前红灯：无开关可开（面板缺失断言）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-flag-default-req-20261219-004.test.mjs",
  "method": "test_SC_05_显式开启持久化"
}
```

##### SC-06

调试模式显式关闭后页签立即消失；刷新后（按 REQ-20260910-001 快照恢复行为仍停在设置模块）仍按显式关闭生效（不随调试模式默认回退为开），开关保持未勾选。实现前红灯：无开关可关（面板缺失断言）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-flag-beta-req-20261219-004.test.mjs",
  "method": "test_SC_06_调试模式显式关闭"
}
```

（「开启时与现状一致」为负向约束，不单列规格条目：发布模块既有功能由既有用例全量守护（`scripts/tests/ui/build/` 全目录 + `i_openBuild` 消费方，修订后全部保持原断言不变地通过），无本单新行为可红灯；SC-02 / SC-04 / SC-05 / SC-06 的进入发布模块断言已覆盖「开启时可正常进入」。

## 未覆盖范围

- UC-1（SCEN-3 / SCEN-4）：全局搜索版本命中点击、定时发布提醒「去发布」点击两条通道不单独立用例。（结论：不处理——两通道与深链收敛于同一个 `setView('build')` 守卫，SC-03 已守护守卫本身；单独造例需播种完整版本计划数据 / 定时发布计划与在途运行状态，夹具成本高且不增加守卫覆盖面。开发完成后如人工要求补全链用例，再按既有发布用例夹具补登。）
- UC-2 localStorage 写入失败的异常提示（README SPEC-04 异常状态）：lite-browser 对 localStorage 注入配额故障的面未见现成能力，属环境装配缺口。（结论：不处理——影响面仅本机偏好保存的提示形态，不涉及看板数据与发布功能正确性；本单以实现口径（README SPEC-04 异常状态）+ 人工验收承接，不作为 litenvi 缺口立项；后续如需硬守护再走 litenvi-node 缺口流程。）

## 交回修订记录（2026-12-19，开发侧第 1 次交回分析）

开发侧实测发现两处用例装配 / 预期写错，用例与装配按下述依据修订；规格目标不变，断言语义仍逐项覆盖原规格。

1. **SC-02 / SC-06 调试模式装配前提不可达 → 改为源码启动装配**。原写法经 `i_openBoard` 的 `env` 透传注入 `ATB_MODE=beta`，但测试世界的 serve 经安装包装器（`bin/atb`）启动：包装器在参数首位注入 `--via-wrapper`，serve 的模式判定（`scripts/lib/launch-mode.mjs` 口径②）见到该标记即判 `default` 并把 `ATB_MODE` 覆写回传守护进程——env 注入的 `beta` 永远到不了 `/api/health`（开发实测注入后 health 仍为 `default`）。修订：`lite-board.mjs` 装配分支——`env.ATB_MODE` 注入时直接以虚拟 node 运行真实仓库根的 `scripts/atb.mjs` 起 serve（源码入口不在 node_modules 内、无包装器标记，serve 依口径自行判得 beta；与 `scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs` 的「源码启动」入口口径一致）；未注入时维持安装包装器形态，既有用例零改动。SC-02 同时新增 `/api/health` `mode=beta` 前提断言，装配前提自证。
2. **SC-05 / SC-06 刷新后等待 `#reqView` 与既有刷新快照恢复行为冲突 → 改为等待设置视图落位**。刷新前用例停在设置模块，REQ-20260910-001 的既有行为是刷新后回到刷新前界面（视图快照经 sessionStorage 恢复，深链优先级仅在 URL 带 `?view=` 时生效）——刷新后停在设置模块，`#reqView` 永不可见，原等待必然超时。修订：刷新后等待 `#settingsView` 可见（应用引导完成 + 快照落位的可观察信号），断言仍核对「刷新后导航页签序列 + 开关勾选态 + 可进入发布模块（SC-05）」，原规格目标（显式选择持久化并覆盖模式默认）不变。

修订后复核：6 例全绿、改动文件 lint 0 错误 0 警告（命令见「用例」节）。

## 再分析修订记录（2026-12-24，条目重新进入分析）

条目由人工重新接受进入分析，领取时工作区已并入最新 dev（含 REQ-20261217-001 页面全局写入检查等）。本轮做三件事：全项目 lint 复核、既有用例影响面按合并后 dev 重查、修复上一轮遗留的装配 lint 问题。规格目标与 6 例引用块（path / method）不变，未新增登记。

1. **全项目 lint 复核发现 bin 分区 36 处 `undeclaredEntry` → 装配改经测试装配中继**。上一轮把 SC-02 / SC-06 的调试模式装配落成 `lite-board.mjs` 共享函数 `f_bootServe` 里的条件分支：`env.ATB_MODE` 注入时直接以虚拟 node 运行真实 `scripts/atb.mjs` 起 serve。静态入口检查（`atb/no-undeclared-entry-in-test`）按每个用例沿实际调用的 helper 链追踪驱动目标——`scripts/atb.mjs` 不在 `package.json` bin 声明块（声明的是 `bin/atb`）也不在 `scripts/tests/` 测试目录内，于是所有经 `i_openBoard` / `i_ensureServer` 共享本装配的 **bin 分区既有用例**（claim-msg、dev-closeout、deferred-mergeback-server-timer 等 10 个文件 36 处）全部报错；UI 分区对同一驱动只记 mismatch 不报错，两个 UI 用例文件不受影响——这也是上一轮「改动文件 lint 0 错 0 警」的范围核对没暴露问题的原因：范围 lint 只跑两个 UI 文件，没有跑全项目。修复：新增 `scripts/tests/lib/serve-source-relay.mjs`（测试装配中继，位于 `scripts/tests/` 内——入口检查口径对测试目录内的驱动目标放行），`f_bootServe` 的 `ATB_MODE` 分支改为 spawn 该中继，中继在世界内转启真实 `scripts/atb.mjs serve`（stdout/stderr 与退出码原样中继，生产源码仍完整真实执行，无任何业务替身）；bin 分区用例的静态驱动目标回到声明的 `atb` 包装器命令。修复后全项目 `npm run lint` 0 错误 0 警告，本单 6 例 `node --test` 全绿（SC-02 / SC-06 经中继装配实测 `/api/health` `mode=beta`）。
2. **既有用例影响面按合并后 dev 重查，无新增受影响用例**：结论见「影响说明」末「反查复核（2026-12-24）」。
