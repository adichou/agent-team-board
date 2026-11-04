# 测试报告 — BUG-20261102-006 上架目标保存中切项目后忙态残留

- 时间：2026-11-04T04:39:48.630Z
- 执行者：atb-1104-548f
- 测试框架：node:test+playwright 黑盒页面
- 覆盖率：未统计

## 总结

上架目标忙态按 seq 归属：loadReleaseTargetSettings 重读复位 rt.busy，saveReleaseTargetSettings 的 finally 仅在代号未换代时释放忙态（对齐同文件 homepageRepo / BUG-20261026-002 口径），保存请求归属与 mine() 回写隔离不变。SC-SETTING-TARGET-01 去 todo 正式生效：先跑红复现（B 控件与按钮被 A 在途忙态禁用），修复后跑绿 1/1；迁移台账 settings-factory-completion.mjs 置 removed=true 并退役 to-do 保留例；setting 域同域回归 4 文件 25/25。改动新增分支仅 finally 的 seq 守卫（真/假两态均由激活用例覆盖）。按批次指示未执行 npm test 全量与插桩覆盖率自证，覆盖率未统计，全量以人工后续验证为准。

## 明细

（过程证据口径 REQ-20261021-011：套件内断言 + 退出码——「npm test」全量退出码 0 即为本单证据，
覆盖率由套件内自证用例插桩断言变更范围分支 100%；执行留痕 txt 与 coverage/execution/case-catalog
等过程输出不再写入条目目录，仅留存本地临时目录调试）
