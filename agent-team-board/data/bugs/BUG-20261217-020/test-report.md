# 测试报告 — BUG-20261217-020 依赖库调试：litenvi-node 调试模式关不掉（开关已显示关闭，node_modules 仍是本地链接）

- 时间：2026-12-17T05:34:07.267Z
- 执行者：zcode-dep-debug-off-link
- 测试框架：node:test

## 总结

修复依赖库调试模式关不掉：关闭后回读检查 node_modules 链接，仍在时用 npm update 定向恢复并复核，仍在则报失败不落盘；清单开关按链接真实状态显示。引入来源 REQ-20261216-004。用户授权在特性分支 fix-timer 上例外开发。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）
