# BUG-20261224-001 合回前验证把 ESLint 配置暂换成 dev 版，往 eslint.config 登记规则选项的条目必败而无法合回

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-23T16:30:36.521Z

## 现象

条目只要改了 eslint.config.mjs（例如登记环境变量清单 envEntries 与行内豁免 eslintDisableEntries），上报后合回前验证就把该文件临时换成 dev 版再跑 lint。dev 版没有这些登记，源码里的行内豁免注释全部报「未登记」，合回必然失败；重试结果逐字一致，而同一提交在工作区手工跑 lint 全绿。

实测来源（2026-12-24，litenvi-node 仓 REQ-20261213-001，工作区 284d5a4）：用工作区自己的 eslint.config.mjs 跑 lint 退出码 0；换成 dev 版后报 42 problems（21 errors + 21 warnings），与合回失败记录逐字一致。

成因是 REQ-20261220-004 SPEC-06 的守卫：改动集里有守卫配置文件时，验证期间以 dev 版为准。package.json 已在 BUG-20261223-003 修过（依赖段按工作区合成），ESLint 配置没有对应处理。

修法已由人工定案：ESLint 配置不暂换，改为每单人工确认。改 ESLint 配置的条目一律转人工确认差异，确认后合回前验证直接用工作区版配置。理由是改 eslint.config.mjs 就是改规则松紧，本来就该每单过目，由人把关替代机器暂换。

## 复现步骤

1.

## 期望行为
