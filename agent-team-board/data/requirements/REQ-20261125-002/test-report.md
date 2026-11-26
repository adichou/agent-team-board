# 测试报告 — REQ-20261125-002 测试用例变更详情改进：用例明细与代码变更分框、差异按位置显示、用例外代码变更有提示，并补充用例看护

- 时间：2026-11-26T17:15:16.652Z
- 执行者：zcode-batch-135-1
- 测试框架：node:test+playwright
- 覆盖率：未统计（未测量则不报告覆盖率数值）

## 总结

检视弹层分框：用例明细与代码变更两区域，差异按文件位置成块显示（jsdiff structuredPatch，diff@9.0.0 BSD-3-Clause，配置弹层同排法），用例外代码变更有提示且复制带区域标题；旧报告回退原排法。lint 通过，本单 6 条与既有 8+27 条用例全绿，判定看护反向验证有效。

## 做了什么

- 后端 `scripts/lib/case-dev-changes.mjs`：行级差异改用 jsdiff（npm `diff` 9.0.0，BSD-3-Clause，见 licenses.md）的 `structuredPatch` 按文件内位置计算改动块，payload 新增 `hunks`（块起始行 + 行序，含上下文行）；`行 +N −M` 计数与截断护栏（2000 行，超限记省略数）沿用原口径。配置文件与测试文件共用同一算法。
- 前端 `scripts/web/app.js`：测试用例变更详情右栏分两框——「用例明细」只放用例状态标签行（新增/修改/删除/未改）与「用例外代码有变更」提示（用例未动时沿用完整提示原文）；「代码变更（相对 AI 开发开始）」只放按位置的逐行差异，旧行紧邻新行。配置变更弹层用同一种按位置排法。复制按界面顺序各带区域标题。旧报告（无 hunks 字段）回退原清单顺序显示，不报错。
- `scripts/web/i18n.js` 新词条两语言同步：用例明细 / 用例外代码有变更（静态），新增：◇ / 删除：◇ / 未改：◇（动态插值）；`scripts/web/style.css` 新增区域分框样式（复用既有 dv 行与色板）。

## 验证命令与结果

按 litenvi 策略只跑 lint 与本单关联用例（不含全量 npm test）：

| 命令 | 范围 | 结果 |
| ---- | ---- | ---- |
| `npm run lint` | 全仓 eslint（--max-warnings 0） | 退出码 0，通过 |
| `node --test scripts/tests/ui/requirements/test-change-details-req-20261125-002.test.mjs` | 本单 6 条（护栏 1 + SC-01~05） | 改前红灯 5 条（护栏已绿）；改后 6/6 通过 |
| `node --test scripts/tests/ui/requirements/test-changes-bug-20261124-001.test.mjs scripts/tests/ui/requirements/item-report.test.mjs` | 分析确认受影响的既有用例 | 8/8 通过 |
| `node --test scripts/tests/ui/requirements/req-detail-testcase.test.mjs scripts/tests/ui/requirements/requirements-detail.test.mjs` | 另触达检视报告生成/留痕的用例 | 27/27 通过 |

红灯证据（改前）：SC-01 缺「用例明细」具名区域；SC-02/SC-03 实际顺序为两条新行在前、两条旧行在后；SC-04 剪贴板缺区域标题与混合提示且差异未成对；SC-05 新增文件无独立代码变更区域。红灯期间护栏用例（用例外代码判定）保持通过，即分析确认的既有行为未被统计口径改动波及。

## 反向验证（判定看护有效性）

临时把 `f_caseChanges` 的 harness 判定改为恒 false（判定失效），重跑本单用例：

- 「用例外代码判定护栏保留文件归类和计数」变红；
- SC-01（用例明细提示）变红；SC-04（复制含提示）变红；
- SC-02/03/05 不涉提示，保持通过（它们看护按位置差异）。

随后恢复判定原实现，6/6 复绿（见上表）。证明这批用例真能在判定被改坏时变红。

## 未覆盖范围

英文文案切换、剪贴板权限拒绝、旧报告主动重新生成、标签颜色与主题手工检视未自动化（沿用分析阶段声明）；环境备注：工作区 `file:` 依赖符号链接指向仓库外层，已在 agent-team-board-worktrees/ 下补两个指向真实本机项目的符号链接（litenvi-node、atb-eslint-plugin），不涉及仓库内容。
