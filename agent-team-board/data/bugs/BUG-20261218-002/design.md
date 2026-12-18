# 设计 — BUG-20261218-002 stack-aware 守护用例 SC-04 恒红：世界夹具复制真实清单自带 typescript，未声明 typescript 前提失效 zcode-dev-d4

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261216-009（经 `atb list` 核验真实存在，状态 merged）

排查过程：REQ-20261216-008 建立的提示词守护用例，其夹具按「基础清单照抄本仓 package.json」装配模拟项目——当时这样做没有问题。随后 REQ-20261216-009 的提交 `b50c7b29c` 给本仓 package.json 加入了 typescript 依赖，夹具照抄真实清单，把「未声明 TypeScript」的模拟项目悄悄变成了「已声明」，SC-04 护栏用例的前提失效。在历史基线 `d4921f65c` 复跑可复现：SC-04 在领取提示的 `doesNotMatch(/TypeScript/)` 断言上红灯。产品行为本身没有错（按清单识别出 TypeScript 是预期），错在测试输入的装配方式。

## 根因分析

夹具把「本仓清单没有 typescript」当成可以长期依赖的前提，但本仓清单是会演变的：上游一旦声明 TypeScript，隐式继承就让「未声明」场景失真，护栏误报红灯。正确做法是夹具对每个场景显式声明输入——未声明场景要主动剥除清单里继承来的 typescript 声明，而不是默认真实清单恰好干净。

本单登记时，BUG-20261217-007 的修复提交 `6f90b4746` 已经落进分析基线：未声明场景在夹具里显式 `delete` 掉 dependencies 与 devDependencies 两处的 typescript 声明。因此本单无需再改代码，剩下的工作是核对现状满足预期行为、补全归因与验证记录。

## 方案

**开源选型（REQ-20260909-015）**：本单不引入任何开源库，也没有代码改动——问题与修复都发生在本仓测试夹具的输入装配上，属于一行级的夹具修正，无第三方库可替代（无合适库的原因）。

具体核对内容（均已在本工作区实跑验证）：

1. 夹具契约：`scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs` 的 `f_seedWorld` 在未声明场景显式移除 typescript 声明，生成的模拟清单 dependencies 与 devDependencies 均无 typescript。
2. 护栏口径：SC-04 验证分析领取提示与开发调度提示词都标注 Node.js、全文无 TypeScript 字样；SC-01 至 SC-03 验证真实声明 TypeScript 及与 Swift 并存的场景仍能识别。
3. 实跑结果：关联文件四条用例全部通过（4 通过 / 0 失败），`npm run lint` 通过，与 README 预期行为逐项对上。

## 风险与边界

夹具里的剥除逻辑只作用于模拟世界，不影响真实项目的技术栈识别。它的价值在于把「未声明」变成显式契约：今后本仓清单再怎么演变，未声明场景都不会被悄悄翻成「已声明」——这正是 SC-04 作为护栏要长期守护的口径。

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界
