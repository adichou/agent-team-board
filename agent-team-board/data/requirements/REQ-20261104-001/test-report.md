# 测试报告 — REQ-20261104-001 插件分发时需要过滤插 scripts/tests/ 等目录

- 时间：2026-11-25T07:17:42.930Z
- 执行者：zcode-plugin-pack
- 测试框架：node:test + litenvi-node（lite 内存环境的 CLI 黑盒用例）
- 覆盖率：未统计

## 总结

实现：scripts/lib/plugin-pack.mjs 新增按插件根相对路径精确匹配的排除清单（仅 scripts/tests），拷贝与产物自校验共用同一判断函数 f_isExcludedRel，首段名称排除与任意层 .git、日志的行为不变；scripts/atb.mjs 的 pack 帮助与命令总览同步写明新排除项。验证：关联 6 例全部通过（分析登记的 SC-01、SC-03 由业务红灯转绿；3 个既有护栏保持绿；开发阶段补 1 个帮助文案护栏，经反向验证会变红）；npm run lint 退出码 0；回归 plugin-pack-bug-20261019-001 3 例、skill-desc 4 例、refine-verification-req-20261124-002 31 例全部通过；对本仓库真实执行 atb pack，退出码 0，产物 174 个文件，scripts/tests 下 137 个文件未进包。按 litenvi 策略只跑关联用例，未跑全量，未测覆盖率。未覆盖：自校验失败分支无独立用例（与拷贝共用同一判断函数，正常打包无注入入口）；README 待确认建议里的其他开发期目录未处理。遗留一步：plugin-pack.test.mjs 是分析阶段在旧流程下写出的测试文件，认领前已未提交且本轮未改动，开发收口无法归因，需人工在终端按本单号提交（脚本 /tmp/atb-commit-req-20261104-001-tests.sh）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率统一以「npm run test:coverage」
（node --test --experimental-test-coverage）内置报告为准，仅作报告不设套件内自证门槛；
过程输出仅留存本地临时目录调试）
