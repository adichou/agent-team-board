# 设计 — BUG-20261225-007 清单对比分组改四组后 release-diff-layout 存量用例仍断言旧三组标题

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261221-004（状态 merged，经 `atb list` 核验存在）。

引入提交：`4a31c4a9b`（功能，2026-12-25 12:28 +0800）。`git log -L334,334:scripts/lib/release-inspect.mjs` 定位到该提交把分组标题映射从 `const groupTitle = { config: '配置变更', api: '公开接口变更', docs: '产品文档变更' }` 改为 `const groupTitle = { skills: 'SKILLS 文件', config: '配置文件', docs: '产品使用文档', api: '对外接口文件' }`（REQ-20261221-004 把清单对比改为四组，release-inspect.mjs 文件头注释同口径）。同提交还把归类主体改为读「项目目录」catalog（`f_releaseDiff` → `i_matchProjectDir`），对外接口文件不再有默认规则行、不再按 SwiftPM 内置规则自动归类。

### 证据链

1. `scripts/tests/ui/build/release-diff-layout-req-20261216-016.test.mjs`（修订前第 95 行）：`assert.deepEqual(groupTitles.filter(...), ['配置变更', '公开接口变更', '产品文档变更'], '分组标题应为三类…')` —— 仍是旧三组口径。同批测试提交 8b662d95e 的 `--stat` 里没有这个文件（已 `git show --stat 8b662d95e` 核验，其更新了 lite-board.mjs、project-dirs-release-diff、check-diff-coverage、config-scope、prompt-declares、prompt 等用例并删除三个下线用例文件）。
2. 失败日志：`agent-team-board/runtime/dispatch/fulltest-2026-12-25T05-06-00-919Z.log` 行 6116（`not ok 1123`），actual 即四组新标题带计数括号 8 段。
3. 主仓单跑 2 遍、本单工作区单跑 1 遍均稳定复现（3 pass / 1 fail）；上一轮（04-25 轮，合回前）无此失败。
4. 定性：分组改造是 REQ-20261221-004 的有意行为（新用例 project-dirs-release-diff-req-20261221-004.test.mjs 按四组断言，本单工作区回归 3/3 绿），本用例属存量断言未同步，不是产品回归。
5. 第二过时点（分析阶段复核发现）：`scripts/lib/project-dirs-store.mjs` 的 `i_projectDirsCatalog` 注释明示「对外接口文件没有默认行」；`scripts/web/build.js` 注释明示「extra 候选不进页面列表」。红灯日志四组计数 SKILLS（0）/ 配置（1）/ 产品文档（2）/ 对外接口（0）与之吻合——种子里 `subpkg/Sources/app/main.swift` 未命中 catalog 条目留 extra，左栏只剩 3 个文件，用例的「恰好 4 个文件」「main.swift 徽标」「目录淡色」断言全部过时。

## 方案（分析阶段已按 v2 口径完成修订与实测）

只改测试、不改生产代码（页面行为符合 REQ-20261221-004 确认交付）。修订对象唯一：`scripts/tests/ui/build/release-diff-layout-req-20261216-016.test.mjs`。

1. **分组断言四组化（EXPECT-01）**：SC-01 预期 3 的 deepStrictEqual 由旧三组改为 `['SKILLS 文件', '配置文件', '产品使用文档', '对外接口文件']`，诊断消息与注释同步；断言形态保持「过滤计数括号后精确相等」，不放宽。
2. **夹具补 catalog 手动条目（EXPECT-02）**：`f_seedBaseFiles` 增加「项目目录」catalog 写入（`agent-team-board/runtime/project-dirs/catalog.json`，`migratedAt` 置位避免触发迁移，形态照抄 project-dirs-release-diff 夹具的 `f_seedCatalog`），手动目录条目 `api: [{ path: 'subpkg', type: 'dir' }]` 让 `subpkg/Sources/app/main.swift` 继续进入左栏对外接口文件组。**为什么补条目而不是删断言**：REQ-20261216-016 的口径 2「路径目录淡色、文件名正常色」必须继续有守护，种子里有目录路径的文件只有 main.swift；对外接口分类自 REQ-20261221-004 起没有默认规则行，不补手动条目它就不进左栏，删断言即丢覆盖（放宽）。补条目后 main.swift 行会带「补充」标记与「移出」按钮（手动条目命中，`build.js f_manualOf` 支持目录条目），均在该按钮元素之外，不影响既有徽标 / 行内文字断言。
3. **同步注释与单号注记**：文件头与用例注释里「SwiftPM 默认规则归公开接口」「默认归类 4 个文件」等过时表述改为新口径（四组 + 手动条目归类），单号注记追加 BUG-20261225-007 修订记录。
4. **不改的部分**：SC-02（点选语义渲染）、SC-03（折叠 docs 分组——docs 键在四组下仍在）、SC-04（读取失败与重试）零改动；`commands/release.md` 不列入左栏的断言保留（未命中条目的事实不变）。

### 实测记录（本单工作区）

- 修订前：`node --test scripts/tests/ui/build/release-diff-layout-req-20261216-016.test.mjs` → 4 例 3 绿 1 红（ERR_ASSERTION，红在分组标题 deepStrictEqual）。
- 修订后：同命令 → 4/4 全绿；`npm run lint` → 0 错误 0 警告，退出码 0；`node --test scripts/tests/ui/build/project-dirs-release-diff-req-20261221-004.test.mjs` → 3/3 绿（四组口径邻接回归）。

### 开发阶段实施记录（BUG-20261225-007 认领后）

- 分析阶段修订遗留两处方案第 3 点（注释同步）未覆盖的过时表述，开发阶段补齐（仍只改该测试文件的注释与断言诊断消息，不动断言事实）：SC-01 JSDoc「输入」行的「SwiftPM 默认规则归公开接口变更」改为「经 catalog 手动目录条目归对外接口文件组」；listed 断言诊断消息「左栏应恰好列出默认归类的 4 个文件」改为「左栏应恰好列出配置、产品文档与对外接口（手动条目）的 4 个文件」。
- 开发阶段复跑核验（本单工作区）：`npm run lint` 0 错误 0 警告（退出码 0）；修订用例 `node --test scripts/tests/ui/build/release-diff-layout-req-20261216-016.test.mjs` 单跑 2 遍均 4/4 全绿；邻接回归 `project-dirs-release-diff-req-20261221-004.test.mjs` 3/3 绿。
- 上报核验结论：上报被用例保护检查拦下——认领时留存的 SC-01 文本（分析阶段修订版）已作为已确认用例，开发阶段对用例正文的两处注释补齐构成对已确认用例的修改。断言与夹具修订本身正确且全绿，需要变动的只是用例正文内的注释文字，按「用例确需变动交回 AI 分析阶段修订」处理（run receipt --result returned），工作区停放保留补齐现场，由分析侧确认或取舍这两处注释后重新排期。

### 分析侧定稿记录（交回分析轮，2026-12-25）

分析侧在停放工作区核实开发交回原因，逐项属实：

1. 分析阶段的修订（分组断言四组化、夹具补 catalog 手动条目、单号注记）已在停放提交里，断言与夹具全绿——与「开发阶段实施记录」前两条一致。
2. 开发补齐的两处注释（停放提交 `ecd71f3a7`）均为注释与断言诊断消息的文字修订，未动断言事实与夹具，且表述与 REQ-20261221-004 落地口径一致：SC-01 JSDoc「输入」行改为「经 catalog 手动目录条目归对外接口文件组」（与夹具 `api: subpkg` 手动条目归类事实一致）；listed 断言诊断消息改为「左栏应恰好列出配置、产品文档与对外接口（手动条目）的 4 个文件」（与左栏 1+2+1 的实际构成一致）。两处**予以定稿**，无取舍调整。
3. 全文检索该用例文件无其他过时表述残留（其余「默认归类」字样均为 commands/ 新口径的正确表述与 BUG-20261217-004 历史注记）。

定稿后复跑（本单工作区）：修订用例 `node --test scripts/tests/ui/build/release-diff-layout-req-20261216-016.test.mjs` 4/4 全绿；邻接回归 `project-dirs-release-diff-req-20261221-004.test.mjs` 3/3 绿；`npm run lint` 0 错误 0 警告（退出码 0）。**本单用例的全部变动到此定稿，开发阶段不再需要改用例正文**——开发按 test-cases.md「执行命令」节复跑核验后上报即可。

### 调用链反查（不扩大改动面）

全仓检索旧三组标题字面量（'配置变更' / '公开接口变更' / '产品文档变更'）：`scripts/web/app.js` 10022～10034 与 `scripts/web/i18n.js` 123～129、2484 属需求报告摘要「关键代码变更」行及其词条（另一功能，仍在使用，不属过时）；`scripts/tests/ui/requirements/` 下 20 余处命中均为该功能的用例断言。release-diff 面除本用例外无其他旧三组使用点——不扩大改动范围，无需挂起征求人工意见。

### 修复落点

- `scripts/tests/ui/build/release-diff-layout-req-20261216-016.test.mjs`（唯一改动文件：导入 i_BOARD_ROOT、f_seedBaseFiles 补 catalog、SC-01 注释 / 单号注记 / 分组断言与文件计数消息修订）。
- 本单开发阶段无剩余代码工作：分析阶段已按 v2「不得把用例修改留到 AI 开发阶段」完成修订与实测；开发按 test-cases.md 的执行命令复跑核验后上报即可。
