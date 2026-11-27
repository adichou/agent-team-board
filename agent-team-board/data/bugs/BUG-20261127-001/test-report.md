# 测试报告 — BUG-20261127-001 切换分支后全局 atb 命令报 Permission denied

- 时间：2026-11-27T04:32:16.909Z
- 执行者：zcode-atb-launcher
- 测试框架：Node 内置 test runner + litenvi-node
- 覆盖率：未统计

## 总结

引入来源 REQ-20261116-001：移除旧 Shell 启动器后，npm 安装的全局链接直指 scripts/atb.mjs，Git 切换分支重写该文件时恢复 100644，命令以 Permission denied（退出码 126）失败。修复：恢复 bin/atb 为 Git 记录 100755 的 Shell 启动器，package.json 的 bin.atb 指向它；测试装配迁移为经 npm 安装的 atb 命令，uiTest.startup 改为 atb serve。新增 SC-ATB-01 回归（先红后绿），并修订 5 个受影响测试文件的装配，断言未改。验证（litenvi 策略，只跑 Lint 与关联用例）：npm run lint 退出 0；关联用例 65 项全部通过；真实 Git 抽验确认切换提交后 bin/atb 保持 100755、原安装链接可用。case-registration-req-20261125-004 的 15 项为 dev 既有失败，与本单无关。未测覆盖率。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率统一以「npm run test:coverage」
（node --test --experimental-test-coverage）内置报告为准，仅作报告不设套件内自证门槛；
过程输出仅留存本地临时目录调试）
