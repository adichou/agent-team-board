# BUG-20261224-001 合回前验证把 ESLint 配置暂换成 dev 版，往 eslint.config 登记规则选项的条目必败而无法合回

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-23T16:30:36.521Z

## 问题现象

条目一旦改了 `eslint.config.mjs`，上报后自动合回必失败，报两类问题：`atb/no-unregistered-eslint-disable`「行内禁用未登记」（21 条 error）和 ESLint「未使用的禁用指令」（21 条 warning）。同一提交在条目工作区手工跑 `npm run lint` 全绿；重试合回两次，报错逐字一致。验证结束后系统把文件还原，所以人工复查时一切正常，只能反复收到合回失败。

出现条件与频率：确定性复现——凡改动集含 ESLint 配置文件，且源码或测试依赖该配置里新增内容（典型是往配置工厂登记清单，再在源码写已登记的行内豁免）的条目，自动合回 100% 失败；不碰 ESLint 配置的条目不受影响。受影响对象：这类条目的自动合回（同步 CLI 与看板异步两条路径）；后果是这类条目无法自动合回，而配置改动本身完全合规。首例：litenvi-node 仓 REQ-20261213-001（登记环境变量清单与 21 条行内豁免）。

根因（已实测复现，机制见 design.md）：合回前验证按 REQ-20261220-004 SPEC-06，用 `f_stageGuardConfigsForVerify` 把本单改动过的守卫配置临时换成 dev 版再跑 lint，`f_guardConfigPathOf` 把 ESLint 配置也列为守卫配置；dev 版配置没有本单的登记，所以 lint 必然报未登记。package.json 的同类问题已在 BUG-20261223-003 修复，ESLint 配置没有对应处理。

实测佐证（2026-12-24，litenvi-node 工作区 `284d5a4`，在仓库外的临时副本上做，不触碰停放现场）：用工作区自己的 `eslint.config.mjs` 跑 lint 退出码 0；只把 `eslint.config.mjs` 换成 dev 版（`5cde793`）后报 `42 problems (21 errors, 21 warnings)`，与该单 run-20261223-031 的合回失败记录逐字一致。

## 复现步骤

1. 准备环境与数据：在 dev 基线上认领一个需要往 ESLint 配置加登记的条目（参照 litenvi-node REQ-20261213-001：`eslint.config.mjs` 里给配置工厂传登记清单与行内豁免清单，源码对应位置写已登记的行内豁免注释），并在条目工作区手工确认 `npm run lint` 全绿。
2. 从实际入口执行操作：执行 `node scripts/atb.mjs report <条目ID> --framework node:test --summary "…" --by <owner>` 上报（批量路径为 run receipt 后 loop mergeback），系统触发自动合回，合回前验证把工作区 `eslint.config.mjs` 暂换成 dev 版后跑收口 lint。
3. 记录出现问题的位置及结果：合回前验证 lint 对每条行内豁免报「'atb/no-unregistered-env-values' 的行内禁用未登记：请在 createConfig({ eslintDisableEntries: [...] }) 中…」（`atb/no-unregistered-eslint-disable`）与「Unused eslint-disable directive」，lint 退出码非 0，合回失败挂起，条目停在开发中、dev 无新提交；重试合回报错逐字一致。此时在工作区手工再跑 `npm run lint` 却全绿——暂换已被 finally 还原。

## 预期行为

- **EXPECT-01 改 ESLint 配置的条目转人工确认，不自动合回**

  前置：条目改动集含任意层级的 ESLint 配置文件（`eslint.config.*` 或 `.eslintrc*`）。这一保护对未配置受保护路径清单的项目也生效。操作：report（或批量 receipt + loop mergeback）触发自动合回。预期：不自动合回，整体转人工确认差异，提示点名「改动触及 ESLint 配置，须人工确认」并列出配置文件与其余改动；确认与退回两条出口沿用 REQ-20261220-004（退回需填原因，确认记录进条目历史）。验收：同步 CLI 与看板异步两条路径都断言「未产生 dev 新提交 + 产生待确认记录 + 记录列出配置文件」。

- **EXPECT-02 人工确认后用工作区版配置验证并合回**

  前置：EXPECT-01 的条目，人工看过 `eslint.config.mjs` 差异后选择「确认合回」。预期：合回前验证期间 ESLint 配置保持工作区版（不暂换），lint 按工作区配置执行；本单场景（登记项 + 已登记的行内豁免）lint 通过，自动合回成功——dev 快进本单提交、条目置为已合入，dev 上的 `eslint.config.mjs` 为工作区版。验收：夹具断言验证时点 lint 读到的配置含本单登记项。验证失败时，看板显示真实失败原因并保留确认留痕及条目工作区，供核对后重试。

- **EXPECT-03 退回修改**

  前置：EXPECT-01 的待确认条目。操作：人工选择「退回修改」并填写原因。预期：条目回到开发中，工作区保留现场，可修改后重新上报；原因记进条目历史。空白原因时面板提示补填并维持待确认。确认或核验仍在运行时，复用已有互斥机制拦截退回。

- **EXPECT-04 package.json 口径不变**

  场景：条目同时改了 `package.json`（新增依赖）与 ESLint 配置，人工确认后合回。预期：`package.json` 仍按 BUG-20261223-003 合成暂换（dev 版整体 + 工作区依赖段，`scripts` 等字段按 dev 版），只有 ESLint 配置不再暂换。验收：lint 替身账本记录验证时点 `package.json` 的 `scripts` 等于 dev 版声明、依赖段等于工作区版。

- **EXPECT-05 边界：本单新增配置文件**

  场景：dev 上没有 ESLint 配置文件，本单新增。预期：同样转人工确认；确认后验证按工作区版（现状是验证期间把文件临时移走，等于按「没有配置」验证）。

### 人工确认规则

ESLint 配置不再暂换，改为每单人工确认：改 ESLint 配置的条目一律转人工确认差异，确认后合回前验证直接用工作区版配置。理由：改 `eslint.config.mjs` 就是改规则松紧，确实需要每单过目，由人看差异把关替代机器暂换。实现要点与边界见 design.md。


### 界面展示

沿用任务页「待人工确认」里的受保护改动详情。标题区显示条目与待确认状态，原因区明确提示「改动触及 ESLint 配置，须人工确认」。受保护文件表列出配置路径、变更类型及增删摘要，可逐项打开差异。普通文件在下方列出，同批一起处置。

人工展开差异后可确认合回，核验期间显示进度并锁定处置操作。成功后条目显示已合入。失败时显示核验原因，允许查看差异和重试。退回修改须填写原因并经二次确认，成功后提示工作区已保留。无待确认记录时显示空态。

[打开交互演示](./ui-demo.html)
