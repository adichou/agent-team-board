# 设计 — BUG-20261221-001 清单对比的「复制分析提示词」漏掉手动补充归类的文件：提示词不带手动声明，与页签显示不一致

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261216-017（新增「复制分析提示词」按钮）

引入说明：该需求新增提示词生成函数时，调用分类函数只传了对比基准和比较对象，没有传手动补充声明；而页签数据的那次调用是带声明的。两处从此不一致。之后 BUG-20261218-021（已发布版本按发布锚点还原差异）重写这两处调用时原样保留了这个差别，没有引入也没有修复本问题。

## 根因分析

清单对比的文件分类规则是「手动补充优先，其后按技术栈默认规则」。同一个分类函数有两个调用方：

- 页签数据（`i_releaseDiffOfVersion`）：调用时带 `declares`（从 `runtime/builds/release-diff-declares.json` 读出的手动声明），所以手动归类的文件在页签上显示正常。
- 提示词生成（`i_releaseDiffPrompt`）：调用时不带 `declares`，手动归类不生效，这些文件按默认规则归不进任何一类，被当成「内部实现」排除。

登记时用本仓库实际数据核对：声明文件里有 22 条手动声明，全部对应本次有变更的路径，提示词里一个都没有；页签上 22 个都在。

## 修复思路

提示词生成那次调用补上手动声明，与页签数据同源：`i_releaseDiffPrompt` 里 `f_releaseDiff(...)` 的调用补上 `declares: f_readDeclares(dataDir)`，与 `i_releaseDiffOfVersion`、`i_releaseDiffPreviewDir` 两处同形。改动只有这一个参数，锚点解析、文案与清单排版都不动。

## 方案

**开源选型（REQ-20260909-015）**：本单为单参数修复，不引入任何依赖（无 licenses.md）。自研理由：修复点是项目自有函数的既有参数接线，不存在可用开源库。

**改动点**（scripts/lib/release-inspect.mjs，`i_releaseDiffPrompt` 内）：

- `const { groups } = f_releaseDiff(root, { mainRef: anchors.mainRef, devRef: anchors.devRef });`
  改为 `const { groups } = f_releaseDiff(root, { mainRef: anchors.mainRef, devRef: anchors.devRef, declares: f_readDeclares(dataDir) });`
- `f_readDeclares` 与 `f_releaseDiff` 已在同文件作用域内，无需新增导入；分类规则「手动补充优先、其后默认规则」由 `f_releaseDiff` 既有逻辑承担，不另写分类代码。

**调用链核对（步骤四）**：`f_releaseDiff` 共三处调用——`i_releaseDiffOfVersion`（带 declares，页签正常）、`i_releaseDiffPreviewDir`（带 declares，按目录预览正常）、`i_releaseDiffPrompt`（缺，即本 Bug）；无其他使用点，修一处即全。`i_releaseDiffPrompt` 的上游只有 POST /api/build/release-diff/prompt 一个路由，无其他入口。

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界

- **行为影响面**：只有「复制分析提示词」的清单内容会变（从漏掉手动归类变为包含）；页签、按目录批量添加、单文件差异都不经过这次调用，行为不变。没有手动声明的项目提示词逐字不变（`declares` 默认 `{}`）。
- **声明文件是项目级共享存储**（`runtime/builds/release-diff-declares.json`，跨版本沿用）：修复后各版本的提示词都会读到同一份声明。这与页签现行为一致，属预期；声明指向其他版本无变更的路径时按 EXPECT-04 不出现在清单。
- **已发布版本**：声明同样作用于发布锚点差异（同一 `f_releaseDiff` 调用），无单独分支。
- **未知事实**：无（根因与调用链已在本仓库实际数据与源码上核对；22 条手动声明实例见 README 问题现象）。

## 交接

- 关联用例命令：`node --test scripts/tests/ui/build/release-diff-prompt-declares-bug-20261221-001.test.mjs`（实现前 2 例红灯，均为缺失手动归类的有效断言红灯）。
- lint：`npx eslint scripts/tests/ui/build/release-diff-prompt-declares-bug-20261221-001.test.mjs`（当前 0 错误 0 警告）。
- 既有提示词用例（护栏，不随本单修改）：REQ-20261216-017 与 BUG-20261218-021 的用例文件见 test-cases.md 影响说明；实现后须继续全绿。
