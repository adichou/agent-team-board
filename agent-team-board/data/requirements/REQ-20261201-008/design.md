# 设计 — REQ-20261201-008 发布文档默认增加 GUIDE.md 教程（中英文），随文档与翻译编写审核

> 由 Agent 在 /dev 开发前补充，人可随时批注。本稿由第二轮分析（2026-12-01）按当前代码事实起草，开发可按实现细节修订，但不得违背 README 规格与 test-cases.md 既有断言。

## 背景

发布文档现在是四类标准文档（README / CHANGELOG / FEATURES / AGENTS）加一份不分语言的 LICENSE。四类写死在全局常量里（`scripts/lib/publish-flow.mjs` 的 `i_PUBLISH_DOC_KEYS`，当前值为 `['README', 'CHANGELOG', 'FEATURES', 'AGENTS']`），所有版本计划共用同一份清单。清单里没有教程，新用户看完 README 不知道第一步做什么。

本单要给**新建的**版本计划默认加一份教程 `GUIDE.md`（其余语言为 `GUIDE_<语言>.md`），并让它走和四类完全一样的总结、审核、翻译、校对、提交流程。关键约束是：**旧计划的清单和提示词必须逐字不变**（SPEC-05），所以不能把 GUIDE 直接塞进全局常量——那会让所有旧计划也冒出 GUIDE 行。正确做法是「按计划记录展开」：新建计划时在该计划的版本记录里存一个「包含教程」标记，清单按标记决定是否插入 GUIDE。

## 方案

**开源选型（REQ-20260909-015）**：本单不引入任何开源库，全部是产品内改动。自研理由：属产品内部功能行为（清单展开、提示词组装、校验文案），不存在可复用的外部库，未使用开源库故不创建 licenses.md。

具体改动按文件走，每处都能对应到 README 的规格编号：

1. **数据口径（SPEC-01）**：版本记录增加「包含教程」标记（字段名由开发定，如 `guide: true`），只在「＋ 新建版本」创建时写入；旧计划没有标记。GUIDE 不进 `customDocs` 清单——它不是自定义文档，不占 20 份上限，也没有「移除」按钮。
2. **清单展开（SPEC-01）**：带标记的计划，文档键序列在 README 后插入 GUIDE（`README → GUIDE → CHANGELOG → FEATURES → AGENTS`），再按语言集展开成文件名（默认语言无后缀，其余 `_<语言>`）。无标记计划保持四类不变。
3. **五步流程与门禁（SPEC-03-1）**：`scripts/web/build.js` 的文档行、审查页签、表头计数、翻译/提交按钮禁用逻辑都从同一份清单推导——清单带上 GUIDE 后这些位置自动多出 GUIDE，不需要为 GUIDE 单独写门禁分支。开发时逐项核对：GUIDE 行无「自定义」标签、无「移除」按钮；审查对话框 GUIDE 页签排在 README 之后。
4. **提示词（SPEC-02 / SPEC-03-2 / SPEC-04）**：`i_buildDocSummaryPrompt`（publish-flow.mjs）及翻译、校对提示词同源展开。带标记计划增加三样：GUIDE 清单行（`- GUIDE.md（中文 / GUIDE）`）、README 链接行补 GUIDE（`README.md → CHANGELOG.md / FEATURES.md / GUIDE.md`）、教程写法约束四句（SPEC-02 给出原文）。**无标记计划的提示词必须逐字不变**，护栏是既有绿灯用例 SC-BUILD-DOC-PROMPT-10。
5. **保留名校验（SPEC-06）**：两处同改——服务端 `scripts/lib/publish-flow.mjs` 自定义文档名归一（「与标准发布文档重名」错误，约 113 行）与页面 `scripts/web/actions/build.mjs` 客户端校验（约 2097 行）。保留名正则把 GUIDE 加进去（`README|CHANGELOG|FEATURES|AGENTS|GUIDE|LICENSE` 及 `_语言` 后缀，不区分大小写、可带可不带 `.md`）。对存量计划同样拒绝（人工第 1 轮选 B：GUIDE 对所有计划都是纯保留名，旧计划不能补教程）。
6. **守卫放行（SPEC-03-4）**：`scripts/state-guard.mjs` 的根第一层发布文档豁免名单 import 自同一个 `i_PUBLISH_DOC_KEYS`。守卫看不到计划上下文，GUIDE 按标准发布文档口径静态加入豁免——对**所有**项目生效（写根 `GUIDE.md` / `GUIDE_<lang>.md` 无锁放行）。这与「GUIDE 对所有计划都是保留名」是同一口径的两面：文档流程里旧计划不出 GUIDE 行，但 GUIDE 名字本身已是标准发布文档名。
7. **i18n（SPEC-07）**：`scripts/web/i18n.js` 两处词条更新并中英同步（静态精确 EN）：语言集应用 toast「文档清单 4 类 × N 语言 + LICENSE 单文件」如实反映教程；保留名提示括号列表把 GUIDE 算进去。改完跑 i18n 相关测试（BUG-20260912-001）。

**接口设计**：不新增 API。`POST /api/build/docs/custom`（`op=add`）的保留名校验从五个名字扩到六个，拒绝时返回 400、文案含「保留名」并点名 GUIDE（SPEC-06-3 服务端兜底）。

**影响面**：业务源码 5 个文件（publish-flow.mjs、web/build.js、web/actions/build.mjs、web/i18n.js、state-guard.mjs）；测试两个文件（scripts/tests/ui/build/build-guide-doc-req-20261201-008.test.mjs 6 例 + scripts/tests/bin/agent/hooks.test.mjs 新增 S5c）。关联条目 REQ-20261201-006 / 007 同改 `i_buildDocSummaryPrompt` 与「文档与翻译」步骤，见风险。

## 风险与边界

- **旧计划逐字不变是硬约束（SPEC-05）**：把 GUIDE 做成全局常量会同时打破清单、提示词、门禁三处护栏用例（SC-BUILD-DOC-01 / 02 / 11、SC-BUILD-DOC-PROMPT-10）。那些用例变红说明实现违背规格，应改实现，不是改用例。
- **三条同改提示词的需求（006 / 007 / 本单）**：三者都要求旧计划提示词逐字不变，各自只新增自己的段落，不碰对方内容；界面也不重叠（007 加检测区、006 加 API 检测清单、本单只在列表加一行）。建议同一人连续实现，每单完成后互相对一遍对方的断言。
- **GUIDE 状态流转复用既有状态机**（未总结 → 正在总结 → 已总结待审核 → 已审核；其余语言 未翻译 → 正在翻译 → 已翻译待审核 → 已审核），不为 GUIDE 新造状态。
- **语言集动态改**：带标记计划改语言集后 GUIDE 随语言集展开（SPEC-01 的 cn,en,ja 例子），走既有语言集应用路径，无需单独处理。
- `package.json` 的 `files` 白名单是否加 GUIDE 属发布动作，不在本单范围（README 待确认 4，发布时留意）。
