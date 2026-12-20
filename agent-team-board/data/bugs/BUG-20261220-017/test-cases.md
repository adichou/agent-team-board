# 用例 — BUG-20261220-017

## 用例统计

- 总用例数：4 例（SC-01～SC-04），全部为第 1 轮分析登记的本单新行为红灯用例（登记于 run-20261220-200601-8ff7，文件与方法沿用不变，本轮未新增、未修订用例）。本单是文案修订（设置页「上架目标」分区说明与保存提示不再引用已删除的五步 / 六步机制），无占位、无未实现用例。
- 预期行为覆盖：EXPECT-01 → SC-01；EXPECT-02 → SC-02；EXPECT-03 → SC-03；EXPECT-04 → SC-04。一项预期行为一例，无跨组复用、无重复计数。
- 涉及文件与方法：`scripts/tests/ui/setting/release-target-desc-stale-bug-20261220-017.test.mjs`——test_SC01_各目标影响说明不再引用已删除机制 / test_SC02_单选项描述非空且不含五步内测表述 / test_SC03_保存成功提示不再声称页签与检查按目标变化 / test_SC04_英文界面说明同步更新不出现旧机制表述（4 个具名回调）。
- 分区与入口记录：ui 分区（`scripts/tests/ui/setting/`）。入口链：i_openSettings → i_openBoard（`scripts/tests/lib/lite-board.mjs`，spawn `atb serve` + 浏览器导航首页）→ 点「设置」→ 切「上架目标」面板；读取与保存走生产接口 `GET/POST /api/build-publish/config`。本文件私有 helper（f_waitReleasePanelSettled / f_waitStatusText / f_foldText / f_optsText）只做等待与读取、不含断言；SC-03 的落盘事实经 `environment.fs` 读配置文件独立观测。
- 第 2 轮分析红绿基线（2026-12-20，run-20261220-213932-3b0c）：本单退回分析后，BUG-20261220-016 的修复（同分区文案改为十三步动作清单口径）已合入 dev。在 dev 基线（57dbd36df）的临时检出里复制本用例文件实测：SC-01 / SC-02 / SC-04 通过（016 文案已满足其断言），SC-03 红灯（ERR_ASSERTION，保存提示仍为「已保存。版本计划页签与发布检查按新目标即时生效。」）。即 SC-03 是本单剩余修复点的有效红灯，SC-01 / SC-02 / SC-04 转为回归护栏（防止冲突解决时把 016 文案改回去）。执行命令：`node --test scripts/tests/ui/setting/release-target-desc-stale-bug-20261220-017.test.mjs`。
- 条目工作区（`agent-team-board-worktrees/BUG-20261220-017/`）当前为停放态：`scripts/web/app.js` 与 `scripts/web/i18n.js` 带未解决合并冲突标记（上报自动提交同步 dev 时与 016 修复相撞），i18n.js `node --check` 报 SyntaxError——在该停放态里跑用例属装配阻塞（页面无法加载），不代表有效红灯；以 dev 基线临时检出的实测为准。开发按 design.md 指引解决冲突并落实保存提示修订后，4 例应全部转绿。
- 环境装配记录：条目工作区首次运行时按锁文件 `npm ci` 装配依赖（147 包，npm 源，无本地链接）。

### 用例影响与变更说明（既有用例反查）

本单只改展示文案与提示字符串，不改动任何接口与行为。第 1 轮已按「改动入口反查全部调用方」口径核查 `scripts/tests/` 全目录（2026-12-20）：没有任何既有用例断言旧文案（「六步 / 五步 / 上架区域 / ASC 上架状态 / 保持五步版本计划 / 启用内测与上架检查流程 / 版本计划页签」），修订文案不会打断既有用例。设置页既有用例（settings-release-target-bug-20261204-010、settings-release-target-npm-req-20261210-009、settings.test.mjs、npm-create-desc-no-item-ids-bug-20261212-009、settings-homepage-offline-req-20261210-006 等）断言的「未检测到 ASC 凭据」「已检测到 package.json 配置了 npm 发布」提示与读取 / 保存 / 锁定 / 代创建行为均不在本单改动范围，不需要修订。

第 2 轮补充反查（2026-12-20，016 合入 dev 之后）：

- BUG-20261220-016 的修复改动面（app.js 折叠区与选项描述、i18n.js 对应词条）与本单 4 例的断言相容：016 新文案不含本单禁用的旧机制字样、三个选项描述仍非空、新词条有精确 EN 覆盖——SC-01 / SC-02 / SC-04 在 dev 实测通过即为证据；两单不冲突，本单用例无需修订。
- BUG-20261220-018 记录的 SC-SETTING-18 转红属 016 自身的用例修订，与本单用例无交集。
- i18n 词典完整性 / 提示翻译类校验属护栏用例，按登记口径不登记、不写进条目用例。

## 具体用例

### EXPECT-01 折叠区「各目标的具体影响」三段说明与当前发布模块一致

#### 正常流程

##### SC-01 各目标影响说明不再引用已删除机制

- 对应预期行为：EXPECT-01（README「预期行为」节同编号条目）。
- 前置数据：全局配置文件种子为默认形态（当前项目不涉及、其他项目 App Store）。
- 真实入口操作：打开看板 → 设置 → 上架目标面板，等读取落定后点开「各目标的具体影响」折叠区（用户实际阅读路径）。
- 明确预期：折叠区保留「App Store：」「NPM：」「不涉及：」三段目标名开头结构；不含「六步」「五步」「内测」「上架区域」「ASC 上架状态」等已删除机制字样。
- 独立观测：页面折叠区实际文案（textContent）逐词断言，红灯时诊断输出实际文案。
- 状态（2026-12-20 复核）：016 文案已在 dev 满足本例断言（实测通过）；本例转为回归护栏——工作区解决冲突取 dev 侧文案后本例继续通过，若冲突解决误取了本单旧改写或回退到缺陷文案，本例立即红灯。
- 实际文件/方法：`scripts/tests/ui/setting/release-target-desc-stale-bug-20261220-017.test.mjs` · test_SC01_各目标影响说明不再引用已删除机制。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/release-target-desc-stale-bug-20261220-017.test.mjs",
  "method": "test_SC01_各目标影响说明不再引用已删除机制"
}
```

### EXPECT-02 单选项描述不再引用已删除机制

#### 正常流程

##### SC-02 单选项描述非空且不含五步内测表述

- 对应预期行为：EXPECT-02。
- 前置数据：同 SC-01（默认配置种子）。
- 真实入口操作：打开设置页上架目标面板，读取三个单选项（App Store / NPM / 不涉及）的描述文本。
- 明确预期：三个选项与描述仍在、描述非空；描述不含「五步」「内测」字样（登记时「保持五步版本计划（默认）」「启用内测与上架检查流程」即为缺陷形态）。
- 独立观测：选项区实际文案与三个描述 span 的文本逐一断言（数量恰为 3、逐条非空）。
- 状态（2026-12-20 复核）：016 描述已在 dev 满足本例断言（实测通过）；本例转为回归护栏（作用同 SC-01）。
- 实际文件/方法：`scripts/tests/ui/setting/release-target-desc-stale-bug-20261220-017.test.mjs` · test_SC02_单选项描述非空且不含五步内测表述。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/release-target-desc-stale-bug-20261220-017.test.mjs",
  "method": "test_SC02_单选项描述非空且不含五步内测表述"
}
```

### EXPECT-03 保存成功提示不再声称页签与检查按目标变化

#### 正常流程

##### SC-03 保存成功提示不再声称页签与检查按目标变化

- 对应预期行为：EXPECT-03。
- 前置数据：默认配置种子（当前项目不涉及）。
- 真实入口操作：选择 App Store 单选并点「保存」，等状态区落定；保存交互本身不在本单改动范围，行为应保持。
- 明确预期：状态区含「已保存」且不含「版本计划页签」「发布检查」；独立落盘事实——配置文件当前项目键真实更新为 app-store（文案修订不改保存行为）。
- 独立观测：状态区实际文案断言之外，经 `environment.fs` 读 `~/.agent-team-board/build-publish.json` 核对 releaseTargets 当前项目键，与种子基线比对确认真实写入。
- 状态（2026-12-20 复核）：本例在 dev 基线实测红灯（ERR_ASSERTION，实际文案「已保存。版本计划页签与发布检查按新目标即时生效。」），是本单剩余修复点的有效红灯；落实 EXPECT-03 的词条整键替换（新键带精确 EN 词条、旧键删除，见 README 界面设计与 design.md 实施清单）后本例转绿。保存提示的英文词条同步没有独立断言用例——豁免专用用例：条目工作区停放态含未解决冲突（i18n.js 语法错误），本轮无法在核验口径下登记并核验新增红灯用例，英文侧由词条整键替换落实并经开发轮运行复核兜底。
- 实际文件/方法：`scripts/tests/ui/setting/release-target-desc-stale-bug-20261220-017.test.mjs` · test_SC03_保存成功提示不再声称页签与检查按目标变化。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/release-target-desc-stale-bug-20261220-017.test.mjs",
  "method": "test_SC03_保存成功提示不再声称页签与检查按目标变化"
}
```

### EXPECT-04 英文界面说明同步更新，不出现旧机制表述

#### 正常流程

##### SC-04 英文界面说明同步更新不出现旧机制表述

- 对应预期行为：EXPECT-04。
- 前置数据：默认配置种子；界面初始为中文。
- 真实入口操作：打开上架目标面板后点顶栏语言按钮（#btnLang）切到英文，等折叠区摘要译出「Impact of each target」（整页重翻落定的可观察信号）。
- 明确预期：选项区仍显示 App Store / NPM；折叠区与选项区不含 "six steps" / "five-step" / "store-setup" / "ASC release status" / "TestFlight" 等旧机制英文表述；且不残留中文原文（词典整段命中替换，修订后的中文句子必须有对应新词条）。
- 独立观测：英文界面下折叠区与选项区实际文案逐词断言，另以「无 CJK 字符」断言翻译覆盖。
- 状态（2026-12-20 复核）：016 的新词条已在 dev 满足本例断言（实测通过）；本例转为回归护栏。保存提示的英文词条同步归入 EXPECT-03 口径（见 SC-03 的说明）。
- 实际文件/方法：`scripts/tests/ui/setting/release-target-desc-stale-bug-20261220-017.test.mjs` · test_SC04_英文界面说明同步更新不出现旧机制表述。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/release-target-desc-stale-bug-20261220-017.test.mjs",
  "method": "test_SC04_英文界面说明同步更新不出现旧机制表述"
}
```
