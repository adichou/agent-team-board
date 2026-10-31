# 测试报告 — BUG-20261031-001 项目预检覆盖率测试插桩写穿真实源码

- 时间：2026-10-31T06:14:27.668Z
- 执行者：codex-module-resources
- 测试框架：node:test + Playwright + Istanbul（按人工决定保留全量失败）
- 覆盖率：未统计

## 总结

已修复项目预检及构建快照覆盖率测试插桩写穿真实源码：迁移至现有 lite 夹具，浏览器在导航前通过内存资源响应加载完整插桩副本；按用例生命周期精确移除路由，生产源码只读。引入来源为 BUG-20261026-001 / BUG-20261026-003 原测试绝对路径写入，与当前未提交 lite 迁移的 exclude 透传组合导致，详见 design.md。

人工例外收口：用户已于 2026-10-31 在看板待决问题 q1 明确答复「先注明失败，然后 report 收口」并人工复工；本次按此决定保留全量失败后上报，不宣称 npm test 全量通过。待人工测试验收，未置 done，未 push。

### 专项与覆盖率

- 资源回归首次退出 1（辅助模块尚未实现），实现后通过；复工后重新执行仍为 5/5 通过，涵盖多资源、查询参数、未声明资源、正常收口、用例失败和路由装配失败。
- 新增辅助文件完整插桩自证：全部函数 4/4 已执行，无条件分支，SHA-256 一致。
- 项目预检专项 1/1，submitProjInit 10/10 分支命中，完整插桩输入与浏览器 SHA 及磁盘源码一致。
- 构建快照专项 1/1，状态监听器实际执行，无条件分支，SHA 一致。
- 本单三个套件在此前全量中也均首次通过，复工后再次全部通过，共 7/7。
- 全量 npm test 退出 1：453 个根测试文件，失败 17；浏览器黑盒 199/199 通过。代码无新增改动，本轮不重复全量，保留同日完整结果。
- 既有 action 聚合入口仍按原逻辑跳过 88 个 VM 子文件，本次未改动跳过规则，不将它们计为实测通过。
- git diff --check 通过；测试后 app.mjs/app.js 均无工作区差异。收口差集仅本单 4 个测试/辅助文件和 4 个工程文档，其他迁移改动保留。

### 全量失败清单

以下文件均非本次修改对象。常见失败涉及当前 lite 迁移尚未兼容旧 Headers、独立进程后端、sideEntries loader、旧网络禁止协议和测试命令边界，另有重启竞态测试失败；本次未扩大修复这些问题，也未在恢复其他工作区改动后重新跑基线，不能将每项根因都断言为已完成归因。

1. action-headers-req-20261007-001.test.mjs
2. action-network-req-20261007-001.test.mjs
3. bug-20260922-004.test.mjs
4. homepage-controller-req-20261016-001.test.mjs
5. native-coverage-req-20261022-001.test.mjs
6. native-process-req-20261022-001.test.mjs
7. server-action-fixture-req-20261007-001.test.mjs
8. subcutaneous-data-req-20261021-003.test.mjs
9. testing-command-entry-req-20261007-001.test.mjs
10. testing-command-req-20261007-001.test.mjs
11. testing-command-runtime-req-20261007-001.test.mjs
12. testing-command-scope-req-20261007-001.test.mjs
13. testing-observer-contract-req-20261007-001.test.mjs
14. testing-observer-req-20261007-001.test.mjs
15. testing-results-boundary-req-20261007-001.test.mjs
16. testing-results-req-20261007-001.test.mjs
17. testing-unconfigured-req-20261007-001.test.mjs

完整执行输出仅保留临时目录 `/tmp/atb-bug-20261031-001-npm-test.log`，未向条目目录写过程 JSON/txt。



## 明细

（过程证据口径 REQ-20261021-011：套件内断言 + 退出码——「npm test」全量退出码 0 即为本单证据，
覆盖率由套件内自证用例插桩断言变更范围分支 100%；执行留痕 txt 与 coverage/execution/case-catalog
等过程输出不再写入条目目录，仅留存本地临时目录调试）
