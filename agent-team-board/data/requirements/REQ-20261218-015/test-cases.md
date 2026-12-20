# 测试用例 — REQ-20261218-015 发布模块中的变更记录的内容要根据 ATB 是中文还是英文自动切换，除非没有对应的语言版本的文件

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

## 用例统计

- **总数**：登记红灯用例 5 条（SC-01 ～ SC-05），护栏用例 2 条（护栏 SC-06 / SC-07，验证既有数据层边界、不登记条目用例）。分析阶段真实执行结果：5 条登记用例全部为有效断言红灯（`code: 'ERR_ASSERTION'`，新行为尚未实现属预期），2 条护栏用例绿灯（数据层「段缺失返回 missing」现状已符合 SPEC-03 口径）。
- **测试文件**：`scripts/tests/ui/build/changelog-lang-req-20261218-015.test.mjs`（页面用例与 HTTP 契约用例同文件，经 lite 链装配真实生产前后端：spawn `atb serve` + 共享真实浏览器，HTTP 契约用例直接请求生产接口观察）。
- **规格 × 用例映射**：

| 规格 | 用例 | 数量 | 文件 / 方法 | 本轮结果 |
| --- | --- | --- | --- | --- |
| SPEC-01 按界面语言读取对应语言文件 | SC-01（兼验证 SPEC-05 标题来源文件名） | 1 | 同文件 `testEnglishUiShowsEnglishChangelogSection` | 红灯（英文界面仍显示中文内容） |
| SPEC-02 对应语言文件缺失时回退 | SC-02（en 请求回退）、SC-03（zh 请求回退 + 缺省 lang 兼容） | 2 | 同文件 `testEnglishRequestFallsBackToChineseChangelog` / `testChineseRequestFallsBackToEnglishChangelog` | 红灯（服务端无回退，返回 missing） |
| SPEC-03 缺当前版本段不回退、双缺未生成 | SC-05（页面新行为：英文界面缺段显示未生成）；护栏 SC-06 / SC-07 保护服务端既有边界（不登记） | 1 登记 | 同文件 `testEnglishUiShowsNotGeneratedWhenEnglishSectionMissing` | 红灯（英文界面现显示中文内容） |
| SPEC-04 语言切换即时跟随 | SC-04 | 1 | 同文件 `testLanguageToggleSwitchesChangelogContentLive` | 红灯（切换后内容不变） |
| SPEC-05 标题来源文件名跟随实际来源 | SC-01（与 SPEC-01 共用，断言含标题） | 计入 SC-01，不重复计数 | 同 SC-01 | 红灯（同一用例） |

- **用例影响与变更说明**：本单 7 条用例全部新增（新增依据：行为为本单新引入——前端按界面语言携带 `lang`、服务端文件缺失回退、英文界面缺段显示未生成、语言切换重取、标题跟随来源）。无既有用例受影响，反查口径如下：
  - 被改动入口为 `GET /api/build/changelog`（服务端 `i_changelogSection`，调用方仅 `scripts/server.mjs` 一处）与前端 `ensureChangelog`（调用方为 `setStep` / `reconcileLifecycle`）。全仓测试目录检索 `api/build/changelog` 与 `i_changelogSection`，命中 2 个既有测试文件，逐一核对：
  - `scripts/tests/ui/build/release-plan-create-req-20261215-004.test.mjs`（SC-02）：种子两个语言文件齐全，`lang=en` 请求仍应返回 `CHANGELOG_en.md` 段（回退仅在文件不存在时触发，不触及其输入）；其缺版本段断言用不带 `lang` 的请求查 9.9.9——`CHANGELOG.md` 存在但无该段，按 SPEC-03 不回退仍返回 missing，断言不受影响。**保留，不修改。**
  - `scripts/tests/ui/build/changelog-md-render-req-20261216-014.test.mjs`：只种 `CHANGELOG.md`，中文口径读取与 markdown 渲染断言不受语言回退影响。**保留，不修改。**
  - 其余引用 CHANGELOG 的模块（`beta-flow.mjs` What's New 同步、`release-stability.mjs` 提示词清单、`/api/build/release-diff`）不在本单范围（见 README「未覆盖范围」），无用例涉及。
- **本轮执行命令**（在工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-015` 执行）：
  - 红灯核验：`node --test scripts/tests/ui/build/changelog-lang-req-20261218-015.test.mjs` → 7 用例，2 通过（护栏）/ 5 失败（登记红灯，均为 `ERR_ASSERTION`）。
  - 静态检查：`npx eslint scripts/tests/ui/build/changelog-lang-req-20261218-015.test.mjs --max-warnings 0` → 通过（0 错误 0 警告）；全仓 `npm run lint` → 通过。
- **开发阶段执行记录**（2026-12-19，工作区同上）：实现后单跑 `node --test scripts/tests/ui/build/changelog-lang-req-20261218-015.test.mjs` → 7 用例全部通过（5 条登记用例转绿 + 2 条护栏仍绿）；受影响既有用例复跑 `release-plan-create-req-20261215-004`（SC-02）与 `changelog-md-render-req-20261216-014`（SC-01 / SC-02）共 4 用例全部通过；i18n 词条改动复跑 `i18n-wiring` / `site-i18n` / `i18n-dict-node-req-20261208-005` 共 10 用例全部通过；全仓 `npm run lint` → 通过。
- **界面用例稳定性复核（litenvi v2）**：单跑循环 5 轮全部通过（每轮 7/7）；与相邻同族文件并行（`--test-concurrency=3` 同跑本文件 + changelog-md-render + release-plan-create）共 11 用例全部通过。

## 具体用例

### SPEC-01 变更记录按界面语言读取对应语言文件

规格原文：变更记录按界面语言读取对应语言文件：中文界面（含请求不带 `lang` 参数的兼容场景）读 `CHANGELOG.md` 中该版本号对应段落，英文界面读 `CHANGELOG_en.md` 中该版本号对应段落；前端请求携带当前界面语言（英文界面请求带 `lang=en`，中文界面带 `lang=zh` 或按缺省中文处理，两者等价）；只展示该版本号标题到下一个版本标题之间的段落，不带其他版本内容（沿用 REQ-20261215-004 既有口径）。

#### 正常流程

##### SC-01 英文界面变更记录显示 CHANGELOG_en.md 内容且请求带 lang=en

- 对应规格：SPEC-01（兼验证 SPEC-05）。
- 前置数据：项目根 `CHANGELOG.md` 与 `CHANGELOG_en.md` 各含 2.0.2 段（内容可区分语言）；版本计划 BLD-20261008-001（版本号 2.0.2）。
- 真实入口操作：打开发布模块 → 点右上角语言按钮切英文 → 重新选中版本（缓存作废后按英文界面读取）→ 基本信息。
- 明确预期：区块显示英文文件内容、不显示中文内容；标题来源文件名为 `CHANGELOG_en.md`；请求账本出现带 `lang=en` 的变更记录请求。
- 独立观测：页面引用块可见文本 + 区块标题文本 + 服务端请求账本（三处互相印证，不用同一字段自证）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/changelog-lang-req-20261218-015.test.mjs",
  "method": "testEnglishUiShowsEnglishChangelogSection"
}
```

### SPEC-02 对应语言文件不存在时回退另一种语言文件

规格原文：对应语言文件不存在时回退另一种语言文件：英文界面且 `CHANGELOG_en.md` 不存在时回退读 `CHANGELOG.md`，中文界面且 `CHANGELOG.md` 不存在时回退读 `CHANGELOG_en.md`；回退文件存在且有该版本号段落时展示回退语言的内容；接口仍返回 `{ text }`（不返回 missing 标记），回退只发生在「文件不存在」时。

#### 正常流程

##### SC-02 英文请求且 CHANGELOG_en.md 缺失时回退读 CHANGELOG.md

- 对应规格：SPEC-02（en 方向）。
- 前置数据：项目根只有 `CHANGELOG.md`（含 2.0.2 段）；创建 2.0.2 版本计划。
- 真实入口操作：`POST /api/build/version` 创建版本计划后请求 `GET /api/build/changelog?id=…&lang=en`。
- 明确预期：不标记 missing，返回 `CHANGELOG.md` 的 2.0.2 段内容且不带其他版本段落。
- 独立观测：接口响应 JSON（文本内容与 missing 标记互斥核对）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/changelog-lang-req-20261218-015.test.mjs",
  "method": "testEnglishRequestFallsBackToChineseChangelog"
}
```

##### SC-03 中文请求且 CHANGELOG.md 缺失时回退读 CHANGELOG_en.md

- 对应规格：SPEC-02（zh 方向与缺省兼容口径）。
- 前置数据：项目根只有 `CHANGELOG_en.md`（含 2.0.2 段）；创建 2.0.2 版本计划。
- 真实入口操作：`GET /api/build/changelog?id=…&lang=zh` 与不带 `lang` 的请求各一次。
- 明确预期：两个请求都不标记 missing，均返回 `CHANGELOG_en.md` 的 2.0.2 段内容。
- 独立观测：两次接口响应 JSON。

```code-ref-js
{
  "path": "scripts/tests/ui/build/changelog-lang-req-20261218-015.test.mjs",
  "method": "testChineseRequestFallsBackToEnglishChangelog"
}
```

### SPEC-03 文件存在但缺当前版本段时不回退（人工作答口径）

规格原文：文件存在但缺当前版本段时不回退（人工作答口径）：当前界面语言对应的文件存在但没有该版本号段落时，显示既有「变更记录尚未生成」空态（英文界面显示同义英文文案），不用另一种语言的内容顶替；两种语言文件都不存在时同样显示「变更记录尚未生成」；接口返回 `{ missing: true }`，不返回任何变更内容。

口径分层说明：数据层「段缺失返回 missing」的现状已符合（护栏 SC-06 / SC-07 保护，不登记）；页面层当前因请求不带语言参数，英文界面遇到「英文文件缺段」会错误展示中文内容——SC-05 验证的新行为是英文界面缺段时显示未生成空态，这是本单要实现的红灯。

#### 正常流程

##### SC-05 英文界面且英文文件缺当前版本段时显示未生成不回退中文内容

- 对应规格：SPEC-03（页面新行为）。
- 前置数据：`CHANGELOG_en.md` 存在但无 2.0.2 段，`CHANGELOG.md` 含 2.0.2 段；版本计划 BLD-20261008-001。
- 真实入口操作：打开发布模块 → 切英文界面 → 重新选中版本（按英文界面重新读取）。
- 明确预期：区块显示「变更记录尚未生成」空态（英文界面为同义英文文案），不回退显示中文内容；未生成态无渲染容器。
- 独立观测：基本信息区块可见文本 + 页面渲染容器计数。

```code-ref-js
{
  "path": "scripts/tests/ui/build/changelog-lang-req-20261218-015.test.mjs",
  "method": "testEnglishUiShowsNotGeneratedWhenEnglishSectionMissing"
}
```

### SPEC-04 界面语言切换后变更记录内容即时跟随

规格原文：界面语言切换后变更记录内容即时跟随：变更记录区块已展示时点击右上角语言切换按钮（EN / 中），区块内容自动切换为新界面对应语言的内容（重新读取或等价地按语言取缓存），不需要用户重新选择版本计划或重新进入页签；切换过程中沿用既有「正在读取变更记录…」加载态，读取失败沿用既有「变更记录读取失败」失败态与恢复路径；同一版本计划的选中状态与所在页签不变；只影响展示，不写任何数据。

#### 正常流程

##### SC-04 界面语言切换后变更记录内容即时跟随

- 对应规格：SPEC-04。
- 前置数据：项目根两个语言文件各含 2.0.2 段；版本计划 BLD-20261008-001；中文界面已展示中文变更记录（基线先断言）。
- 真实入口操作：点语言按钮切英文（不重新选版本、不重进页签），再切回中文；宽限等待只给重取渲染留时间、不产生超时失败，判定交给用例本体断言（红灯必须是断言失败）。
- 明确预期：切英文后区块变为英文内容且不残留中文内容；切回中文后恢复中文内容。
- 独立观测：页面引用块可见文本（操作前后两次读取）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/changelog-lang-req-20261218-015.test.mjs",
  "method": "testLanguageToggleSwitchesChangelogContentLive"
}
```

### SPEC-05 区块标题中的来源文件名跟随实际展示的文件

规格原文：区块标题中的来源文件名跟随实际展示的文件：展示 `CHANGELOG.md` 内容时标题显示「来自 CHANGELOG.md」，展示 `CHANGELOG_en.md` 内容时（英文界面正常命中或中文界面回退）标题显示「来自 CHANGELOG_en.md」，避免标题与内容来源不符、用户按标题改错文件；标题文案改动须同步中英文词典（界面文案集中在 `scripts/web/i18n.js`，BUG-20260912-001）；「未生成」「读取失败」等既有状态文案与行为不变。

##### SC-01 英文界面变更记录显示 CHANGELOG_en.md 内容且请求带 lang=en（与 SPEC-01 共用）

- 对应规格：SPEC-05 的断言（标题来源文件名含 `CHANGELOG_en.md`、不再写「来自 CHANGELOG.md」）包含在 SC-01 的预期 2 内，与 SPEC-01 共用同一用例，统计只计一次。

```code-ref-js
{
  "path": "scripts/tests/ui/build/changelog-lang-req-20261218-015.test.mjs",
  "method": "testEnglishUiShowsEnglishChangelogSection"
}
```

## 未覆盖范围

- 语言切换过程中「读取失败」的故障注入用例：失败态与恢复路径全部沿用既有行为（README「未覆盖范围」同口径），本轮未造故障注入用例。
- 浏览器语言自动检测（`navigator.languages` 含 en）进入英文界面的路径：与点语言按钮切换走同一 `atb.lang` 语言态与同一读取链路，SC-01 / SC-04 / SC-05 已覆盖语言态到内容的行为，未单独立用例。
- 服务端「中文文件在但缺段」的对称护栏（zh 方向）：与护栏 SC-06 走同一数据层代码路径（同函数同分支），SC-06 已覆盖该边界。
- 界面标题其余文案的完整国际化：不在本单规格内（见 README「未覆盖范围」）。
