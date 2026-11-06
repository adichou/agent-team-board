# 测试报告 — REQ-20261107-001 条目详情测试用例页签支持 Markdown、方法源码引用与 JS 单用例运行

- 时间：2026-11-06T17:53:01.738Z
- 执行者：zcode-batch-131-1
- 测试框架：istanbul-lib-instrument
- 覆盖率：100%

## 总结

测试用例页签落地 Markdown 渲染 + code-ref-js/java/swift 方法源码引用 + JS 单用例运行：新增 scripts/lib/case-source.mjs（espree AST 定位 JS 声明/类方法/对象方法/具名 test() 回调，Java/Swift 注释与字符串感知结构扫描，唯一性强制，紧邻注释与实际用例名回传）、case-run.mjs（node --test --test-name-pattern 精确转义模式真实运行，TAP 顶层 ok 行 + 无 SKIP/TODO 指令才判通过，未匹配/skip/todo/加载失败/启动失败/超时均不显示成功）、case-routes.mjs 与 server.mjs 一行分派；前端新增 case-ref.js 增强层（块级错误隔离、运行状态机、tips 详情弹层、结果归属各块），actions/items.mjs 与 app.mjs 接线 cases→test-cases.md 映射且该页签不走缓存，缺文档空态；i18n 中英文同步并把 case-ref.js 纳入覆盖扫描；espree 10.4.0（MIT）以 dependencies 引入并登记 licenses.md。测试：新增 13 条契约单测（istanbul 套件内自证三份生产源码分支 100% + SHA 一致）与 3 条页面用例全绿；SC-REQ-DETAIL-03 空态断言按新口径更新；全量 node --test 778 用例 677 通过，101 项失败全部为 REQ-20261031-001 在办占位必红（非本单），本单新增/修改文件 lint 全净。

## 明细

（过程证据口径 REQ-20261021-011：套件内断言 + 退出码——「npm test」全量退出码 0 即为本单证据，
覆盖率由套件内自证用例插桩断言变更范围分支 100%；执行留痕 txt 与 coverage/execution/case-catalog
等过程输出不再写入条目目录，仅留存本地临时目录调试）
