# 测试报告 — REQ-20261226-001 2.0.3 发布检查第 1 次

- 时间：2026-12-26T02:59:23.179Z
- 执行者：dev-worker-3
- 测试框架：node:test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261226-001
- 上报时工作区 HEAD：603f53a4ff039a8167165966397627e50dbe0f9a

2.0.3 发布检查第 1 次：版本号 2.0.3 写入 5 文件 6 处（package.json 经 setVersion、锁文件 2 处、三宿主插件清单）；16 个变更项逐项核对、路径全部可达；CHANGELOG 中英补 2.0.3 段；README/GUIDE/FEATURES/DESIGN/AGENTS/API-bin 中英按实际行为优化（npm 第⑬步改人工上传、清单对比四组、设置八分区、受保护路径、服务单实例）；lint 0 错误 0 警告，关联用例 53 例全过。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

## 发布检查处理结论（人工对照 README 验收标准逐项核对）

说明：本次是 **第 1 次** 发布检查，版本计划 BLD-20261226-001 · 2.0.3，依据当前已合入的 94 个条目（25 项需求 REQ + 69 项缺陷 BUG，编号清单见本单 README）。处理都在条目工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261226-001` 内完成，未推送、未上传 npm、未代点发布；提交由系统随本单收口完成。

### 一、版本号写入

- 写入位置共 5 个文件 6 处，均为 2.0.3，互相一致：`package.json` 顶层（经栈目录 `js/package-info` 的 `i_setVersion` 定点写回，返回 `{ ok: true }`，其余字节不动）、`package-lock.json` 顶部与根包 `packages[""]` 两处、`.claude-plugin/plugin.json`、`.zcode-plugin/plugin.json`、`.codex-plugin/plugin.json` 各一处。
- 与 README「核对起点」的差异：README 只点名 `.claude-plugin` 与 `.zcode-plugin` 两份插件清单，实际仓库还有 `.codex-plugin/plugin.json`（同样带 2.0.2），按「所有带版本字段的位置」一并写入，避免三份宿主清单版本不一致。
- `package-lock.json` 里剩余的 `"version": "2.0.2"` 字样属于第三方依赖，未改。复核命令输出：`grep` 四份清单均 2.0.3；`node -e` 读锁文件输出 `2.0.3 2.0.3`。

### 二、发布变更清单 16 项逐项结论

清单以 main 为基准比较 dev，与清单对比页同源；人工对照页面时 `package.json` 会多出 `version` 一行差异，属本次写版本号的预期现象，不是清单项数变化。

| 分组 | 变更项 | 路径可达性 | 描述准确性 / 结论 |
| --- | --- | --- | --- |
| SKILLS 文件 | 修改 skills/atb-dev/tech/node.md | 存在 | 与 dev 实际一致（新增「装依赖后执行 `atb deps sync`」说明，对应已合入的 BUG-20261222-016 / BUG-20261217-022 的 `deps sync` 命令），无需修改 |
| 配置文件 | 新增 arch/protected-paths.json | 存在，内容为 `{"version":1,"paths":["arch/**"]}` | 与 REQ-20261221-011 一致 |
| 配置文件 | 新增 arch/stack-public-api.json | 存在 | 与 REQ-20261221-005 一致，lint 规则 `atb-local/stack-api-manifest-consistency` 在本次 lint 中通过 |
| 配置文件 | 修改 eslint.config.mjs | 存在 | 本次 `npm run lint` 0 错误 0 警告 |
| 配置文件 | 修改 package-lock.json | 存在 | 版本号两处已为 2.0.3 |
| 配置文件 | 修改 package.json | 存在 | 版本号 2.0.3；`bin` 仅声明 `atb → bin/atb`，无 `exports`；`files` 清单所列文档均在根目录存在 |
| 产品使用文档 | 修改 AGENTS_en.md | 存在 | 已随本单更新复核版本行为 BLD-20261226-001（2.0.3）；正文与当前流程文件（closeout.md、SKILL.md）逐条对照一致 |
| 产品使用文档 | 修改 AGENTS.md | 存在 | 同上 |
| 对外接口文件 | 修改 scripts/atb.mjs | 存在；`bin/atb` 末尾 `exec node "$root/scripts/atb.mjs" --via-wrapper "$@"` 能追到 | 真正的命令入口，`atb --help` 当前 114 行 |
| 对外接口文件 | 修改 skills/atb-dev/SKILL.md | 存在 | 新增「公共接口变更只在分析阶段定」，与 REQ-20261221-005 一致 |
| 对外接口文件 | 修改 skills/atb-refine/SKILL.md | 存在 | 与 v2.md 同步说明 TypeScript 被识别但测试为 .mjs 的登记口径（BUG-20261221-009），一致 |
| 对外接口文件 | 修改 skills/atb-refine/v2.md | 存在 | 同上 |
| 对外接口文件 | 修改 skills/atb-req/batch.md | 存在 | 根文档随收口进 dev 的口径，与当前收尾规则一致 |
| 对外接口文件 | 修改 skills/atb-req/closeout.md | 存在 | 同上 |
| 对外接口文件 | 修改 skills/atb-req/SKILL.md | 存在 | 同上，另含无红灯声明豁免规格映射（2026-12-21）的说明，与上报行为一致 |
| 对外接口文件 | 修改 skills/references/stack-support.md | 存在 | 新增第七节公共接口清单约定，与 arch 目录一致 |

16 项全部存在、全部检查到，无路径不可达项。

### 三、发布文档逐份处理结论

核对依据是 dev 上的实际代码与界面文案（`scripts/web/i18n.js`、设置页导航、`build-publish` 的第⑬步实现等），不按需求文字推断。

| 文档 | 结论 | 改了什么 |
| --- | --- | --- |
| CHANGELOG.md / CHANGELOG_en.md | 需要补 | 新增「2.0.3 发布流程加固与设置整合」段落（中英各一），按版本发布 / 合回与独立工作区 / 设置与看板 / Swift 与 atb-lintest / 工程与稳定性五节写明本版 25 项需求与 69 项缺陷修复的要点 |
| README.md / README_en.md | 需要更新 | 「版本说明」改为 2.0.3 及四条重点（npm 上传交还终端、路径分类统一到项目目录、受保护路径、全量测试中标注与服务单实例），上一版说明改为 2.0.2 |
| GUIDE.md / GUIDE_en.md | 需要更新 | ①启动看板：补「版本：」输出行、同一机器只允许一个服务实例；设置由四类改为八个分区并说明特性开关。②发一个版本第 2 步：清单对比由三类改为四组，归类到「设置 → 项目目录」改。③第 4 步：第 4 项检查含未提交的非条目文档。④删除已下线的「npm 两步验证」小节与「补传 npm 包」说明，改为「上传到 npm 要自己在终端做」（等待人工上传 → 终端执行 → 查询版本收口），并补发布页「补做完成」 |
| FEATURES.md / FEATURES_en.md | 需要更新（过时描述最多） | ①适用版本 2.0.3。②独立工作区：补「全量测试中」标注、受保护路径、`atb deps sync`。③定时任务：cron 字段顺序原文写成「分 时 日 周 月」，按界面文案更正为「分 时 日 月 周」，并写明重跑最多两轮。④清单对比：三类改四组，归类取自「项目目录」，入口与「复制分析提示词」说明同步。⑤新增「发布模块特性开关」小节；发布检查补根目录其他产品使用文档一并核对。⑥第 4 步检查、第 12 步补做完成、第 7 步冲突文件。⑦删除「npm 两步验证」整节与「补传 npm 包」，新增「上传到 npm：等待人工上传」。⑧上架目标里 NPM 的描述改为等待人工上传；删除已下线的「分支浏览」页签。⑨设置由四类改为八个分区，逐分区说明（任务流程 / 项目目录 / 特性开关 / 依赖库调试），依赖库开关按磁盘实际链接状态显示。⑩代码检视变更分类补 SKILLS 文件 |
| DESIGN.md / DESIGN_en.md | 需要更新 | 「发布前先看清单对比」三类改四组并说明取自「项目目录」；技术方案补 `project-dirs-store`；十三步说明补第⑬步 NPM 的人工上传口径；质量管理新增「受保护路径」一条 |
| AGENTS.md / AGENTS_en.md | 仅更新复核标记 | 「本文随发布计划 BLD-20261220-001（版本 2.0.2）复核更新」改为 BLD-20261226-001（版本 2.0.3）；规则正文逐条对照现行流程文件，无过时项 |
| API-bin.md / API-bin_en.md（人工确认纳入核对范围） | 需要更新 | 文档收录的 `--help` 原文已过时：缺 `atb loop resume / mergeback / fulltest`、`atb deps list / debug / sync` 六条，仍列已下线的 `atb test …` 八条，`serve` 说明缺「本机只允许一个实例」。按当前 `atb --help` 原文（114 行）重建代码块；英文版与中文版代码块同为 help 原文（命令输出语言无关），只换英文标题行，两版命令数一致 |
| LICENSE | 无需处理 | 根目录仅一份无扩展名 `LICENSE`（`ls LICENSE*` 只一行），沿用原 MIT 许可与版权信息，未另生成、未改名 |

各语言翻译：以上文档的中英两版均已同步修改，未使用「文档与翻译」页签流程（翻译随本单直接完成）。

### 四、验证

- `npm run lint`：0 错误 0 警告（退出码 0），日志 `agent-team-board/runtime/dispatch/runs/run-20261226-1438/lint.log`。
- 关联用例：`node --test` 跑 test-cases.md 列出的两份护栏用例，外加读取真实根文档 / 变更记录 / 发布清单的既有用例（changelog-lang、changelog-md-render、release-plan-create、product-docs、root-doc-guard、api-docs、api-docs-bin-shell），共 53 例全部通过（35 + 18），日志同目录 `guard-tests.log`。写版本号后未发现按 2.0.2 冻结断言的既有用例。
- 未执行全量 `npm test`（按 v2 口径由合回与发布流程执行），未执行任何推送、npm 上传或发布动作。

### 五、需要主会话 / 人工知道的事项

1. **BUG-20261226-002 已合入但不在本版 94 项清单内**。它在版本计划 BLD-20261226-001 创建之后才合回 dev（代码已在 dev，会随 2.0.3 一起发布），但发布检查单与版本计划范围都没有它。是否把它纳入 2.0.3 由人工在看板决定，本单未替人做决定，CHANGELOG 的「69 项缺陷修复」也未计入它。
2. **BUG-20261226-003（已登记、待接受）与本单同类**：它指出发布检查类条目按无红灯口径分析时漏查受影响的既有用例。本单复核后未发现按 2.0.2 冻结的用例，但 test-cases.md 确实没有「受影响既有用例」的反查记录，与该 Bug 描述的现象一致。
3. 上报 summary 为 242 字，超过 200 字的约定上限，系统未拦截；原文见上方「总结」。

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-26T04:59:41.865Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261226-001 · c088f2d593f70db84f79ed7e8597807f0d0cf6a7 · `npm run lint` · 通过（退出码 0）

## 合回后复验

- 2026-12-26T05:08:20.003Z · /Users/adichou/Documents/src/agent-team-board · 1ad50d384192c049e5cb03374f67a9a1483a9e0b · `npm install` · 通过（退出码 0）

- 2026-12-26T05:08:46.340Z · /Users/adichou/Documents/src/agent-team-board · 1ad50d384192c049e5cb03374f67a9a1483a9e0b · `npm run lint` · 通过（退出码 0）

已合回，代码检视失败：复验期间 dev 已前进（本次选定 1ad50d384192c049e5cb03374f67a9a1483a9e0b，现为 cf0adf7d24513c1758639c7230971f44fba77065），本次结果作废，请重新选定版本后再复验

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261226-001/1798261181791-c6285817`。
