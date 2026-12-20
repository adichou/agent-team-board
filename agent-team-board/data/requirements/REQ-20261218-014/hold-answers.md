# REQ-20261218-014 待人工决策答复

## q1

答复：恢复 .test.ts 后上报。把认领快照里那 5 个 .test.ts 文件按快照版本原样恢复（scripts/tests/bin/tasks/manifest-language-req-20261218-014.test.ts、scripts/tests/ui/tasks/manifest-language-settings-req-20261218-014.test.ts、scripts/tests/ui/tasks/manifest-language-cron-req-20261218-014.test.ts、scripts/tests/ui/tasks/manifest-language-downstream-req-20261218-014.test.ts、scripts/tests/config/package.test.ts），内容与快照逐字一致；已改好的 .test.mjs 用例作为开发新增用例一并保留，test-cases.md 的引用块继续指向 .test.mjs。

补充说明：不设用例保护例外，不清理认领快照。.test.ts 副本在本仓按 JS 路由后不会被 npm test 执行，属于待清理的重复文件，另开条目处理，本单不动。恢复后重新 report --run 并 run receipt --result reported。
