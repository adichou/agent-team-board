# BUG-20261218-002 stack-aware 守护用例 SC-04 恒红：世界夹具复制真实清单自带 typescript，未声明 typescript 前提失效 zcode-dev-d4

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-17T23:02:10.585Z

## 现象

## 问题现象

scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs 的 SC-04（未声明 typescript 的项目维持现状不误标）恒红：断言「分析提示全文无 TypeScript 字样」（doesNotMatch(/TypeScript/)）失败，其余 3 例通过。

## 复现步骤

node --test scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs → 3 过 1 挂。基线提交 d4921f65c（REQ-20261218-002 开工前）同样 3 过 1 挂——与本单改动无关，系 REQ-20261218-002 开发阶段复核回归时发现。

## 原因

夹具 f_seedWorld 复制真实仓库 package.json 当作项目清单；REQ-20261216-009 起 dependencies 声明了 typescript 5.9.3，夹具的 typescript:false 只是不往 devDependencies 追加，复制来的 dependencies 已自带 typescript——夹具项目实际「声明了 typescript」，识别命中 ts，提示词按约写明 TypeScript 生成约定，doesNotMatch(/TypeScript/) 恒不满足。

## 预期行为

夹具应真实表示「未声明 typescript」的项目（复制清单后删去 dependencies / devDependencies 里的 typescript 再写入），断言意图（未声明项目不误标、全文无 TypeScript 字样）不变；修好后 4 例全绿。

## 复现步骤

1.

## 期望行为
