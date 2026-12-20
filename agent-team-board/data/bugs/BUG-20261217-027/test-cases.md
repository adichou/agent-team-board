# 用例 — BUG-20261217-027 依赖库调试开关只反映保存的设置，不检测磁盘：npm install 把链接换回后页面仍显示打开

## 用例统计

- 总用例数：8（均为本轮新增的红灯行为用例，实现前全部为有效断言红灯）；另修订既有用例 1 例（REQ-20261216-004 bin SC-06，修订后保持绿）。
- 按预期行为分组（预期行为见 README「预期行为」的 EXPECT-01～EXPECT-07）：
  - EXPECT-01 调试模式以磁盘实际状态为准（每次拉清单现算）→ SC-01、SC-05 共 2 例（CLI 面与页片面）；
  - EXPECT-02 检测不缓存 → SC-02、SC-06 共 2 例；
  - EXPECT-03 显示关闭后可以直接重新打开 → SC-07 共 1 例；
  - EXPECT-04 命令行与页面同口径 → SC-01 承担 CLI 面（与 GET /api/dep-debug/list、页面共用 `i_depDebugView`），SC-05 已断言页面与接口一致，不另设；
  - EXPECT-05 应用跟随磁盘、不跟随残留记录 → SC-03、SC-04、SC-08 共 3 例（CLI 关闭零命令 / CLI 打开其他库时外部链接保持 / 页面只保存父目录零命令）；
  - EXPECT-06 SwiftPM 栈行为不变 → 豁免专用用例（见下）；
  - EXPECT-07 BUG-20261217-020 既有行为保持 → 豁免专用用例（见下）。
- 涉及测试文件与方法：
  - `scripts/tests/bin/tasks/dep-debug-disk-truth-bug-20261217-027.test.mjs`：`testDepsListReportsPlainDirAsDebugOff`（SC-01）、`testDepsListReflectsDiskChangeImmediately`（SC-02）、`testDepsDebugOffWithoutLinkRunsNoCommand`（SC-03）、`testDepsDebugOnKeepsExternallyLinkedLib`（SC-04）。
  - `scripts/tests/ui/setting/dep-debug-disk-truth-bug-20261217-027.test.mjs`：`testDepDebugSwitchShowsOffForPlainDir`（SC-05）、`testDepDebugRefreshReflectsDiskImmediately`（SC-06）、`testDepDebugReopenAfterDiskShowsOff`（SC-07）、`testDepDebugSaveParentDirOnlyRunsNoCommand`（SC-08）。
- 执行命令（限本单范围）：
  - `node --test scripts/tests/bin/tasks/dep-debug-disk-truth-bug-20261217-027.test.mjs`
  - `node --test scripts/tests/ui/setting/dep-debug-disk-truth-bug-20261217-027.test.mjs`
  - `node --test scripts/tests/bin/tasks/dep-debug-cli-req-20261216-004.test.mjs scripts/tests/bin/tasks/dep-debug-off-link-bug-20261217-020.test.mjs scripts/tests/bin/tasks/dep-debug-batch-apply-bug-20261217-022.test.mjs`（既有用例回归，bin）
  - `node --test scripts/tests/ui/setting/dep-debug-settings-req-20261216-004.test.mjs scripts/tests/ui/setting/dep-debug-off-link-bug-20261217-020.test.mjs scripts/tests/ui/setting/dep-debug-batch-apply-bug-20261217-022.test.mjs`（既有用例回归，页面）
  - `npm run lint`
- 结果（2026-12-18 分析轮，分支 atb/BUG-20261217-027）：8 例实现前全部为断言红灯（ERR_ASSERTION，红点见下表）；既有依赖库调试用例 15/15 绿（REQ bin 6、BUG-20261217-020 bin 3、BUG-20261217-022 bin 3、REQ 页面 6、BUG-20261217-020 页面 1、BUG-20261217-022 页面 2）；`npm run lint` 0 错误 0 警告。红灯用例实现后转绿的复核由开发轮执行（结果见下「执行结果（2026-12-18 开发轮）」）。
- 用例影响与变更说明（新增 8 例 + 修订 1 例，无删除）：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-01 testDepsListReportsPlainDirAsDebugOff | bin/tasks/dep-debug-disk-truth-bug-20261217-027.test.mjs | EXPECT-01 / EXPECT-04 | 设置残留 true、磁盘是 npm 普通目录时，`atb deps list --json` 应报 debug false，且识别不执行命令 | 新增：现状显示口径为「保存为打开或目录是链接」，残留记录使 debug 报 true | `node --test scripts/tests/bin/tasks/dep-debug-disk-truth-bug-20261217-027.test.mjs` |
| SC-02 testDepsListReflectsDiskChangeImmediately | 同上 | EXPECT-02 | 同一会话内链接换回后下一次识别立即反映，不缓存 | 新增：现状残留记录使换回后第二次识别仍报 true | 同上 |
| SC-03 testDepsDebugOffWithoutLinkRunsNoCommand | 同上 | EXPECT-05 | 残留 true、磁盘无链接时 `atb deps debug <库名> --off` 零命令直接成功（关闭只看磁盘是否有链接） | 新增：现状 `i_applyDepDebug` 的 offNode 认保存记录，触发一次多余的无参数 npm install | 同上 |
| SC-04 testDepsDebugOnKeepsExternallyLinkedLib | 同上 | EXPECT-05 | 打开 B 时磁盘有链接但记录没记的 A 被同一条命令带上保持链接（没提到的库跟随磁盘） | 新增：现状未提到的库沿用保存记录（false），A 的外部链接被 npm 换回 | 同上 |
| SC-05 testDepDebugSwitchShowsOffForPlainDir | ui/setting/dep-debug-disk-truth-bug-20261217-027.test.mjs | EXPECT-01 | 页面开关按磁盘回显未勾选；GET /api/dep-debug/list 同口径 debug false | 新增：现状开关按残留记录显示勾选 | `node --test scripts/tests/ui/setting/dep-debug-disk-truth-bug-20261217-027.test.mjs` |
| SC-06 testDepDebugRefreshReflectsDiskImmediately | 同上 | EXPECT-02 | 链接换回后点「刷新」开关立即显示未勾选 | 新增：现状刷新后仍显示勾选 | 同上 |
| SC-07 testDepDebugReopenAfterDiskShowsOff | 同上 | EXPECT-03 | 显示关闭后勾选保存重新打开：一条 install --no-save、目录成链接、开关显示打开 | 新增：现状显示一直为勾选，「显示关闭后重新打开」的起点不存在 | 同上 |
| SC-08 testDepDebugSaveParentDirOnlyRunsNoCommand | 同上 | EXPECT-05 | 只改父目录不碰勾选并保存：npm 账本为空、目录不被擅自链接 | 新增：现状保存按残留记录执行一次 install --no-save 把库重新链接 | 同上 |
| SC-06 testDepsListReportsDevDirsAndDebugState（既有修订） | bin/tasks/dep-debug-cli-req-20261216-004.test.mjs | REQ-20261216-004 SPEC-03 / SPEC-08 | 该例原以「任务设置预置 demo-lib 开关 true、无磁盘链接」断言 debug=true；显示口径改为只认磁盘后该断言失真 | 修订：f_world 补 `linked: true` 预置 node_modules/demo-lib 本地链接，使 debug=true 取自磁盘事实；断言与预期文字不变（补修订注记）。原因：BUG-20261217-027 变更显示依据，本例的「调试中」样本应来自磁盘而不是保存记录 | `node --test scripts/tests/bin/tasks/dep-debug-cli-req-20261216-004.test.mjs`（6/6 绿） |

- **红灯落点（实现前实测，均为 ERR_ASSERTION）**：
  - SC-01 红「预期 2」：实得 `debug: true`（残留记录参与显示）；SC-02 红「预期 2」：第二次识别仍 `true !== false`；SC-03 红「预期 2」：npm 账本实得 `[{argv: ['install']}]` 而非空；SC-04 红「预期 2」：命令实得只带 `demo-lib-b`，缺 `demo-lib-a`。
  - SC-05 红「预期 1」：开关实为勾选（`toBeChecked({checked:false})` 超时）；SC-06 红「预期 2」：刷新后仍勾选；SC-07 红「预期 1」：初始开关为勾选（后续重开流程被起点缺失阻断）；SC-08 红「预期 1 基线」：初始开关为勾选（其后的零命令断言在实现后随流程核验）。

- **执行结果（2026-12-18 开发轮，分支 atb/BUG-20261217-027）**：8 例全部转绿，逐例核对——
  - SC-01 绿：清单报 `debug: false` 且零命令（预期 1～3 全过）；SC-02 绿：第一次识别 true（基线）、换回后第二次立即 false；SC-03 绿：退出 0、npm 账本为空、目录保持普通目录、清单报 false；SC-04 绿：恰好一条命令同时带 `demo-lib-a`、`demo-lib-b`，两库均为符号链接。
  - SC-05 绿：开关未勾选、`GET /api/dep-debug/list` 同口径 `debug: false`；SC-06 绿：刷新前勾选（基线）、刷新后立即未勾选；SC-07 绿：初始未勾选，保存后恰好一条 `install --no-save /mock/libs/demo-lib`、目录成符号链接、落盘 true、开关显示打开；SC-08 绿：状态含「已保存」、npm 账本为空、目录保持普通目录、开关保持未勾选。
  - 稳定性复核：新页面文件单跑 3 轮均 4/4 绿；同族页面并行一轮 20/20 绿（disk-truth + REQ-20261216-004 + BUG-20261217-020 + BUG-20261217-022 四个依赖库调试文件，外加同样引用该面板的 settings-layout-req-20261031-001 与 settings-homepage-offline-req-20261210-006，共 6 文件并发，覆盖面不小于计划的 5 文件）。
  - 既有用例回归：bin 3 文件合跑 12/12 绿（REQ bin 6、020 bin 3、022 bin 3）；页面 3 文件合跑 9/9 绿（REQ 页面 6、020 页面 1、022 页面 2）；相邻设置页用例抽跑 10/10 绿。
  - `npm run lint` 0 错误 0 警告（退出码 0）；新页面用例不直接使用页面全局，eslint.config.mjs 无需加名。

- **受显示口径变化影响的既有用例反查**（按被改动入口 `scripts/lib/dep-debug.mjs` 的 `i_depDebugView` / `i_applyDepDebug` 反查全部调用方：服务路由 `GET /api/dep-debug/list`、`POST /api/dep-debug/toggle`、`POST /api/dep-debug/apply` 与 `atb deps list / debug` 命令；测试面共 6 个既有文件，逐个核查）：

| 测试文件 | 是否受影响 | 核查依据 |
| --- | --- | --- |
| scripts/tests/bin/tasks/dep-debug-cli-req-20261216-004.test.mjs | 受影响，SC-06 已修订（其余 5 例不受影响） | SC-06 原断言「残留记录 true → debug true」与磁盘为准的新口径冲突，已补预置链接（见上表）；SC-07～SC-09 断言保存落盘值与机制命令契约（打开路径 `onNode` 认显式请求，不变）；SC-10 / SC-11 为 SwiftPM 栈（显示继续只认任务设置，EXPECT-06 口径），不受影响 |
| scripts/tests/ui/setting/dep-debug-settings-req-20261216-004.test.mjs | 不受影响（6/6 绿） | SC-02 断言「保存父目录后 deps 记录为空」：新口径下页面提交 demo-lib 显式 false、磁盘无链接时 offNode 为空、不落开关，记录保持空；SC-03 只断言控件存在与启禁；SC-12 勾选/取消后保存的断言对象是落盘值与命令契约，勾选状态由用户操作产生，与显示回显无关 |
| scripts/tests/bin/tasks/dep-debug-off-link-bug-20261217-020.test.mjs | 不受影响（3/3 绿） | SC-01 / SC-02 的世界是「链接在 + 记录 true」，offNode 改为只看磁盘后仍命中（链接在），命令契约不变；SC-03 断言「链接在、记录 false → debug true」恰是新口径要保留的磁盘事实 |
| scripts/tests/ui/setting/dep-debug-off-link-bug-20261217-020.test.mjs | 不受影响（1/1 绿） | SC-04 断言「链接在 → 开关显示打开 → 可再关」，与磁盘为准的显示口径同向；关闭路径同上，offNode 仍命中链接事实 |
| scripts/tests/bin/tasks/dep-debug-batch-apply-bug-20261217-022.test.mjs | 不受影响（3/3 绿） | SC-01 第二次打开时 A 已是链接（新口径下未提到的 A 跟随磁盘 → 仍带上，与现状「记录 true」结果一致）；SC-02 / SC-03 的断言对象是命令契约、链接态与落盘值，均不受显示口径影响 |
| scripts/tests/ui/setting/dep-debug-batch-apply-bug-20261217-022.test.mjs | 不受影响（2/2 绿） | SC-04 / SC-05 的勾选状态由用户操作产生（勾选即改打算），保存提交的是显式表态；断言落盘值、命令契约与失败反馈，不涉及残留记录回显 |

- **豁免专用用例**：
  - EXPECT-06（SwiftPM 栈行为不变）：行为不变，无新红灯可登记。由既有用例回归承担——REQ-20261216-004 bin SC-10（SwiftPM 清单识别与 debug=false，显示继续只认任务设置）、SC-11（swift package edit / end-edit 开关与落盘）。代码层核对：`i_depDebugView` 的链接判定只用于 Node 栈，SwiftPM 行仍取 `depDebug.deps`；应用侧 `wanted` 对没提到的库按栈区分，SwiftPM 维持跟随保存记录。本轮实测 bin REQ 文件 6/6 绿。
  - EXPECT-07（BUG-20261217-020 既有行为保持）：「目录是链接时开关显示打开、可以再次关闭」正是磁盘为准口径的自然结论，既有用例 bin SC-03 与页面 SC-04 直接覆盖且保持绿（本轮实测 4/4 绿），作护栏不另登记。

- **未覆盖范围**：`node_modules` 不可读（权限异常）时按「不是链接」显示关闭的设计边界，未单独造故障用例——`f_isLinkedPackage` 的 try/catch 回退与清单损坏回退同构，既有 SC-05（读取损坏形态回退）覆盖同型回退路径；「链接目标不是父目录下识别到的开发目录」按「是链接」算打开（README 风险与边界），未单独造用例——显示事实只取 `lstat` 结果，目标合法性本单不校验；设置页机制说明补句的文案断言不单独登记（SC-01 面板形态用例已按 `includes` 断言说明关键口径，补句属文案增量，随开发轮的 i18n 同步测试回归）。

## 具体用例

### EXPECT-01 调试模式以磁盘实际状态为准（每次拉清单现算，保存的值不参与显示）

#### 正常流程

##### SC-01 设置残留打开而磁盘是普通目录时清单报为关闭

- 对应预期：EXPECT-01（README 预期行为清单）、EXPECT-04（CLI 与页面同口径的 CLI 面）。
- 前置数据：独立项目世界——`package.json` 声明 demo-lib；父目录有同名开发目录；任务设置 `deps['demo-lib']=true`（残留）；`node_modules/demo-lib` 为 npm 安装普通目录；不注册 npm 替身。
- 操作：agent 终端执行 `atb deps list --json`。
- 预期：debug 为 false 且识别零命令；残留记录不参与显示。
- 红灯依据（实现前实测）：预期 2 失败——实得 `debug: true`。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/dep-debug-disk-truth-bug-20261217-027.test.mjs",
  "method": "testDepsListReportsPlainDirAsDebugOff"
}
```

##### SC-05 残留打开而磁盘是普通目录时页面开关显示未勾选

- 对应预期：EXPECT-01（页面面），交叉覆盖 EXPECT-04（接口与页面同数据源）。
- 前置数据：设置页世界——残留 true、`node_modules/demo-lib` 为 npm 安装普通目录；不注册 npm 替身。
- 操作：打开设置页切入「依赖库调试」面板读开关；经生产 HTTP 读 `GET /api/dep-debug/list`。
- 预期：开关未勾选；接口 `deps[0].debug` 为 false。
- 红灯依据（实现前实测）：预期 1 失败——开关为勾选（残留记录参与显示）。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/dep-debug-disk-truth-bug-20261217-027.test.mjs",
  "method": "testDepDebugSwitchShowsOffForPlainDir"
}
```

### EXPECT-02 检测不缓存：磁盘一变，下一次拉清单立即反映

#### 正常流程

##### SC-02 链接换回后下一次识别立即反映

- 对应预期：EXPECT-02（CLI 面）。
- 前置数据：链接 + 残留 true 的世界；第一次识别为 true 基线；用 lite-fs 把链接换回普通目录。
- 操作：两次 `atb deps list --json`，中间替换磁盘形态。
- 预期：第一次 true（基线）；第二次立即 false；两次识别零命令。
- 红灯依据（实现前实测）：预期 2 失败——第二次识别仍 `true`。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/dep-debug-disk-truth-bug-20261217-027.test.mjs",
  "method": "testDepsListReflectsDiskChangeImmediately"
}
```

##### SC-06 链接换回后点刷新开关立即显示未勾选

- 对应预期：EXPECT-02（页面板「刷新」入口，同一次会话不重启）。
- 前置数据：链接 + 残留 true 的世界；打开面板确认基线勾选；lite-fs 换回普通目录。
- 操作：点「刷新」，等新一轮清单到达后读开关。
- 预期：刷新前勾选（基线）；刷新后立即未勾选。
- 红灯依据（实现前实测）：预期 2 失败——刷新后仍勾选。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/dep-debug-disk-truth-bug-20261217-027.test.mjs",
  "method": "testDepDebugRefreshReflectsDiskImmediately"
}
```

### EXPECT-03 显示关闭后可以直接重新打开

#### 正常流程

##### SC-07 显示关闭后勾选保存重新打开调试模式

- 对应预期：EXPECT-03。
- 前置数据：残留 true、`node_modules/demo-lib` 为 npm 安装普通目录；npm 替身开板后装配（install --no-save 建链接）。
- 操作：打开面板 → 勾选（不执行命令）→ 保存 → 独立观测命令账本、链接态、设置文件与保存后开关回显。
- 预期：初始未勾选；保存后恰好一条 `install --no-save /mock/libs/demo-lib`；目录成符号链接、落盘 true；开关显示打开。
- 红灯依据（实现前实测）：预期 1 失败——初始开关为勾选，重开流程的起点不存在。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/dep-debug-disk-truth-bug-20261217-027.test.mjs",
  "method": "testDepDebugReopenAfterDiskShowsOff"
}
```

### EXPECT-04 命令行与页面同口径

- 对应预期：EXPECT-04。
- 豁免专用用例：`atb deps list --json`、`GET /api/dep-debug/list` 与页面开关共用 `i_depDebugView` 一个数据源，同口径由 SC-01（CLI 面）与 SC-05（页面 + 接口面）分别断言，不设第三例。

### EXPECT-05 应用跟随磁盘，不跟随残留记录

#### 正常流程

##### SC-03 残留记录下的关闭动作零命令直接成功

- 对应预期：EXPECT-05（CLI 关闭面：磁盘无链接就不执行命令）。
- 前置数据：残留 true、npm 安装普通目录；npm 替身观测命令。
- 操作：`atb deps debug demo-lib --off`，观测账本、链接态与清单。
- 预期：退出 0；npm 账本为空；目录保持普通目录；清单报 false。
- 红灯依据（实现前实测）：预期 2 失败——实得一条 `install`。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/dep-debug-disk-truth-bug-20261217-027.test.mjs",
  "method": "testDepsDebugOffWithoutLinkRunsNoCommand"
}
```

##### SC-04 打开其他库时磁盘已有链接的库被同一条命令带上

- 对应预期：EXPECT-05（应用跟随磁盘面：没提到的库跟随磁盘，不因记录缺失被换回）。
- 前置数据：A、B 两库均有开发目录；A 为外部链接、记录 false；npm 替身只把本条参数里的库做成链接。
- 操作：`atb deps debug demo-lib-b --on`，观测命令与两库链接态。
- 预期：恰好一条命令同时带 A、B；A 的链接保持、B 建成链接。
- 红灯依据（实现前实测）：预期 2 失败——命令只带 B，A 的链接被换回。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/dep-debug-disk-truth-bug-20261217-027.test.mjs",
  "method": "testDepsDebugOnKeepsExternallyLinkedLib"
}
```

##### SC-08 只改父目录保存不执行 npm 命令

- 对应预期：EXPECT-05（页面保存面：只保存父目录、不碰勾选，零命令）。
- 前置数据：残留 true、npm 安装普通目录；npm 替身开板后装配。
- 操作：打开面板 → 重填父目录（值不变）→ 保存 → 观测账本、链接态与开关回显。
- 预期：状态含「已保存」；npm 账本为空；目录保持普通目录；开关保持未勾选。
- 红灯依据（实现前实测）：基线断言失败——初始开关为勾选（实现后随流程核验零命令断言：现状会执行一次 install --no-save 并建链接，`npmCalls` 断言将接住）。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/dep-debug-disk-truth-bug-20261217-027.test.mjs",
  "method": "testDepDebugSaveParentDirOnlyRunsNoCommand"
}
```

### EXPECT-06 SwiftPM 栈行为不变

- 豁免专用用例：理由见「用例统计」——行为不变、无新红灯；由 REQ-20261216-004 bin SC-10 / SC-11 回归承担（本轮 6/6 绿），代码核对见统计节。

### EXPECT-07 BUG-20261217-020 既有行为保持（目录是链接时显示打开、可再次关闭）

- 豁免专用用例：理由见「用例统计」——既有 bin SC-03 与页面 SC-04（dep-debug-off-link-bug-20261217-020）直接覆盖该行为且与新口径同向，作护栏不登记（本轮 4/4 绿）。
