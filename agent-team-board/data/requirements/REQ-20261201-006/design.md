# 设计 — REQ-20261201-006 文档与翻译增加 API 文档检测：Node 项目自动生成 API-bin 与 API-export 初稿，AI 总结查漏补缺后随文档合并入库

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

「文档与翻译」这一步没有接口文档：用户装完包只能翻源码找用法。分析结论与规格见 README（SPEC-01 ~ SPEC-11），用例映射见 test-cases.md（10 个红灯用例，涉及 `atb apidocs` 命令、页面「API 接口文档」块、决断与定稿接口）。

## 方案

整体照 REQ-20261201-007（技能文档检测）的先例搭骨架，本单特有的两头是「系统生成初稿」和「定稿转发布文档」：

1. **账本与锁**：新增 `scripts/lib/api-docs-store.mjs`，独立锁 `apidocs.lock`（与 AI 总结 / 翻译 / 校对 / 技能核对 / 分析 / 开发互不占用）；run 记录保存在 `<dataDir>/runtime/api-docs/runs/<runId>/run.json`（runId 形如 `api-YYYYMMDD-HHMMSS-xxxx`），初稿写 `<dataDir>/runtime/builds/versions/<计划号>/api-docs/`。账本与初稿都在 runtime，不进 Git。
2. **初稿生成**：检测读项目根 `package.json` 与 `scripts/tests/{export,bin}` 目录存在性（轻，进页面装配）；生成初稿是重活（espree 解析 + 子进程跑 `--help`），只由 `atb apidocs start` 或页面按钮触发，不进页面渲染路径。JS 接口侧复用 `scripts/api-extract.mjs`（本单给它补 `@throws` 解析，让初稿有「报错说明」栏）；bin 侧新写 help 提取与结构化，单命令失败只标注不中断。
3. **CLI 与路由**：`atb apidocs start | issue | done | fail | show`（形态对齐 `atb skillscheck`，start 先确保初稿生成再返回提示词）；HTTP 路由 `POST /api/build/docs-api/decision`（决断）、`POST /api/build/docs-api/finalize`（定稿），GET `publish-plan` 装配 API 块视图（检测清单 + 最新 run 视图）。
4. **界面**：文档与翻译页新增 `section.bld-docs-api`（技能块下方），样式复用技能块同型组件；全部新增文案进 `scripts/web/i18n.js` 中英文同步。可交互演示见条目 ui-demo.html。
5. **定稿入库**：定稿把运行目录里改好的初稿写入项目根，并登记进版本计划的 customDocs 清单（复用 REQ-20260922-003 自定义文档机制）——语言变体展开、七态审核、随「文档合并」提交合入 main 全部走既有逻辑，不改合并代码。定稿要防重复：已在 customDocs 里时拒绝重复登记。
6. **开源选型（REQ-20260909-015）**：本单不新增运行时依赖（espree 已是现有依赖）；JSDoc 的 lint 检查用社区插件 `eslint-plugin-jsdoc`（BSD-3-Clause，白名单内），但那是 `atb-eslint-plugin` 仓库的工作，需在那边登记需求（README「前提工作」节）。无 licenses.md 要新建（没有本仓新增的第三方库）。

## 风险与边界

- **实施顺序（人工已确认）**：本单排最后；开始前要满足两个前提——`atb-eslint-plugin` 已引入 `eslint-plugin-jsdoc` 并对非测试代码报错、存量 JSDoc 已补齐（都还没有条目）。这两个前提不阻塞本单的检测 / 初稿 / 查漏补缺功能，只影响「缺参数说明」标注的长期收敛速度。
- **bin `--help` 执行**：在本仓与用户项目里都是执行项目自己声明的命令，属于读取接口说明的必要动作；测试在 litenvi 虚拟命令集下驱动，不触真实盘。
- **AI 改稿是外部行为**：看板只提供提示词与决断账本，不机械应用方案（方案形态是「补一段 / 删一节」这类文字改动，机械替换不可靠）；定稿取初稿当前内容，所以定稿前人工可预览确认 AI 是否改完。
- **测试基线**：test-cases.md 的 10 个红灯用例是验收基线，开发完成后同命令应全绿；既有护栏（技能块、文档列表、总结提示词契约、守卫）不得回退。

## 实施记录（2026-12-02 第 3 轮接续，batch-20261202-168）

**状态：开发接续进行、未上报；SC-API-07 / 09 / 10 三例已确认用例与规格 / 环境不一致，已 `return-analysis` 交回分析，条目 blocked 待分析裁决。**

本轮完成：① 解决 `scripts/atb.mjs` 合并 dev 的 import 冲突并完成合并提交；② `f_binHelp` 改按解释器异步启动（`spawn('node', ['-e', 源码, '--', '--help'])` 真实执行脚本取 help；不传 spawn `options.timeout`——虚拟世界的超时钟句柄会残留在当前虚拟 runtime 的 pending 里且内层退出（清理上下文已切换）时清不掉，外层 CLI 进程永不 idle）；③ server.mjs 补 `i_apiDocsView` import（「发布流程数据读取失败：i_apiDocsView is not defined」整页报错的根因）；④ 检测口径按 SPEC-01 原文改为只看目录存在（未配置入口 / bin 时由初稿正文标注，`f_renderExportDraft` / `f_renderBinDraft` 已有标注分支）；⑤ API 块全部中文文案接入 i18n.js 静态 + EN_DYNAMIC 词条（i18n-wiring 4 例绿）；⑥ style.css 补 API 块样式（照技能块同型）。

真实结果：命令行 SC-API-01 ~ 04 全绿；UI SC-API-05 / 06 / 08 绿；SC-API-07 / 09 / 10 红（用例问题，见 test-cases.md 第 3 轮记录）；护栏 57 例（skills-doc / docs / docs-prompt / hooks）全绿；本单全部业务与测试文件 eslint 0 错误 0 警告。

待分析裁决后接续：① SC-API-07 第二轮 start 与 SC-API-01 / SPEC-05-1 单例门禁的冲突（裁决后调实现或修订用例）；② SC-API-09 / 10 的 `agent.write` 需先 Read 再 Write（litenvi Write 契约与真实 AI 一致）；③ SC-API-03 播种函数建出 export 子目录与前置描述不符。

## 实施记录（2026-12-02 开发中途停工快照，供接续）

**状态：开发进行中、未上报。** 会话被用户中断时停在「前后端主链路已写完、lint 全过、用例尚未跑绿」的时点。工作区（独立工作树）保留全部未提交改动，下次认领复用；不要重新设计，按下表接着做。

### 已完成（lint 0 错误 0 警告）

| 文件 | 内容 |
| --- | --- |
| `scripts/lib/api-extract-core.mjs`（新增） | 导出面提取内核，从 `scripts/api-extract.mjs` 下沉；新增 `@throws` 解析与函数体 `throw` 字面量收集（报错说明栏）。下沉原因：lint 规则 `no-business-imports-in-lib` 禁止 lib 加载库外模块 |
| `scripts/api-extract.mjs` | 改为薄 CLI：目录扫描 + Markdown 渲染，调用内核；渲染补「报错说明」 |
| `scripts/lib/api-docs-store.mjs`（新增） | 检测（package.json + scripts/tests/{export,bin}）、初稿生成（JS 接口 / 命令行）、独立锁 `apidocs.lock`、run 账本、issue/done/fail、决断、视图、改稿提示词、定稿 |
| `scripts/lib/publish-flow.mjs` | `i_customDocsOf` 读取侧改为保留 KEY 原始大小写（定稿需精确文件名 `API-export.md` / `API-bin.md`）；保留名与展开重名校验仍按大写比，历史全大写 KEY 读取结果不变 |
| `scripts/atb.mjs` | 新增 `atb apidocs start / issue / done / fail / show / draft-prompt / finalize` 与用法说明 |
| `scripts/server.mjs` | publish-plan 响应新增 `apiDocs` 视图；新增路由 `POST /api/build/docs-api/{start,decision,draft-prompt,finalize}` |
| `scripts/web/actions/build.mjs` | `apiDocsControls` 控制模型 + 启动 / 决断 / 全部采纳 / 改稿提示词 / 定稿五个动作 |
| `scripts/web/build.js` | 文档页新增 `section.bld-docs-api` 块（技能块下方、提交门禁条上方）、动作转发包装、事件绑定 |

### 未完成（接续清单，按建议顺序）

1. **提示词漏「比对范围」标题**：`api-docs-store.mjs` 的 `f_buildPrompt` 已算出 `scope` 变量，但正文只输出了两行范围、没有「比对范围：」标题行，SC-API-01 断言 `提示词应含「比对范围」` 因此失败。在 `scope` 前补一行 `比对范围：` 即可。
2. **SC-API-03 / SC-API-04 仍红，原因未查**：SC-API-03 只测命令行初稿，怀疑 `f_binHelp` 直接 `spawnSync` 命令文件在 litenvi 虚拟命令集下没按 shebang 分派到虚拟 Node（见 `lite-cmd-node.mjs` 对 bin 链接的处理）；先跑 `--test-name-pattern="SC-API-03"` 看断言信息再定。SC-API-04 的世界四依赖正常 start，大概率同源。
3. **i18n 词条未加**：`scripts/web/i18n.js` 需补 API 块全部中文文案的英文对照（块标题、状态、按钮、空态与中断提示），并跑 `scripts/tests/ui/i18n/i18n-wiring.test.mjs`。
4. **CSS 未加**：`scripts/web/style.css` 需为 `.bld-docs-api / .bld-api-row / .bld-api-issue / .bld-api-type / .bld-docs-api-count` 等补样式，照 `.bld-docs-skills` 同型复用。
5. **「预览初稿」折叠未做**：SPEC-04 要求行内可展开预览初稿，`apiDocsView` 尚未带初稿正文；需在 publish-plan 装配里读运行目录初稿（或在视图里按需加载）。
6. **UI 用例 6 例（SC-API-05 ~ 10）一次都没跑过**，预期当前为红；完成 3、4、5 后再跑并逐条核对。
7. 用例文档「用例统计」需补记开发阶段的真实执行结果。

### 本快照时点的真实结果

- `npx eslint`（上述 8 个业务文件）→ 0 错误 0 警告。
- `node --test scripts/tests/bin/tasks/api-docs-req-20261201-006.test.mjs` → 4 例：**1 绿**（SC-API-02 export 初稿收录范围与 JSDoc 标注——JS 接口提取链路已通）**3 红**（SC-API-01 提示词缺「比对范围」、SC-API-03、SC-API-04）。
- UI 用例未执行，不宣称结果。

### 收尾备注

开发中途有一次误写：一条插入脚本用了相对路径而命令未进入工作区，把 75 行 API 块写进了**主仓** `scripts/web/build.js`；已用 `git checkout -- scripts/web/build.js` 恢复，并把同样的内容用编辑工具正确写入工作区（主仓该文件已核对无差异）。

## 实施记录（2026-12-03 第 4 轮接续，手工 /dev 认领 zcode-exec-1203）

接续分析裁决轮给出的实现缺口清单，完成定稿闭环收尾。本轮三处业务改动：

1. **定稿持久化（根因修复）**：`server.mjs` 的 `POST /api/build/docs-api/finalize` 原先只在内存里改 `v.customDocs`，不写盘——响应正确但刷新后 `finalizedFiles` 丢失，行状态回退「已确认 n 处」、审核页签消失。改经既有 `i_mutateVersion(board, body.id, fn)` 读改写整份 version.json（server.mjs import 补 `i_mutateVersion`），与自定义文档增删同一落盘口径。
2. **定稿后按钮消失（SC-API-09 缺口）**：`scripts/web/build.js` 的 `apiStatusHtml` 补「已全部定稿」分支——`api.files` 全部命中 `apiRun.finalizedFiles` 时不再渲染决断 / 改稿 / 定稿按钮，只展示状态行「接口文档已加入发布文档：随发布文档流程参与 AI 总结、AI 翻译与人工审核」。
3. **审核页签与语言变体精确大小写（SC-API-10 缺口）**：`scripts/web/actions/build.mjs` 的 `reviewModel` 页签键与 `docFilesOf` 客户端清单原先把 customDocs 一律 `toUpperCase()`，接口文档页签变成 `API-EXPORT`、变体名变 `API-EXPORT_en.md`。改为保留清单键原始大小写（服务端 `i_customDocsOf` 读取侧已保留），去重与保留名校验仍按大写比——表单添加的自定义文档存储即全大写，行为不变。

用例侧按分析裁决轮的修订带入（前轮已改，本轮仅随工作区合入）：SC-API-07 补首轮收尾、SC-API-09 / 10 补 Agent 先读后写、`existsSync` 改夹具 `exists`。

### 本轮真实结果

- `node --test scripts/tests/ui/build/build-api-docs-req-20261201-006.test.mjs` → 6 例全绿（SC-API-05 ~ 10）。
- `npm test`（全量，含 lint）→ 结果见 test-cases.md 第 4 轮记录。
