# 设计 — BUG-20261206-003 AI 测试分区点「复制调度提示词」后剪贴板里是文字 undefined，却提示已复制

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：REQ-20260908-024（AI 测试 loop）。分析阶段经 `git log -S copyTestPrompt` 定位：按钮与取数写法随该需求的实现提交 f9ac1f56（feat: 支持AI 测试 loop流程）一次性引入；`fetchTestPrompt` 用原始响应薄壳、消费方却按拆包后的载荷取 `res.prompt`，从一开始就取不到值。

## 根因分析

`copyTestPrompt`（scripts/web/actions/tasks.mjs）取提示词用的是 `fetchTestPrompt`，它走 `i_fetchApiResponse`——返回**原始响应信封** `{ status, statusText, ok, body, text, headers }`、不抛错。代码按「已拆包」写法取 `res.prompt`，得到 `undefined`；`copyDispatchText(undefined)` 调浏览器 `navigator.clipboard.writeText(undefined)`，参数被转成字符串 `"undefined"` 写入剪贴板，写入成功返回 `true`，于是弹出「已复制」成功提示。失败被成功提示掩盖。

对照组：AI 开发分区的 `copyBatchPrompt` 用 `fetchDevelopPrompt` 走 `i_fetchApi`（非 2xx 抛错、直接返回载荷），`res.prompt` 是真值，所以行为正确。同文件里 BUG-20261206-002 已为「启动被拒后拷贝」加了正确通道的 `f_rejectedTestPrompt = () => i_fetchApi('/api/test/prompt', …)`，可作为修复参照。

同根因的关联点：`copyPromptAndOpenSession` 的 AI 测试分支同样消费 `fetchTestPrompt` 原始信封（`res?.prompt || null` 恒空），导致 AI 测试模式下「去新建会话」入口永远提示「当前面板暂无任务提示词」。是否随本单一并修复待人工确认。

## 方案

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

本单不引入任何开源库（理由：修复只是把复制路径的取数从「原始响应薄壳」换成仓库里已有的
「会抛错、直接返回载荷」通道，无新能力需求，引入外部库的成本远高于复用既有代码），不创建 licenses.md。

具体改动（scripts/web/actions/tasks.mjs，业务改动只有一处）：

- `copyTestPrompt`（「复制调度提示词 / 重新复制」按钮的共用实现）取提示词由 `fetchTestPrompt`（返回
  `{ status, body, … }` 原始响应信封、不抛错，按拆包写法取 `res.prompt` 恒为 undefined）改为
  `f_rejectedTestPrompt()`——BUG-20261206-002 已有的 `i_fetchApi('/api/test/prompt', …)` 封装，
  同一接口、非 2xx 抛服务端 error 文案、直接返回载荷；与 AI 开发分区 `copyBatchPrompt` 的通道对齐。
- 成功路径行为不变：写剪贴板、提示「✓ 已复制…」原文案；接口失败由既有 `catch (e) { toast(e.message, true) }`
  承接——如实展示服务端错误原因、不写剪贴板、不说「已复制」。
- 「去新建会话」入口的 AI 测试分支（`copyPromptAndOpenSession`，同根因的关联发现）**本单不改**：
  README 注明是否一并修复待人工确认；`fetchTestPrompt` 薄壳本身保留（该入口仍在用），不删不改。

## 风险与边界

- 改动只影响 AI 测试分区两个复制按钮的取数通道；按钮位置、成功 / 复制失败文案、「只复制不开轮」
  语义全部保留，无布局与文案改动（无 i18n 词条变化）。
- 与「开始」被拒后的拷贝（BUG-20261206-002）共用 `f_rejectedTestPrompt`，该路径行为不变；
  其回归用例（busy-round-copy-prompt-bug-20261206-002，8 条）与本单用例同批实跑通过。
- 剪贴板权限被拒的「复制失败：请手动选中提示词文本复制」分支保留（沿 `copyDispatchText` 既有
  catch），按分析口径属护栏范围，不另登记用例。
