# 开源依赖记录 — REQ-20261125-002

本条目开发引入以下开源库（依据 REQ-20260909-015 登记入库信息）：

| 库名 | 版本 | 引入方式 | License | 仓库地址 |
| ---- | ---- | -------- | ------- | -------- |
| jsdiff（npm 包名 `diff`） | 9.0.0（精确锁定） | npm dependencies（`npm install diff@9.0.0 --save-exact`，生产依赖） | BSD-3-Clause | https://github.com/kpdecker/jsdiff |

用途：代码检视报告的行级差异改为按文件内位置成块显示（`structuredPatch` 计算带起始行与上下文的改动块，旧行紧邻新行）。只参与从两份文本计算差异；用例统计与「用例外代码」判定仍用原有逻辑。License 在白名单（BSD-3-Clause）内。
