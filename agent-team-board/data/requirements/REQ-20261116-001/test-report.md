# 测试报告 — REQ-20261116-001 把 atb 的终端命令改成用 pacakge.josn 的 bin 声明块来实现

- 时间：2026-11-25T15:46:55.314Z
- 执行者：zcode-batch-135-3
- 测试框架：node --test
- 覆盖率：未统计

## 总结

SPEC-02 自研安装器退役已实现：atb.mjs 删除 cli install/uninstall/status 实现，旧 cli 入口非零退出并给 npm install -g 迁移指引；help 改为目录安装指引（不含旧三条）；cli-registry 移除终端命令组（API 无 cli 组、白名单不再注册三条）；i18n 中英文词条同步清理；bin/atb 包装器删除；根 README 中英文、任务管理 skill 与测试编写 skill 安装说明同步迁移为 npm install -g。验证（litenvi 策略，仅本单关联）：SC-CLIBIN-02/03/04 断言零改动由红灯转绿，bin+config 8/8 通过；SC-CMD-09 转绿且命令页 14/14 无回归；requirements-holds 13/13 无回归；npm run lint 退出 0（零错误零警告）。未测覆盖率数值。SPEC-01 三例绿灯与 2 例配置护栏保持通过。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率统一以「npm run test:coverage」
（node --test --experimental-test-coverage）内置报告为准，仅作报告不设套件内自证门槛；
过程输出仅留存本地临时目录调试）
