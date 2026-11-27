# 测试报告 — BUG-20261013-001 收口自动提交/补交撞残留 index.lock 时重试无效，应检测并处置残留锁

- 时间：2026-11-27T07:02:25.048Z
- 执行者：zcode-batch-136-1
- 测试框架：Node.js test runner + Playwright
- 覆盖率：未统计

## 总结

授权补交现在区分权限、残留锁和瞬时冲突。补交撞残留锁时，重新核对 Git 进程和锁文件后才清理并重试一次。确认记录与人读报告均保留处置事件。沿用已有配色与双语词条。

引入来源未定位。BUG-20260915-004 引入了按 index.lock 文本归为瞬时冲突的规则。REQ-20260911-009 的原补交实现未区分锁失败形态，BUG-20260918-001 只处理只读轮询争锁。排查见 design.md。

已在条目工作区验证。

- `npm run lint` 使用项目完整 ESLint 扫描范围，修复前后退出 0，零错误、零警告。
- `node --test scripts/tests/ui/tasks/confirm-lock-forms-bug-20261013-001.test.mjs` 修复前退出 1，3 通过、6 个预期断言失败。修复后退出 0，9 通过。
- `node --test --test-name-pattern=SC-CONFIRM-12 scripts/tests/ui/tasks/confirms.test.mjs` 修复前后退出 0，各通过 1 个既有用例。
- `node --test scripts/tests/ui/i18n/i18n-wiring.test.mjs` 退出 0，4 通过。
- 各次最终测试取消、跳过、待办均为 0。按 litenvi 策略仅运行关联用例，未测覆盖率。

自动清理范围为主工作目录的授权补交。独立工作区合回重试不在已确认范围内。内存用例验证了有活动 Git 进程或探测不可用时保留锁文件。真实 Windows ACL、系统进程表以及探测后到删除前的极短跨进程窗口未做真机验证。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率统一以「npm run test:coverage」
（node --test --experimental-test-coverage）内置报告为准，仅作报告不设套件内自证门槛；
过程输出仅留存本地临时目录调试）
