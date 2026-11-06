# licenses — REQ-20261107-001 依赖登记

按 REQ-20260909-015 开源选型约束登记（白名单 License，npm 依赖方式引入，未 vendor）。

| 库名 | 版本 | 引入方式 | License | 仓库地址 |
| ---- | ---- | ---- | ---- | ---- |
| espree | 10.4.0 | dependencies（npm registry，精确版本） | MIT | https://github.com/eslint/js/tree/main/packages/espree |

## 选版记录

- **espree 10.4.0（MIT）**：JS 方法源码定位用 AST 解析器（code-ref-js 引用块按 path+method 唯一定位
  函数声明/类方法/对象方法/具名 test() 回调）。选 AST 解析而非自研词法扫描的理由：声明与调用、注释与
  字符串内伪声明的区分需要完整语法分析，自研扫描器需覆盖模板字符串/正则字面量/转义等大量分支，引入
  成本高于复用。espree 为 ESLint 同源解析器（本仓 eslint 9.39.4 已传递依赖同版本 10.4.0，无新增下载面）；
  服务端运行时解析属于生产用途，故登记在 dependencies 而非 devDependencies（与「生产代码不得消费仅开发
  依赖」的架构口径一致）。Java / Swift 无白名单内的成熟 npm 解析器可用，方法定位由自研结构扫描承接
  （见 design.md），未引入额外依赖。
