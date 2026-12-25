# 设计 — REQ-20261225-004 设置「项目目录」分区去掉「所有代码」配置项

> 由 Agent 在分析轮补充（2026-12-25），人可随时批注。

## 背景

「项目目录」分区的分类表（REQ-20261221-004 引入）有八行，其中第一行「所有代码」两头落空：没有默认规则所以永远为空，清单对比和代码检视也不读它。本单把这一行去掉，分类表收敛为七行。需求与验收见 README。

## 方案

**开源选型（REQ-20260909-015）**：本单是纯减法的界面与数据收敛，不引入任何新依赖，无 licenses.md。

改动共四处（都在既有文件内删减，不新增文件）：

1. **服务端分类键表（唯一事实源）** `scripts/lib/project-dirs-store.mjs`：`f_PROJECT_DIR_CATEGORIES` 去掉 `['allCode', '所有代码']`。这一个数组同时驱动：
   - 读取归一 `f_normalizeManual`：未知分类键（含旧数据里的 allCode 条目）静默丢弃——SPEC-03 的「读取丢弃、不报错」由既有归一口径自动获得，无需另写迁移；
   - 保存校验 `i_saveProjectDirs`：未知分类键按「未知分类」拒绝（页面构造不出该草稿，仅 API 直调可见，UC-02 说明）；
   - 面板读取 `i_projectDirsView` 与匹配 `i_projectDirsCatalog` / `i_matchProjectDir`：返回的分类行与遍历键不再含 allCode。
2. **前端分类表** `scripts/web/app.js`：`PD_CATEGORIES` 与 `PD_DIR_CATEGORIES` 去掉 allCode（行序、只读集合 `PD_ESLINT_READONLY` 本就不含 allCode，不动）；未检测到 `eslint.config.mjs` 的提示句「八行都可以在下面修改或补充」改「七行」；相邻注释同步。
3. **中英文同步** `scripts/web/i18n.js`（AGENTS.md 中英文同步铁律）：把「未检测到 eslint.config.mjs：八行都可以在下面修改或补充。」词条改写为七行原文，英文译文含 all seven rows；删除不再被引用的「所有代码」词条（原译 All code，仅服务于被移除的行）。
4. **注释** `scripts/web/style.css`：「八行分类表」注释改「七行分类表」（纯注释，无样式变化）。

测试与条目文档（已就位）：新增用例 `scripts/tests/ui/setting/project-dirs-panel-req-20261225-004.test.mjs`（3 例，登记红灯用例；上轮分析实测红灯，实现完成后转绿）；修订既有面板用例 `scripts/tests/ui/setting/project-dirs-panel-req-20261221-004.test.mjs` 至七行口径。2026-12-25 开发实测发现 SC-02 词典断言访问路径写错（`i_pageI18n()` 返回的 ATBI18N 只挂 `_dict`，正确口径是 `._dict.EN`，同 `i18n-toast.test.mjs`）并交回分析，修订后两份文件实测全绿、lint 0 错 0 警。开发只需跑 `npm run lint` 与上述两份文件（v2 口径，不跑全量）。

公共接口（`arch/stack-public-api.json`）：无变更——本单只动 `scripts/lib` 内部（i_/f_ 级）与页面渲染，不改技术栈栈目录契约方法与 `lang-router.mjs` 门面导出。

## 影响通道盘点（分析四道检查·步骤一）

「所有代码」配置项经过的通道与去处：

- 设置面板直接入口（增删、提示、保存）→ SPEC-01 / SPEC-02；
- 共享存储 `runtime/project-dirs/catalog.json`（读归一、写校验、GET /api/project-dirs）→ SPEC-03；
- 下游读取：清单对比（release-inspect）、代码检视（case-dev-changes）、测试目录解析（commit-store）——三者按 `i_matchProjectDir` 与手动条目归类，allCode 自登记起无默认规则、无条目、无匹配语义 → 无行为变化，回归由既有用例护栏承接（用例文档 UC-01）。

## 风险与边界

- **旧草稿与旧数据**：已保存 catalog 里的 allCode 条目读取即丢弃（SC-03 锁定）；若有外部调用方直调保存 API 提交 allCode 键会被拒为「未知分类」——本仓库内没有这样的调用方（面板草稿按分类表生成），UC-02 已记录。
- **历史条目文档不改写**：REQ-20261221-004 的 README / 用例文档保持原样（README「不在本次范围」），其测试文件按现行行为修订。
- **「构建代码」「界面代码」两行**：同样暂无读取方，但读 `eslint.config.mjs`、能显示真实值，本单不动（README「不在本次范围」）。
