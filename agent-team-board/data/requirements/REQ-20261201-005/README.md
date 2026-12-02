# REQ-20261201-005 删除已隐藏的讨论（含条目讨论纪要）、文件、营销、发布、增长数据各模块的代码、文档和测试用例

- 状态：submitted（待人工接受）
- 创建：2026-12-01T01:12:42.443Z

## 背景

看板顶栏的模块列表里，「讨论」「文件」「营销」「发布」四个早已隐藏：`scripts/web/app.js` 的 `HIDDEN_VIEWS` 把它们从导航里去掉了，相关页面代码不渲染，详情抽屉里跳转到「讨论」的页签和「文件」的入口也一并收起。

隐藏只是不显示。四个模块的前端脚本、服务端接口、数据读写逻辑、命令行子命令、使用文档和测试用例都还在仓库里。

## 痛点

- **维护负担**：改公共代码时仍要顾及相关用例，相关用例共 10 多个测试文件；这次定时测试暴露的红灯里也有它们的影子。
- **留着不必要的接口**：界面点不到的接口仍然可以请求，比如 `/api/release/run/start` 和 `/api/product-release/run/:id/start`，会真的执行 `git push`。
- **文档和实现不一致**：技能文档、README 里还写着这些模块的用法，照着做会发现界面上没有。
- **分发体积**：`npm pack` 的 `files` 白名单收了 `scripts/lib` 和 `scripts/web` 整个目录，这些隐藏模块的代码会进发布包。

## 规格

**行为规格（带编号，与 test-cases.md 逐项映射）**

- SPEC-01 四个隐藏模块的服务端接口全部删除，请求按未知接口返回 404：`/api/release/*`、`/api/product-release/*`、`/api/oncall/*`、`/api/discussion/*`、`/api/marketing/*`（含增长数据接口）。会推送远端的接口（`/api/release/run/start`、`/api/product-release/run/:id/start`）一并删除，不再有触达远端的入口。
- SPEC-02 只为这四个模块服务的命令行子命令删除：`atb oncall`（工单）与 `atb disc`（讨论）按未知命令报错；命令目录不再需要为隐藏工作流保留排除条目。
- SPEC-03 发布包白名单目录内不再有只为这四个模块服务的文件：前端脚本（`scripts/web/` 的 oncall.js、marketing.js、release.js、req-disc.js、wunderbaum 库）、前端动作（`scripts/web/actions/` 的 files.mjs、marketing.mjs、release.mjs、discussion.mjs、reqDiscussion.mjs）、数据与发布模块（`scripts/lib/` 的 oncall-store.mjs、marketing-store.mjs、release-store.mjs、release-git.mjs、product-release-git.mjs、product-release-pipeline.mjs、product-release-store.mjs、growth-store.mjs）。
- SPEC-04 现行使用文档不再描述这四个模块的用法与布局：`skills/agent-team-board/SKILL.md` 的数据布局树不再列 `discussions/ oncall/` 运行时目录。

**界面与入口（无新增可见行为，护栏用例已覆盖）**

`app.js` 的 `HIDDEN_VIEWS`、`VIEWS` 中的四个旧视图项、详情抽屉「讨论纪要」页签与来源讨论归属行、搜索反馈里「在文件查看」跳转、文件视图渲染代码全部删除。删除后可见界面与交互保持现状：`?view=oncall|files|marketing|release` 旧深链回落需求看板（护栏 SC-PROJECT-05、site-layout 顶栏五页签守护继续有效），抽屉不再出现 disc 页签（护栏 requirements-tab-restore 继续有效）。

**不能跟着删的部分（被别处复用，先理清再动）**

| 被谁用 | 用了隐藏模块的什么 | 处理方向 |
| --- | --- | --- |
| 内测流程 `scripts/lib/beta-flow.mjs` | `release-store.mjs` 的凭据脱敏函数、`release-apple.mjs` 的 App Store Connect 请求与工程查找工具 | 这些函数留在内测流程能用的位置（迁到独立模块或并入内测），发布模块其余部分删除 |
| ~~增长数据 `scripts/lib/growth-store.mjs`~~ | ~~从 `oncall-store.mjs` 导入渠道、活动、实验相关函数~~ | 已确认随本单一并删除，不迁移函数；分析阶段核对它的接口、界面和用例 |
| ~~条目详情「讨论纪要」~~ | ~~`scripts/web/req-disc.js`、`actions/reqDiscussion.mjs`、`actions/discussion.mjs`~~ | 已确认随讨论模块删除 |
| 待人工确认（`hold`） | `hold-store.mjs` 独立，但相关用例里有讨论模块的准备数据 | 保留待人工确认，只改用例的准备数据 |
| 附件读取 `/api/fs/raw`、文件高亮库 | 条目附件读取和「文件」模块共用同一套读文件的代码 | 保留附件读取所需部分 |

分析阶段核对结论（补充上表）：

- `/api/fs`、`/api/fs/file` 是共享只读接口：项目管理目录浏览（actions/project.mjs）、文档页签源码展示、代码检视「未覆盖源码查看」都在用，**保留**；只删文件视图前端（actions/files.mjs 与 app.js 文件视图渲染）。`wunderbaum.*` 已无任何引用（隐藏时页面代码已摘除），属遗留死文件，随本单删除。
- 搜索接口 `/api/search` 的文件桶按 REQ-20261031-004 已确认范围保留（页面展示未接线，后端行为有既有用例守护）。
- `highlight.min.js`、`marked.min.js`、`mermaid.min.js`、`diff-view.js`、`gitgraph.umd.min.js` 被文档页签、构建模块、任务面板、命令引用高亮等保留功能共用，**保留**。
- 设置页「官网仓库」分区（`actions/homepageRepo.mjs`）由独立需求 REQ-20261020-001 引入、由 `actions/settings.mjs` 持有，**保留**；只有发布模块对同一配置的消费随模块删除。
- `requirements-document-rules.test.mjs` 里演示链接与截图灯箱两个用例（REQ-20261031-004）是被保留功能，保留用例、只删讨论引用相关用例。

**边界（不在本单范围，保持不变）**

- 构建模块的五步发布流程（版本计划、挑选合并、文档编写、合并入 main、正式发布），以及 REQ-20261127-003 正在做的「发布到 npm」。它们在 `build-publish` 一侧，不属于「发布」模块。
- 内测流程（App Store Connect 内测推送）、待人工确认（`hold`）机制、条目附件读取、各项目 `agent-team-board/runtime/` 下这四个模块遗留的本地数据（营销资料、工单、讨论、发布运行记录等）——不读、不删，原地保留。
- 历史发布记录与旧条目 README 中的来源讨论记录：按 2026-12-02 人工作答保留，不清理（见「已确认」）。
- 根 README、FEATURES 等根第一层发布文档的对应描述改写随发布文档流程处理（REQ-20260923-002 口径，不随本单收口提交）。
- 前置条目：REQ-20261127-003（构建模块「正式发布」步发布到 npm）先于本单完成；本单开始时以它完成后的代码为基准。

### 界面展示

本次只做删除，**不涉及界面改动**：四个模块的入口早已隐藏，删除后用户可见的界面与交互保持现状。ASCII 对照只说明代码侧形态，不新增控件、交互和提示。

```text
改动前（代码里）                              改动后
顶栏模块：需求 发布 任务 命令 设置            不变
HIDDEN_VIEWS = 讨论、文件、营销、发布          删除
?view=release → 渲染隐藏的发布页              回落到需求看板（现状不变）
/api/release/run/start → 执行 git push        404
```

### 已确认

- 2026-12-01 需求提出人要求把讨论、文件、营销、发布四个模块的代码、文档和测试用例全部删掉。
- 2026-12-01 需求提出人对登记时列的四个待确认项逐条答复：
  1. **条目详情的「讨论纪要」：删。** 随讨论模块一起删除，详情抽屉不再有「讨论纪要」页签。
  2. **增长数据：删。** `growth-store.mjs` 及其接口、界面代码、文案、文档和测试一并删除，不迁移函数。
  3. **存量数据：不动。** 各项目 `runtime/` 下这些模块的本地数据原地保留。
  4. **先后：先做 REQ-20261127-003，再做本单。**
- 2026-12-02 分析续跑作答（第 1 轮挂起问题 q1「删除说明是否只覆盖当前使用指南和现行功能说明，保留历史发布记录和旧条目 README 中的来源讨论记录」）：**「是。」**——删除说明只覆盖现行使用文档与现行功能说明（skills/agent-team-board/ 下各文档）；历史发布记录与旧条目 README 中的来源讨论记录保留，不清理。

## 验收

- 全局搜索不再有四个模块的实现代码、接口路由和文案（中英文同步删除）；`HIDDEN_VIEWS` 删除。
- 用 `?view=release` 等四个参数打开看板，回落到需求看板，页面无报错。
- `/api/release/*`、`/api/product-release/*`、`/api/oncall/*` 及营销、文件浏览接口返回 404。
- 条目详情抽屉不再有「讨论纪要」页签，跳转代码删除，页面无报错。
- 增长数据的接口、界面代码、文案、文档和测试已删除。
- 内测流程、待人工确认、条目附件读取、构建模块挑选合并照常工作。
- `npm pack` 的产物里不含四个模块的文件。
- 使用文档已删除四个模块的说明；发布文档按实际状态改写。
- `test-cases.md` 已列明被删和被改写的用例及依据；lint 通过，本单涉及的测试通过。
