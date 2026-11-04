# 测试报告 — BUG-20261102-007 旧测试页签快照恢复后无选中页签

- 时间：2026-11-04T04:55:34.973Z
- 执行者：zcode-batch-127-2
- 测试框架：node:test+playwright 黑盒页面
- 覆盖率：未统计

## 总结

根因：app.mjs 状态侧 normalizeDrawerTab 与 items.mjs 纯映射同名不同义——drawerTabValid 判旧值 test-cases.md 有效却原样返回并落状态，渲染层与当前页签序列恒不匹配，快照恢复后无页签选中。修复：校验通过后再经 items.normalizeDrawerTab 归一（无效值仍回落 info），单点覆盖 renderDrawer 与 activateDrawerTab。SC-REQ-TAB-01 去 todo 生效：修复前跑红（fail 1/pass 3），修复后同文件跑绿 4/4（旧值归一、当前值 cases、失效回落 info、design.md 恢复，均断言 aria-selected 与内容区一致；恢复不发条目写请求）。改动仅 app.mjs 一个函数，新增分支（别名归一真/假两态）由激活用例覆盖。按批次指示未跑 npm test 全量与插桩覆盖率自证，覆盖率未统计，全量以人工后续验证为准；to-do 保留例与迁移台账回收按既定口径另行处理（受迁移守卫指纹锁定，归属 REQ-20261031-004 在途收口）。

## 明细

（过程证据口径 REQ-20261021-011：套件内断言 + 退出码——「npm test」全量退出码 0 即为本单证据，
覆盖率由套件内自证用例插桩断言变更范围分支 100%；执行留痕 txt 与 coverage/execution/case-catalog
等过程输出不再写入条目目录，仅留存本地临时目录调试）
