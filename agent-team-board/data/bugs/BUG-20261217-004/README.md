# BUG-20261217-004 REQ-20261216-018 识别规则改版后 4 处既有用例断言过期红灯

- 状态：accepted（已接受；2026-12-17 分析完善）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：REQ-20261216-018（清单对比识别规则改版删除写死路径表，4 处既有用例的旧白名单断言未同步修订）
- 创建：2026-12-16T20:17:01.078Z

## 问题现象

REQ-20261216-018 把清单对比的文件识别规则从「写死路径表」改为「技术栈默认规则读项目配置 + 用户手动补充」（其 SPEC-09 明确删除写死路径表，commands/ 不再默认归类），实现已合入 dev；但 4 处既有用例仍按旧白名单断言，全量测试持续红灯：

- `scripts/tests/ui/build/release-diff-bug-20261216-018.test.mjs` 的 SC-01 / SC-02 / SC-03：断言插件清单（.codex-plugin / .zcode-plugin）、plugin/skills 与根 skills 技能文档、根目录 API-bin 接口文档的改动应被自动列入对应分组，实际三类分组实得空列表（新口径下这些路径不再默认归类）。
- `scripts/tests/ui/build/release-diff-layout-req-20261216-016.test.mjs` 的 SC-01：断言左栏文件列表应共列出 4 个文件，实得 3 个（commands/release.md 不再默认归类、不入左栏）。

证据：`agent-team-board/runtime/dispatch/fulltest-2026-12-16T20-13-03-977Z-disposition.md`「已知用例债 4 例」。相关条目 REQ-20261216-018、BUG-20261216-018、REQ-20261216-016 均已合入、不可交回分析，按规范另立本单修订断言。

## 复现步骤（修复前）

1. 在 agent-team-board 项目根准备依赖（`npm ci`，lite 测试链需要 node_modules 就绪）。
2. 执行 `node --test scripts/tests/ui/build/release-diff-bug-20261216-018.test.mjs`：SC-01 / SC-02 / SC-03 红灯，失败信息分别为「配置变更应含两份插件清单，实得：[]」「产品文档变更应含 plugin/skills 与 skills 的技能文档，实得：[]」「公开接口变更应含两份接口文档，实得：[]」。
3. 执行 `node --test scripts/tests/ui/build/release-diff-layout-req-20261216-016.test.mjs`：SC-01 红灯，失败信息「四类变更应共列出 4 个文件」（实得 3）。

## 预期行为

修订后这 4 处用例按 REQ-20261216-018 已实现的新口径断言，全部通过：

- EXPECT-01 插件清单改动不再默认归类：`.codex-plugin/plugin.json`、`.zcode-plugin/plugin.json` 的改动在未手动补充时不进三类分组、留在 extra 候选；经补充接口手动补充为「配置变更」后列入配置变更分组，且不串入产品文档或公开接口分组。
- EXPECT-02 技能文档改动不再默认归类：`plugin/skills/` 与根目录 `skills/` 的技能文档改动在未手动补充时不进三类分组、留在 extra 候选；手动补充为「产品文档变更」后列入产品文档变更分组（含新增 A 与修改 M 两类状态），且不串入配置或公开接口分组。
- EXPECT-03 根目录接口文档改动不再默认归类：`API-bin.md`、`API-bin_en.md` 的改动在未手动补充时不进三类分组、留在 extra 候选；手动补充为「公开接口变更」后列入公开接口变更分组，且不串入产品文档或配置分组。
- EXPECT-04 commands/ 不再默认归类：`commands/release.md` 的改动不出现在清单对比左栏文件列表；默认归类的其余文件照常列出，文件行徽标、目录段淡色、左右分栏布局等断言口径不变（带目录路径的布局断言改由夹具中的子包可执行目标文件承担）。

验收说明（归入预期行为）：以上 4 例修订后执行全绿（pass 7 / fail 0）；同模块相邻用例 release-diff-req-20261215-004、release-diff-rules-req-20261216-018、release-diff-add-files-req-20261216-018 复测全绿，无连带影响；两份修订文件 ESLint 0 错误 0 警告。

## 界面展示

不涉及界面改动：本单只修订既有测试用例的过期断言与测试夹具，不改任何业务源码与界面。
