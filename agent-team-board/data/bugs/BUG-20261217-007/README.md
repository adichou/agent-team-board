# BUG-20261217-007 全量测试红灯：未声明 typescript 的项目的分析提示出现 TypeScript 字样

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-16T22:41:30.462Z

## 现象

问题现象：用例 SC-04「未声明typescript的项目维持现状不误标」失败，报错「未声明 typescript 项目的分析提示不应出现 TypeScript 字样」。也就是没有声明 TypeScript 技术栈的项目，AI 分析提示词里仍然出现了 TypeScript 相关内容。
复现步骤：在项目根执行 npm test，查看 help-no-item-ids-req-20261207-005.test.mjs 的失败输出。
预期行为：未声明 typescript 的项目，分析提示维持现状，不出现 TypeScript 字样。证据：agent-team-board/runtime/dispatch/fulltest-2026-12-16T20-13-03-977Z.log 与同目录 fulltest-2026-12-16T20-13-03-977Z-disposition.md

## 复现步骤

1.

## 期望行为
