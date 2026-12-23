# licenses.md — BUG-20261222-014 引入的开源库

按 REQ-20260909-015 登记。引入动作由开发阶段执行（`npm install node-diff3@4.0.0 --save-exact`，写法登记见 package.json 的 `"//"` 键约定）；本表与分析方案（design.md「开源选型」节）对应。

| 库名 | 版本 | 引入方式 | License | 仓库地址 |
| ---- | ---- | -------- | ------- | -------- |
| node-diff3 | 4.0.0（开发阶段安装时以 `npm view node-diff3 version` 实际最新版为准，精确版本写入 dependencies） | npm 依赖（dependencies，精确正式版本，不用 file: / link:） | MIT | https://github.com/bhousel/node-diff3 |

用途：带回解析的行级三方合并（`diff3Merge`）——主仓在合回后被其他改动修改时，把工作区未带回改动与主仓新改动按合并基线合并。纯计算库，无环境边界，生产与测试执行同一份代码。
