# 测试用例 — REQ-20261216-004 设置模块支持配置依赖库本地调试模式

> v2（litenvi-node）分析登记：本单只登记新行为的红灯用例，共 12 例（UI 6 例 + CLI 6 例）。
> 实现前全部为有效断言红灯：SC-01～SC-03 / SC-12 红在设置页无「依赖库调试」分区（左栏按钮与
> 面板不存在）；SC-04 红在服务端仍忽略未知 depDebug 分区返回 200；SC-05 红在任务设置读取不透出
> depDebug 分区；SC-06～SC-11 红在 atb 尚无 deps 命令（未知命令退出 1）。护栏用例不登记
> （见文末护栏说明）。红灯执行入口：`node --test <文件>`（全部 12 例已于 2026-12-16 在条目工作区
> 验证为 ERR_ASSERTION 红灯；npm / swift 机制命令在命令边界以替身装配）。
> 2026-12-16 开发轮交回分析后修订装配（见「用例修订记录」），实现侧代码不变，12 例与设置页
> 护栏复核全绿（单跑 3 轮 + 同族并行；`npm run lint` 0 错误 0 警告）。
> 2026-12-17 二次开发上报后的合回前验证 12 例在装配阶段统一报红（非断言红）：dev 已合入的
> REQ-20261216-009 在 package.json dependencies 段新增 typescript，条目工作区 node_modules 未
> 准备该依赖，lite npm 本地链接安装（不联网下载）按契约拒绝。已在工作区补 `npm install` 准备
> 声明依赖，用例与断言零改动，12 例与护栏复核全绿（见「用例修订记录」2026-12-17 节）。

## 用例统计

| # | 用例 | 对应规格 | 文件 / 方法 | 优先级 | 当前结果 |
| -- | ---- | ------ | ---- | ------ | ---- |
| SC-01 | 设置页出现依赖库调试分区与默认形态 | SPEC-01 SPEC-02 | scripts/tests/ui/setting/dep-debug-settings-req-20261216-004.test.mjs / testDepDebugPanelEntryAndDefaults | P1 | 绿灯（2026-12-16 实现后复核） |
| SC-02 | 保存父目录落盘 depDebug 分区并回显 | SPEC-02 | scripts/tests/ui/setting/dep-debug-settings-req-20261216-004.test.mjs / testDepDebugParentDirSavePersistsAndEchoes | P1 | 绿灯（2026-12-16 实现后复核） |
| SC-03 | 依赖清单识别展示与开关可用性 | SPEC-03 SPEC-09 | scripts/tests/ui/setting/dep-debug-settings-req-20261216-004.test.mjs / testDepDebugListIdentificationAndSwitchStates | P1 | 绿灯（2026-12-16 实现后复核） |
| SC-04 | 服务契约拒绝非法 depDebug 分区且不落盘 | SPEC-02 | scripts/tests/ui/setting/dep-debug-settings-req-20261216-004.test.mjs / testDepDebugPartitionInvalidRejectedByContract | P1 | 绿灯（2026-12-16 实现后复核） |
| SC-05 | 读取缺省与损坏形态回退默认 | SPEC-02 SPEC-09 | scripts/tests/ui/setting/dep-debug-settings-req-20261216-004.test.mjs / testDepDebugLoadDefaultsAndCorruptFallback | P1 | 绿灯（2026-12-16 实现后复核） |
| SC-06 | atb deps list 输出清单与调试状态 | SPEC-03 SPEC-08 | scripts/tests/bin/tasks/dep-debug-cli-req-20261216-004.test.mjs / testDepsListReportsDevDirsAndDebugState | P1 | 绿灯（2026-12-16 实现后复核） |
| SC-07 | atb deps debug --on 打开调试并落盘 | SPEC-05 SPEC-08 SPEC-09 | scripts/tests/bin/tasks/dep-debug-cli-req-20261216-004.test.mjs / testDepsDebugOnLinksLocalDevDir | P1 | 绿灯（2026-12-16 实现后复核） |
| SC-08 | atb deps debug --off 关闭恢复 npm 版本 | SPEC-06 SPEC-08 | scripts/tests/bin/tasks/dep-debug-cli-req-20261216-004.test.mjs / testDepsDebugOffRestoresRegistryVersion | P1 | 绿灯（2026-12-16 实现后复核） |
| SC-09 | 打开失败不置位且未声明库被拒 | SPEC-05 SPEC-08 | scripts/tests/bin/tasks/dep-debug-cli-req-20261216-004.test.mjs / testDepsDebugOnFailureKeepsStateOff | P1 | 绿灯（2026-12-16 实现后复核） |
| SC-10 | deps list 识别 SwiftPM 与 xcode 边界 | SPEC-04 SPEC-08 SPEC-09 | scripts/tests/bin/tasks/dep-debug-cli-req-20261216-004.test.mjs / testDepsListSwiftPackagesAndXcodeUnsupported | P1 | 绿灯（2026-12-16 装配修订后复核） |
| SC-11 | SwiftPM 调试开关走 swift package 联调 | SPEC-07 SPEC-08 | scripts/tests/bin/tasks/dep-debug-cli-req-20261216-004.test.mjs / testDepsDebugSwiftEditToggles | P1 | 绿灯（2026-12-16 实现后复核） |
| SC-12 | 页面开关打开与关闭调试模式 | SPEC-05 SPEC-06 | scripts/tests/ui/setting/dep-debug-settings-req-20261216-004.test.mjs / testDepDebugPanelToggleOnAndOff | P1 | 绿灯（2026-12-16 装配修订后复核） |

### 用例修订记录（2026-12-16 开发轮交回分析后的装配与护栏修订）

开发侧交回三处问题，分析侧核对后修订如下；全部只动用例装配与护栏断言，不改规格、不改断言预期、不改业务实现。

| 用例编号与名称 | 实际文件/方法 | 受影响点 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- |
| SC-10 deps list 识别 SwiftPM 与 xcode 边界 | scripts/tests/bin/tasks/dep-debug-cli-req-20261216-004.test.mjs / testDepsListSwiftPackagesAndXcodeUnsupported | 用例装配：`f_world` 在上一内存卷未交还时调 `fs.mkdtempSync` | 把 `fs.t_unmock()` 挪到建卷之前、`t_mock` 之后置（单世界用例未 mock 时为空操作，行为不变）。原因：lite-fs 内存卷未覆盖 mkdtempSync，本例三个世界、第 2/3 世界在上一卷未交还时建卷报「未覆盖根内操作」；首世界正是先交还再建卷所以通过 | `node --test scripts/tests/bin/tasks/dep-debug-cli-req-20261216-004.test.mjs`（6/6 绿） |
| SC-12 页面开关打开与关闭调试模式 | scripts/tests/ui/setting/dep-debug-settings-req-20261216-004.test.mjs / testDepDebugPanelToggleOnAndOff | 用例装配：npm 替身注册先于本例 `i_openSettings`（开板卷复位） | 替身改在 `i_openSettings` 返回之后注册（开板后卷已就绪、开关动作在其后执行）。原因：用户级命令替身落内存卷 /mock/bin，卷复位即清，先注册会被清掉、服务端机制命令回退内置 npm 报「--no-save 选项未实现」；断言与预期不变 | `node --test scripts/tests/ui/setting/dep-debug-settings-req-20261216-004.test.mjs`（6/6 绿） |
| 护栏 SC-SETTINGS-LAYOUT-01（不登记） | scripts/tests/ui/setting/settings-layout-req-20261031-001.test.mjs / testSettingsPanelSwitchKeepsDrafts | 分区计数断言恰好 5 与 SPEC-01 第六分区冲突 | 计数 5→6 并补单号注记。原因：SPEC-01 按确认规格新增第六分区（实现插在「定时发布」之后）；先例 BUG-20261212-002 曾按 REQ-20261210-013 把计数 4→5 | `node --test scripts/tests/ui/setting/settings-layout-req-20261031-001.test.mjs`（4/4 绿） |
| 护栏 HP-OFFLINE-01（不登记，反查补充发现） | scripts/tests/ui/setting/settings-homepage-offline-req-20261210-006.test.mjs / testSettingsNavHasFiveSectionsWithoutHomepage | 同一第六分区外溢：计数、中英文清单 deepEqual、面板遍历均按五分区硬编码 | 计数 5→6、中文清单加入「依赖库调试」、英文清单加入「Dependency debug」、面板遍历加入「依赖库调试」，用例标题「五类」改「六类」；方法名保留（多处既有条目文档按名引用，改名须跨条目同步，超出本单范围，名实差由注解承担）。原因：按被改入口（设置页左栏）反查全部断言分区构成用例，此例与 SC-SETTINGS-LAYOUT-01 同型，不修订则合回后全量红灯 | 同上文件与 settings-layout-001 合跑（7/7 绿；同族并行 92/92 绿） |

不受影响用例与核查依据：SC-06～SC-09、SC-11 与 SC-10 共用 `f_world`，但均为单世界——`t_unmock` 在未 mock 时为空操作、替身注册顺序不变，合跑 6/6 绿验证；SC-01～SC-05 不使用命令替身与多世界，不受两处装配改动影响（同文件合跑 6/6 绿）。

### 用例修订记录（2026-12-17 合回验证受阻的环境装配处置）

二次开发上报（2026-12-16 12:06 UTC）后、系统收口合回前，dev 在窗口期合入了 REQ-20261216-009
（b50c7b29c，2026-12-16 12:50 UTC）：package.json dependencies 段新增 typescript 5.9.3。上一轮开发
自测基线（81c6b428b 同步的 dev）早于该合入、当时无此声明，故自测全绿；收口同步 dev（a7e66f3b1）
后声明生效，而条目工作区 node_modules 未更新——合回前验证（13:14 UTC）跑本单 12 例，全部在测试
环境装配统一入口 `i_installedAtbEnv` 报
「lite-cmd-node：npm 依赖未准备：typescript。本地链接安装不联网下载，请先在源码目录准备依赖」，
合回落账未执行，条目退回分析。

| 用例编号与名称 | 实际文件/方法 | 受影响点 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- |
| SC-01～SC-12（全部 12 例，同一装配入口） | scripts/tests/lib/installed-atb.mjs / i_installedAtbEnv（用例经 lite-board.mjs f_ensureServer 与 mock-agent.mjs f_installedPath 到达） | 环境装配：lite npm 门面对 `npm install -g <源目录>` 要求 dependencies 段声明的每个包都能从源目录向上找到 node_modules/&lt;包名&gt;/package.json | 在条目工作区补执行 `npm install`（真实准备声明依赖，新增 typescript 一包；package.json 与 package-lock.json 无变化）。原因：lite npm 本地链接安装不联网下载，缺声明依赖按契约在装配阶段拒绝；本轮用例与断言零改动，不涉及红灯登记 | `npm install` 后 `node --test scripts/tests/ui/setting/dep-debug-settings-req-20261216-004.test.mjs` 与 `node --test scripts/tests/bin/tasks/dep-debug-cli-req-20261216-004.test.mjs`（12/12 绿） |

- **执行契约（后续开发轮与合回前验证同样适用）**：跑本单用例（及一切经 `i_installedAtbEnv` 起板 /
  装 CLI 的用例）前，所在检出区须先完成 `npm install`，使 dependencies 段声明依赖在本地 node_modules
  准备就绪——lite npm 本地链接安装不联网下载，缺声明依赖会在装配阶段直接报错（本次 12 例红的根因）。
- **反查留痕**：本轮未改任何测试文件与断言；`i_installedAtbEnv` 的调用方（lite-board.mjs f_ensureServer、
  mock-agent.mjs f_installedPath）服务的全部用例同享依赖准备结果，无其他受影响用例；dev 相对本单
  工作区分支新增 7 个提交均为其他条目文档（agent-team-board/data/ 下），与本单源码无交集，无冲突面。

### 用例修订记录（2026-12-18 分析轮，BUG-20261217-027 显示口径变化的连带修订）

BUG-20261217-027 把 Node 栈调试开关的显示依据从「保存为打开，或目录是链接」改为只认磁盘（`node_modules/<库名>` 是否符号链接）。按被改入口（`scripts/lib/dep-debug.mjs` 的 `i_depDebugView` / `i_applyDepDebug`）反查本单全部 12 例：

| 用例编号与名称 | 实际文件/方法 | 受影响点 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- |
| SC-06 atb deps list 输出清单与调试状态 | scripts/tests/bin/tasks/dep-debug-cli-req-20261216-004.test.mjs / testDepsListReportsDevDirsAndDebugState | 该例原以「任务设置预置 demo-lib 开关 true、无磁盘链接」断言 debug=true；显示改为只认磁盘后，保存的 true 不再驱动显示，该断言样本失真 | `f_world` 补 `linked: true` 预置 node_modules/demo-lib 本地链接，使 debug=true 继续取自磁盘事实；断言与预期值不变，输入与注释补修订注记 | `node --test scripts/tests/bin/tasks/dep-debug-cli-req-20261216-004.test.mjs`（6/6 绿，2026-12-18 实测） |

不受影响用例与核查依据：SC-07～SC-09 断言保存落盘值与机制命令契约（打开路径 `onNode` 认显式请求，口径不变）；SC-10 / SC-11 为 SwiftPM 栈——显示与应用都继续只认任务设置（BUG-20261217-027 明确 SwiftPM 不变），不受影响；SC-01～SC-05 不涉及开关显示值。BUG-20261217-020 与 BUG-20261217-022 的 7 例完整反查结论见 BUG-20261217-027 条目 test-cases.md（结论：均不受影响，15/15 绿）。

影响说明（改动入口的反查留痕）：本单为全新能力（新设置分区 depDebug、新接口 GET /api/dep-debug/list 与 POST /api/dep-debug/toggle、新 CLI 命令组 deps、设置页新分区面板），不改既有入口的读取链；按被改入口反查全部调用方后的清单与核查依据：

- **任务设置读写链（`i_loadTaskSettings` / `i_saveTaskSettings`）新增 `depDebug` 分区**：`ui/setting/settings.test.mjs`、`scheduled-release-req-20261210-013`、`litenvi-mode-settings-req-20261214-004`、`concurrency-settings-req-20261216-003`、`test-runner-selection-req-20261203-001` 等对任务设置的断言均为分区子对象断言（如 `saved.scheduledRelease` deepEqual）或请求计数，未整对象展开 settings.json；核查依据：抽查上述文件断言形态均为分区级。实现时须保持「未知分区忽略、合法分区随保存保値」口径不回归——新增分区不落盘到无关保存即可。
- **`POST /api/tasks/settings` 路由**：现有用例按分区字段断言回包（`settings.concurrency` / `settings.litenvi` 等），新增 depDebug 分区透出为新增字段，既有断言不受影响；核查依据同上。
- **CLI 命令面新增 `deps` 命令组**：命令注册表 `scripts/lib/cli-registry.mjs` 是看板「命令」页的唯一事实源，其头注约定注册表与 atb.mjs 实际命令面的同步性由测试兜底——实现时必须同步登记 deps 命令组，否则注册表同步守护会报遗漏；本单未动既有命令，既有 CLI 用例不受影响。
- **依赖一致性预检（`deps-consistency.mjs`）与调试态的衔接**：本单不改动该口径——符号链接豁免（BUG-20261215-004）在调试态下行为不变，既有 `deps-consistency-bug-20261215-004` 用例族守护；核查依据：预检对符号链接的豁免分支已存在，本单不触碰。

## 场景登记

- **SCEN-01** 从未保存 depDebug 分区：面板父目录为空、接口透出缺省 `{ parentDir: '', deps: {} }`、清单全部未识别且开关禁用（存量项目行为不变）。（对应：SPEC-01 SPEC-02 SPEC-09 SC-01 SC-05）
- **SCEN-02** 保存合法父目录：就近反馈「已保存」、depDebug.parentDir 落盘、切走切回回显、清单按新父目录重新识别。（对应：SPEC-01 SPEC-02 SPEC-03 SC-02）
- **SCEN-03** 保存非法 depDebug（parentDir 非字符串 / deps 值非布尔）：整体拒绝（400）不落盘，既有分区不受影响。（对应：SPEC-02 SC-04）
- **SCEN-04** 任务设置 depDebug 分区损坏：读取回退缺省，不透出脏值、不报错。（对应：SPEC-02 SPEC-09 SC-05）
- **SCEN-05** 识别成功：父目录下同名目录存在且含清单文件（package.json / Package.swift）→ 展示开发目录完整路径、开关可用。（对应：SPEC-03 SPEC-04 SC-03 SC-06 SC-10）
- **SCEN-06** 识别失败：父目录未配置、路径不存在、或同名目录缺清单文件 → 显示「未识别到开发目录」、开关禁用。（对应：SPEC-03 SPEC-04 SPEC-09 SC-03 SC-06）
- **SCEN-07** 打开调试（Node 栈）：执行 `npm install --no-save <开发目录>` → 开关落盘 true、清单与锁文件逐字节不变、node_modules 链接态生效。（对应：SPEC-05 SPEC-08 SC-07 SC-12）
- **SCEN-08** 关闭调试（Node 栈）：执行无参数 `npm install` → 链接换回 npm 安装目录、开关落盘 false。（对应：SPEC-05 SPEC-06 SPEC-08 SC-08 SC-12）
- **SCEN-09** 打开失败或前置不满足（机制命令非 0、库不在清单、无开发目录）：失败说明点名库名与「失败」，开关状态不变、不产生半截状态。（对应：SPEC-05 SPEC-08 SC-09）
- **SCEN-10** SwiftPM 库开关：打开执行 `swift package edit <库名> --path <开发目录>`、关闭执行 `swift package end-edit <库名>`，Package.swift 逐字节不变、开关落盘同 Node 口径。（对应：SPEC-07 SPEC-08 SC-11）
- **SCEN-11** xcode 项目（仅 .xcodeproj/.xcworkspace，无 Package.swift）：xcodeOnly 标记、清单空、面板显示不支持说明；无任何清单项目：stacks / deps 空数组。（对应：SPEC-04 SPEC-09 SC-10）
- **SCEN-12** 重复打开已开启库 / 重复关闭已关闭库：幂等，最终开关状态与链接态一致、不报错。（对应：SPEC-05 SPEC-09 SC-07）

## 未覆盖范围

- **UC-01 调试态与依赖一致性预检的协同回归**：链接态下 deps-consistency 预检豁免符号链接是既有行为，本单不改口径、实现前后无可观测差异，无法形成有效红灯用例。（结论：不做——护栏行为，由既有 `deps-consistency-bug-20261215-004` 用例族守护；实现若误改豁免分支会立即红灯）
- **UC-02 混合栈项目（package.json 与 Package.swift 并存）**：识别逻辑与单栈逐库同构（两栈各自解析后按 stacks 并集合并 deps），无独立行为分支。（结论：不做——等价组合合并；Node 与 SwiftPM 两侧解析已由 SC-06 / SC-10 分别覆盖，实现按同一 deps 数组追加即可）
- **UC-03 npm / swift 工具自身的安装行为**：机制命令的真实效果（符号链接创建、包重装、edit 状态落盘）是第三方工具契约，ATB 用例不能声称测得真实安装结果。（结论：不做——在命令边界以替身装配并断言 ATB 的调用契约（argv、次数、落盘与状态反馈），已由 SC-07 / SC-08 / SC-11 / SC-12 覆盖；npm / swift 自身行为由各自工具的测试保证）
- **UC-04 atb deps list 文本形态（不带 --json）的逐列排版**：人读文本格式属于展示细节，信息面（库名、栈、开发目录有无、调试开关）与 --json 同源。（结论：不做——同源信息的另一渲染形态，无独立状态变化；--json 形态为机器合同已覆盖）

## 具体用例

### SPEC-01 设置入口与布局

**SPEC-01 设置入口与布局**：设置页左栏「任务流程」之后新增「依赖库调试」分区（左栏按钮文案「依赖库调试」，面板容器 id="settings-deps"）。面板自上而下为：① 机制说明文字（写明 js/ts 用 `npm install --no-save` 本地联调、SwiftPM 用 `swift package edit` 临时联调、xcode 项目暂不支持）；② 「三方库父目录」配置行——文本输入框（id="depParentDir"，aria-label「三方库父目录」，支持绝对路径或项目根相对路径如 `../`，显示绝对路径）+ 该分区「保存」按钮（id="depSave"）+ 就近状态文字（id="depStatus"，role="status"，保存成功含「已保存」、失败显示服务端原因且已填值保留可改后重试）；③ 「依赖清单」区（id="depList"，带「刷新」按钮 id="depRefresh"）——打开面板与点「刷新」时按当前父目录实时识别并逐库一行展示：库名、栈标记（Node / SwiftPM）、开发目录识别结果（完整路径或「未识别到开发目录」）与该库调试开关（checkbox，aria-label「调试模式：<库名>」；未识别到开发目录或父目录未配置时禁用）。布局与交互形态见「界面展示」。

##### SC-01 设置页出现依赖库调试分区与默认形态

- 对应规格：SPEC-01（入口与布局）、SPEC-02（缺省形态）。
- 输入：已初始化看板（无种子条目），真实页面打开设置页（默认「任务流程」面板）。
- 操作：断言左栏「依赖库调试」按钮存在并切入面板，读取面板控件与说明文字。
- 预期 1：左栏出现「依赖库调试」按钮，点击切入面板 #settings-deps（实现前红灯：按钮不存在）。
- 预期 2：面板含父目录输入 #depParentDir（默认空）、保存按钮 #depSave、状态文字 #depStatus、清单区 #depList。
- 预期 3：机制说明含「npm install --no-save」「swift package edit」「xcode 项目暂不支持」。
- 实际文件/方法：scripts/tests/ui/setting/dep-debug-settings-req-20261216-004.test.mjs · testDepDebugPanelEntryAndDefaults。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/dep-debug-settings-req-20261216-004.test.mjs",
  "method": "testDepDebugPanelEntryAndDefaults"
}
```

### SPEC-02 任务设置 depDebug 分区：存储、缺省与校验

**SPEC-02 任务设置 depDebug 分区：存储、缺省与校验**：任务设置（`runtime/tasks/settings.json`）新增 `depDebug` 分区 `{ "parentDir": "<三方库父目录，字符串，空串=未配置>", "deps": { "<库名>": true|false } }`（deps 只记各库调试开关，缺键＝从未操作过＝关闭；关闭保留 false 记录）；`GET /api/tasks/settings` 恒带出归一后的 depDebug 分区——从未保存与分区损坏（形态非法，如 parentDir 非字符串、deps 值非布尔）都按缺省 `{ parentDir: '', deps: {} }` 透出、不报错；保存走 `POST /api/tasks/settings` 的 depDebug 局部提交（子键缺省保値），parentDir 必须是字符串（显式空串视为清除）、deps 必须是「库名→布尔」对象，任一非法时保存整体拒绝（HTTP 400，说明指明 depDebug 与原因）、不落盘，其他分区不受影响。

##### SC-02 保存父目录落盘 depDebug 分区并回显

- 对应规格：SPEC-02（保存与回显）。
- 输入：设置页「依赖库调试」面板；父目录填 /mock/libs。
- 操作：点该分区保存按钮；随后切到「定时发布」面板再切回（触发重渲染）。
- 预期 1：保存后就近状态文字出现「已保存」。
- 预期 2：`runtime/tasks/settings.json` 落盘 `depDebug.parentDir=/mock/libs` 且不产生开关记录（独立观测设置文件）。
- 预期 3：切回面板后父目录输入回显 /mock/libs。
- 实际文件/方法：scripts/tests/ui/setting/dep-debug-settings-req-20261216-004.test.mjs · testDepDebugParentDirSavePersistsAndEchoes。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/dep-debug-settings-req-20261216-004.test.mjs",
  "method": "testDepDebugParentDirSavePersistsAndEchoes"
}
```

##### SC-04 服务契约拒绝非法 depDebug 分区且不落盘

- 对应规格：SPEC-02（校验与整体拒绝）。
- 输入：种子已存 `scheduledRelease` 分区的任务设置；服务契约直发 `POST /api/tasks/settings` 两种非法 depDebug 形态（parentDir=123；deps 值='yes'）。
- 操作：分别发起保存请求并读回设置文件。
- 预期 1：parentDir 非字符串返回 400，错误说明指明 depDebug（实现前红灯：未知分区被忽略返回 200）。
- 预期 2：deps 值非布尔同样返回 400。
- 预期 3：设置文件不出现 depDebug 键（不落半截配置），scheduledRelease 分区原样保留。
- 实际文件/方法：scripts/tests/ui/setting/dep-debug-settings-req-20261216-004.test.mjs · testDepDebugPartitionInvalidRejectedByContract。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/dep-debug-settings-req-20261216-004.test.mjs",
  "method": "testDepDebugPartitionInvalidRejectedByContract"
}
```

##### SC-05 读取缺省与损坏形态回退默认

- 对应规格：SPEC-02（缺省透出）、SPEC-09（存量与损坏回退）。
- 输入：①从未保存任务设置的看板；②种子写入损坏形态 `depDebug`（parentDir 非字符串、deps 值非布尔）。
- 操作：分别 `GET /api/tasks/settings` 读取归一结果。
- 预期 1：从未保存时 `depDebug` 为 `{ parentDir: '', deps: {} }`（实现前红灯：读取无 depDebug 分区）。
- 预期 2：损坏形态时同样为 `{ parentDir: '', deps: {} }`（回退默认，不透出脏值、不报错）。
- 实际文件/方法：scripts/tests/ui/setting/dep-debug-settings-req-20261216-004.test.mjs · testDepDebugLoadDefaultsAndCorruptFallback。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/dep-debug-settings-req-20261216-004.test.mjs",
  "method": "testDepDebugLoadDefaultsAndCorruptFallback"
}
```

### SPEC-03 依赖清单识别（js/ts，package.json）

**SPEC-03 依赖清单识别（js/ts，package.json）**：项目根存在 package.json 时按 Node 栈列出依赖——取 `dependencies` 与 `devDependencies` 两个分组的包名（`file:` / `link:` 开头的本地路径写法不是三方库，排除；带作用域的包按完整名逐级目录识别，如 `<父目录>/@scope/name`）；父目录已配置时对每个包名识别开发目录：`<父目录>/<包名>` 存在且其下有 package.json 即识别为该库开发目录（展示完整路径），否则「未识别到开发目录」；父目录未配置时全部依赖显示未识别；识别结果每次现算、不落盘。

##### SC-03 依赖清单识别展示与开关可用性

- 对应规格：SPEC-03（识别与展示）、SPEC-09（识别失败边界）。
- 输入：种子 package.json（demo-lib、diff 两依赖）+ 父目录 /mock/libs——demo-lib 有同名开发目录且含 package.json；diff 只有同名空目录（缺清单文件不算开发目录）。
- 操作：打开面板读取依赖清单区。
- 预期 1：清单列出两库（实现前红灯：面板不存在）。
- 预期 2：demo-lib 行展示开发目录完整路径，「调试模式：demo-lib」开关存在且可用。
- 预期 3：diff 行显示「未识别」，「调试模式：diff」开关存在但禁用。
- 实际文件/方法：scripts/tests/ui/setting/dep-debug-settings-req-20261216-004.test.mjs · testDepDebugListIdentificationAndSwitchStates。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/dep-debug-settings-req-20261216-004.test.mjs",
  "method": "testDepDebugListIdentificationAndSwitchStates"
}
```

##### SC-06 atb deps list 输出清单与调试状态

- 对应规格：SPEC-03（识别契约的 Agent 查询通道）、SPEC-08（deps list）。
- 输入：package.json 声明 demo-lib、diff；父目录下 demo-lib 有同名开发目录（含 package.json）、diff 只有空目录；node_modules/demo-lib 为指向开发目录的本地链接（2026-12-18 随 BUG-20261217-027 显示口径修订补预置，debug=true 取自磁盘事实）；任务设置预置 demo-lib 开关 true（意图留痕）。
- 操作：Agent 终端执行 `atb deps list --json`。
- 预期 1：命令成功（退出码 0）且输出可解析 JSON（实现前红灯：未知命令 deps 退出 1）。
- 预期 2：stacks 为 ['node']、xcodeOnly 为 false。
- 预期 3：deps 按清单声明顺序输出两库：demo-lib 识别到开发目录且 debug=true；diff devDir=null、debug=false。
- 实际文件/方法：scripts/tests/bin/tasks/dep-debug-cli-req-20261216-004.test.mjs · testDepsListReportsDevDirsAndDebugState。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/dep-debug-cli-req-20261216-004.test.mjs",
  "method": "testDepsListReportsDevDirsAndDebugState"
}
```

### SPEC-04 依赖清单识别（SwiftPM）与 xcode 项目不支持

**SPEC-04 依赖清单识别（SwiftPM）与 xcode 项目不支持**：项目根存在 Package.swift 时按 SwiftPM 栈解析依赖——剔除注释后扫描 `.package(url: ...)` 声明，库名取仓库地址末段并去掉 .git 后缀（按 SwiftPM 识别规则小写归一）；`.package(path: ...)` 本地路径声明已是本地目录、不列入清单；开发目录识别与 Node 栈同规则（`<父目录>/<库名>` 存在且其下有 Package.swift）；项目仅有 .xcodeproj / .xcworkspace 工程而无 Package.swift 时（xcode 项目）本单不支持——`stacks` 为空、`xcodeOnly` 为 true、清单为空并在面板展示「xcode 项目暂不支持依赖库本地调试」说明，不提供任何开关。

##### SC-10 deps list 识别 SwiftPM 与 xcode 边界

- 对应规格：SPEC-04（SwiftPM 解析与 xcode 边界）、SPEC-08（deps list）、SPEC-09（无技术栈项目）。
- 输入：三个世界——① Package.swift（url 声明 demo-kit + path 声明 LocalKit），父目录有 demo-kit 开发目录（含 Package.swift）；② 仅 demo.xcodeproj 工程；③ 无任何清单。
- 操作：分别 `atb deps list --json`。
- 预期 1：① stacks=['swiftpm']，deps 仅 demo-kit（url 声明入库、path 声明排除）且识别到开发目录（实现前红灯：未知命令）。
- 预期 2：② stacks 空、xcodeOnly=true、deps 空。
- 预期 3：③ stacks 空、xcodeOnly=false、deps 空。
- 实际文件/方法：scripts/tests/bin/tasks/dep-debug-cli-req-20261216-004.test.mjs · testDepsListSwiftPackagesAndXcodeUnsupported。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/dep-debug-cli-req-20261216-004.test.mjs",
  "method": "testDepsListSwiftPackagesAndXcodeUnsupported"
}
```

### SPEC-05 打开调试模式（js/ts：npm install --no-save）

**SPEC-05 打开调试模式（js/ts：npm install --no-save）**：对「在清单中、已识别到开发目录、当前关闭」的库打开调试模式（设置页开关或 Agent 接口）：先在项目根执行 `npm install --no-save <开发目录>`；命令成功（退出码 0）后该库开关落盘 true（`depDebug.deps.<库名>`），package.json 与 package-lock.json 逐字节不变（--no-save 口径），node_modules/<库名> 由 npm 换成指向开发目录的本地链接（本地代码改动即生效；链接态被既有依赖一致性预检豁免，BUG-20261215-004 口径）；执行失败（命令非 0）或前置不满足（库不在清单、父目录未配置、无开发目录）时动作以失败说明拒绝（含库名与原因），开关保持关闭、不产生半截状态。

##### SC-07 atb deps debug --on 打开调试并落盘

- 对应规格：SPEC-05（打开契约）、SPEC-08（Agent 接口）、SPEC-09（幂等）。
- 输入：package.json 声明 demo-lib；父目录有同名开发目录；任务设置父目录已配置；npm 替身 install --no-save 成功（按真实 npm 行为落符号链接）。
- 操作：`deps debug demo-lib --on` 两次；独立观测 npm 账本、node_modules 链接态、任务设置与清单字节。
- 预期 1：首次执行退出码 0（实现前红灯：未知命令 deps）。
- 预期 2：恰好一次 npm 调用，argv 为 `install --no-save <开发目录>`。
- 预期 3：node_modules/demo-lib 为符号链接。
- 预期 4：任务设置 deps['demo-lib'] 落盘 true；package.json 与 package-lock.json 逐字节不变。
- 预期 5：重复打开幂等——再次执行成功且开关仍为 true。
- 实际文件/方法：scripts/tests/bin/tasks/dep-debug-cli-req-20261216-004.test.mjs · testDepsDebugOnLinksLocalDevDir。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/dep-debug-cli-req-20261216-004.test.mjs",
  "method": "testDepsDebugOnLinksLocalDevDir"
}
```

##### SC-09 打开失败不置位且未声明库被拒

- 对应规格：SPEC-05（异常：失败不置位与前置校验）、SPEC-08（失败退出口径）。
- 输入：npm 替身 install --no-save 配置为失败（退出码 1）；同一世界追加未声明库 ghost-lib 的开关请求。
- 操作：`deps debug demo-lib --on`（失败）→ `deps debug ghost-lib --on`（未声明）→ 读设置与链接态。
- 预期 1：demo-lib 打开非 0 退出，说明含库名与「失败」（实现前红灯：未知命令文本不含这两要素）。
- 预期 2：开关未置位（无 true 记录）、无本地链接产生。
- 预期 3：ghost-lib 被拒（非 0 退出），说明点名 ghost-lib。
- 实际文件/方法：scripts/tests/bin/tasks/dep-debug-cli-req-20261216-004.test.mjs · testDepsDebugOnFailureKeepsStateOff。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/dep-debug-cli-req-20261216-004.test.mjs",
  "method": "testDepsDebugOnFailureKeepsStateOff"
}
```

##### SC-12 页面开关打开与关闭调试模式

- 对应规格：SPEC-05（设置页开关入口的打开通道）、SPEC-06（关闭通道）。
- 输入：种子世界（demo-lib 有开发目录）；npm 替身在命令边界装配（服务端机制命令成功）。
- 操作：进入面板点「调试模式：demo-lib」开关联动两次（开→关），等完成反馈，独立观测设置文件与 npm 账本。
- 预期 1：打开后状态文字含「已开启」、设置落盘 deps['demo-lib']=true、恰好一次 npm 且 argv 为 `install --no-save /mock/libs/demo-lib`（实现前红灯：面板与开关不存在）。
- 预期 2：关闭后状态文字含「已关闭」、设置落盘 deps['demo-lib']=false、第二次 npm argv 为无参数 `install`。
- 实际文件/方法：scripts/tests/ui/setting/dep-debug-settings-req-20261216-004.test.mjs · testDepDebugPanelToggleOnAndOff。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/dep-debug-settings-req-20261216-004.test.mjs",
  "method": "testDepDebugPanelToggleOnAndOff"
}
```

### SPEC-06 关闭调试模式（js/ts：npm install 恢复）

**SPEC-06 关闭调试模式（js/ts：npm install 恢复）**：对已开启调试的库关闭调试模式（设置页开关或 Agent 接口）：先在项目根执行 `npm install`（无参数，按清单与锁文件重装——仓库 package.json「//」登记的恢复口径，本地链接被换回 npm 安装版本）；命令成功后该库开关落盘 false，node_modules/<库名> 不再是指向开发目录的符号链接，package.json 与 package-lock.json 逐字节不变；执行失败时以失败说明拒绝，开关保持开启、不误报已恢复。

##### SC-08 atb deps debug --off 关闭恢复 npm 版本

- 对应规格：SPEC-06（关闭契约）、SPEC-08（Agent 接口）。
- 输入：调试态世界（任务设置 deps['demo-lib']=true 且 node_modules/demo-lib 已是符号链接）；npm 替身无参数 install 成功（把链接换回普通目录）。
- 操作：`deps debug demo-lib --off`；独立观测 npm 账本、链接态、任务设置与清单字节。
- 预期 1：退出码 0（实现前红灯：未知命令 deps）。
- 预期 2：恰好一次 npm 调用且 argv 为无参数 install。
- 预期 3：node_modules/demo-lib 不再是符号链接（恢复 npm 安装目录）。
- 预期 4：任务设置 deps['demo-lib'] 落盘 false；package.json 逐字节不变。
- 实际文件/方法：scripts/tests/bin/tasks/dep-debug-cli-req-20261216-004.test.mjs · testDepsDebugOffRestoresRegistryVersion。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/dep-debug-cli-req-20261216-004.test.mjs",
  "method": "testDepsDebugOffRestoresRegistryVersion"
}
```

豁免专用用例：页面关闭通道与打开通道共用 SC-12 的同一开关交互与同一动作接口（SC-12 已断言关闭后的「已关闭」反馈、落盘 false 与无参数 install 契约），页面侧无独立的关闭行为分支，统计只计一次。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/dep-debug-settings-req-20261216-004.test.mjs",
  "method": "testDepDebugPanelToggleOnAndOff"
}
```

### SPEC-07 调试模式开关（SwiftPM：swift package edit / end-edit）

**SPEC-07 调试模式开关（SwiftPM：swift package edit / end-edit）**：SwiftPM 库的调试开关走 swift package 临时联调——打开在项目根执行 `swift package edit <库名> --path <开发目录>`，关闭执行 `swift package end-edit <库名>`；命令成功后开关落盘 true / false（同 SPEC-05 / SPEC-06 口径），Package.swift 逐字节不变；失败拒绝不置位同 SPEC-05。

##### SC-11 SwiftPM 调试开关走 swift package 联调

- 对应规格：SPEC-07（SwiftPM 开关契约）、SPEC-08（Agent 接口）。
- 输入：Package.swift 项目（url 声明 demo-kit）；父目录有 demo-kit 开发目录（含 Package.swift）；swift 替身 edit / end-edit 成功。
- 操作：`deps debug demo-kit --on` → 读设置与清单字节 → `deps debug demo-kit --off` → 复读。
- 预期 1：打开成功，swift 账本首次调用为 `package edit demo-kit --path <开发目录>`（实现前红灯：未知命令 deps）。
- 预期 2：开关落盘 true，Package.swift 逐字节不变。
- 预期 3：关闭成功，swift 账本第二次调用为 `package end-edit demo-kit`，开关落盘 false。
- 实际文件/方法：scripts/tests/bin/tasks/dep-debug-cli-req-20261216-004.test.mjs · testDepsDebugSwiftEditToggles。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/dep-debug-cli-req-20261216-004.test.mjs",
  "method": "testDepsDebugSwiftEditToggles"
}
```

### SPEC-08 Agent 接口（atb deps 命令）

**SPEC-08 Agent 接口（atb deps 命令）**：atb CLI 新增 deps 命令组供 Agent 查询与打开/关闭（命令须同步登记进看板命令注册表 scripts/lib/cli-registry.mjs，经注册表同步测试）：`atb deps list [--json]` 输出当前项目依赖清单与调试状态——文本形态逐库一行（库名、栈、开发目录有无、调试开/关），`--json` 输出与 `GET /api/dep-debug/list` 同构的 JSON；`atb deps debug <库名> --on|--off` 打开/关闭调试模式，与设置页开关同一通道（同一落盘、同一机制命令）——成功回显执行结果并以退出码 0 结束，失败（库不在清单、未识别开发目录、机制命令失败）输出人话原因并以非 0 退出码结束、设置不变。

豁免专用用例：本规格是接口合同，由 SC-06（deps list 输出与 --json 形态）、SC-07 / SC-08 / SC-09 / SC-11（deps debug 的成功、失败与退出码口径）分行为覆盖——同一命令的输出、退出码与失败说明即本规格的验收面，各行为已各有专用用例，不设第 7 个重复用例，统计只计一次。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/dep-debug-cli-req-20261216-004.test.mjs",
  "method": "testDepsListReportsDevDirsAndDebugState"
}
```

### SPEC-09 边界与幂等

**SPEC-09 边界与幂等**：重复打开已开启的库、重复关闭已关闭的库按幂等处理（重跑机制命令或跳过皆可，最终「开关落盘状态 + node_modules 实际链接状态」一致、不报错）；父目录配置了不存在的路径时全部依赖未识别、开关禁用、不报错；项目既无 package.json 也无 Package.swift 也无 xcode 工程时清单为空（stacks 空数组、deps 空数组、xcodeOnly false）并提示未识别到 js/ts/swift 技术栈；从未保存 depDebug 分区的存量项目按全关缺省运行、行为不变。

豁免专用用例：各边界行为分散由 SC-07（重复打开幂等断言）、SC-03（未识别库开关禁用）、SC-10（xcode 项目与无任何清单项目的空清单通道）、SC-05（从未保存与损坏形态回退缺省）覆盖——均为对应规格主用例中同一运行序列里的断言面，无独立的可观测新状态，不设专用用例，统计只计一次。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/dep-debug-settings-req-20261216-004.test.mjs",
  "method": "testDepDebugLoadDefaultsAndCorruptFallback"
}
```

## 护栏用例（不登记，实现时不得回归）

- 任务设置「未知分区忽略、合法分区随保存保値」口径：`ui/setting/settings.test.mjs`、`scheduled-release-req-20261210-013`、`litenvi-mode-settings-req-20261214-004`、`concurrency-settings-req-20261216-003` 等既有分区级断言必须在新增 depDebug 分区后原样通过；实现若丢保値口径会大面积红灯。
- 依赖一致性预检对符号链接的豁免（BUG-20261215-004）：`bin/tasks/deps-consistency-bug-20261215-004.test.mjs` 用例族守护；调试态（node_modules 符号链接）不得被预检误报为版本漂移。
- 设置页既有分区（任务流程 / 定时发布 / 依赖库调试 / 上架目标 / Git 工作流 / 数据布局，本单新增第六分区）布局与保存：`settings-layout-req-20261031-001`（计数断言已随本单修订 5→6）与 `settings-homepage-offline-req-20261210-006`（HP-OFFLINE-01 计数与中英文清单断言已随本单修订 5→6）等守护；新增左栏按钮不得破坏既有面板切换与重绘保持。
- CLI 命令注册表同步：新增 deps 命令组必须登记进 `scripts/lib/cli-registry.mjs`（看板命令页唯一事实源，注册表与 atb.mjs 命令面同步性由测试兜底）。


### 用例修订记录（2026-12-17，BUG-20261217-022 改变「依赖库调试」交互）

BUG-20261217-022 把「依赖库调试」分区的交互从「点开关即执行」改为「勾选只改打算，点清单下方的保存按钮统一应用」，本单受影响的用例修订如下；规格不变，断言的落盘值与 npm 命令契约不变。

| 用例编号与名称 | 实际文件/方法 | 受影响点 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- |
| SC-12 页面开关打开与关闭调试模式 | scripts/tests/ui/setting/dep-debug-settings-req-20261216-004.test.mjs / testDepDebugPanelToggleOnAndOff | 操作路径 | 操作改为「勾选 → 点保存 → 等状态『已保存』」，并加断言「勾选后 npm 账本为空」。原因：原「点开关即执行」的路径已不存在；方法名保留（多处条目文档按名引用），用例标题改为「页面勾选后保存打开与关闭调试模式」 | `node --test scripts/tests/ui/setting/dep-debug-settings-req-20261216-004.test.mjs`（6/6 绿） |
| 测试夹具 f_installNpm（同文件内） | 同上 | npm 替身不落文件效果 | 改为按真实 npm 行为落链接效果。原因：BUG-20261217-022 起服务端保存后回读校验 node_modules 链接态，不落效果的替身会被如实判为打开失败 | 同上 |
| SC-01 面板默认形态、SC-02 父目录保存与回显 | 同上 | 保存按钮位置移到清单下方 | 无需修订：SC-01 只断言控件存在；SC-02 保存后清单里没有可识别的库，统一应用不执行 npm，`deps` 仍为 `{}`。实测保持绿 | 同上 |

不受影响用例与核查依据：SC-06～SC-11（CLI 侧）实测 6/6 绿——打开、关闭单库仍各恰为一条命令，SwiftPM 栈逐库 `edit / end-edit` 不变。
