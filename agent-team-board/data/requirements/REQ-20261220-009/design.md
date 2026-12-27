# 设计 — REQ-20261220-009 清单对比的添加文件功能移到设置模块，并作为代码检视中相关检查项的源设置

> 2026-12-21 定稿：规格已按人工对 Q1～Q4 的作答确认（Q1 全撤添加入口、Q2 仅配置类接入、Q3 并入统计与明细、Q4 任务流程面板新分区），本文件是实现方案与风险边界。

## 方案

- **设置分区（SPEC-01）**：`scripts/web/app.js` 在 `f_testRunnerSettingsHtml()` 之后新增「清单对比补充文件」分区（`f_declareSettingsHtml()`），挂进 `#settings-flow`；交互状态与动作放 `scripts/web/actions/`（设置侧动作沿用现有 actions 组织）。候选与历史清单随面板异步加载；候选取项目级 main..dev 未归类数据。
- **候选与目录预览接线**：`POST /api/build/release-diff/preview-dir` 与候选读取目前依赖版本计划编号（`i_releaseDiffPreviewDir(dataDir, root, id, dir)`）。设置面板无版本上下文，需项目级口径：候选可新增项目级读取接口或扩展现有响应，目录预览可给 `i_releaseDiffPreviewDir` 增加项目级入口（id 缺省时按 live 口径 main..dev）。实现形态由开发定，两条硬约束：①与清单对比同源（同一 `f_releaseDiff`、同一排除规则，看板数据目录与密钥路径不出现）；②既有版本计划口径行为不变（`i_releaseDiffPreviewDir` 带 id 的调用照旧）。
- **数据层复用（SPEC-01 / SPEC-04）**：添加 / 改分类 / 移出直接走既有 `i_declareFiles` / `i_undeclareFiles` 与 `/api/build/release-diff/declare`、`/undeclare`，不改存储格式（`runtime/builds/release-diff-declares.json` 的 `{ updatedAt, files }`）；校验规则（相对路径、拒看板目录）不变。
- **页签撤除（SPEC-02）**：`scripts/web/build.js` 移除页签头部「添加文件」按钮（`data-diff-addopen`）、分组旁「＋」（`data-diff-addgroup`）与添加面板渲染分支及 `scripts/web/actions/build.mjs` 里的面板状态与动作（`declare` 面板动作迁设置侧）；保留 `.bld-diff-manual` 标记与 `[data-diff-remove]` 移出接线（走同一 undeclare 接口）。说明文字改指向设置分区。
- **检视接线（SPEC-03）**：`scripts/lib/case-dev-changes.mjs` 的 `i_runDevChanges` 在归档变更文件时读声明存储（复用 `release-inspect.mjs` 的声明读取——需把 `f_readDeclares` 提升为可复用的内部导出，或在 `release-inspect.mjs` 新增项目级声明读取内部接口），规则：文件命中声明且 category === 'config' 时归入配置归档分支（排在既有配置扩展名判定之前或之后均可，结果一致即可，净状态与行级差异沿用配置口径、不计变更行数）；category 为 api / docs 时忽略声明走既有规则。检视全程只读声明，不回写。
- **口径独立性（SPEC-04）**：清单对比与检视只是同一存储的两个读方；改分类 / 移出即整文件覆盖写（`f_writeDeclares` 原子写），两个读方下次读取自然一致，无需同步逻辑。
- **文案**：新增分区与页签说明改动须同步 `scripts/web/i18n.js` 中英文（BUG-20260912-001）。

**开源选型（REQ-20260909-015）**：本单为既有功能的位置移动与数据接线，不引入新依赖，不创建 licenses.md。

## 受影响的既有用例与承接

- `scripts/tests/ui/build/release-diff-add-files-req-20261216-018.test.mjs`：SC-14 / SC-15 / SC-18（面板添加、分组「＋」预选、空态与未入库标注）随入口撤除迁到设置分区，用例删除、能力由本单 SC-01～SC-03 / SC-08 接替；SC-16（补充标记与行上移出）、SC-17（未识别技术栈提示）行为不变、保留。
- `scripts/tests/ui/build/release-diff-directory-req-20261218-017.test.mjs`：三个用例全部驱动页签面板，随入口撤除整文件删除；看板候选过滤、目录预览批量添加与非法目录反馈迁到设置分区，由本单 SC-03 / SC-04 接替。
- `scripts/tests/ui/build/release-diff-prompt-ui-req-20261216-017.test.mjs`：`[data-diff-addopen]` 只作对比数据就绪锚点，换 `.bld-diff-grp`（分组容器，随就绪态渲染）。
- 检视分类既有用例（`ui/requirements/config-classify-req-20261213-005` 等）不种子声明，走既有自动规则，不受影响；本单新增声明接入用例单独成文件。

## 风险与边界

- **共享存储多读方**：声明文件同时被设置、页签与检视读取；改分类 / 移出后两边的一致性由本单 SC-02 / SC-07 直接断言，防一边更新另一边残留旧分类。
- **口径差异**：清单对比是 main..dev 文件对比、检视是条目关联提交逐笔统计；声明文件不在条目提交里时不得进检视报告（SC-06 之外的边界，用例文档里记为豁免核验）。
- **既有决定反转**：REQ-20261216-018 SPEC-05「只在清单对比页面提供」由本单 SPEC-02 反转，018 的面板用例按承接关系修订，避免两单文档口径打架。
- **优先级**：检视归档分支多、边界注释密（配置扩展名、依赖特殊项、公开接口、文档路径），声明分支的插入位置不得改变未声明文件的既有归类（受影响面在开发收口时跑 `ui/requirements/` 检视分类相关用例复核）。
