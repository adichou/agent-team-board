# 测试报告 — REQ-20261022-001 试点原生模块 Mock 隔离进程与官网设置黑盒迁移

- 时间：2026-10-23T01:30:19.593Z
- 执行者：codex-native-mock
- 测试框架：node:test + Playwright + Istanbul
- 覆盖率：100%

## 总结

已恢复并完成官网设置原生模块 Mock 进程试点核验。官网设置两个用例使用 mock.module() 独立业务子进程，复用 memfs/Git/HTTP/Sinon FakeTimers；真实 Playwright 浏览器与父进程保持真实时间。需求页面与 action 保留 VM，尚未整体迁移。

- 本轮默认 Node 22.12.0：npm test 退出码 0，444 个文件最终失败 0；action.test.mjs 与 bug-leak-residue-20260914-013.test.mjs 各经聚合器自带一次重试后通过，保留首败事实。
- Blackbox 95/95；官网设置直接运行 2/2；生产 HTTP 配置持久化合同 1/1；litenvi-node 合同 11 个文件全部通过。本单定向测试首跑通过。
- 新增/修改函数工具实测分支 138/138：native-coverage-req-20261022-001.test.mjs 为 136/136，blackbox-diagnostic-req-20261022-001.test.mjs 为 2/2，均包含源码 SHA-256 绑定并由套件内断言自证。范围为 process-environment/process-worker/native-modules/native-guard/memory-snapshot、environment 及项目装配工具的变更函数，另含聚合器新增诊断条件。
- 旧 testing-probe-integrity/testing-probes 合同依赖 Node 24 registerHooks，在本轮 Node 22 明确按能力跳过，不计作已验证。本单自证通过异步 module.register/load 实际执行，不依赖该 API。
- 本单主仓库实现已在先前人工补交 04fb487ad5ff0e5c0b91b069f696a37f5ff6c1dc 入库，该提交登记于 BUG-20261022-001；本轮收口提交本单剩余文档，不改写提交归属，不混入认领前其他任务改动。
- 独立库 litenvi-node 的实现保留在 codex/native-mock-process-req-20261022-001 工作区，尚未提交，不在主仓库 report 自动提交范围；不把本轮主仓库收口描述为独立库已完成 Git 提交。
- 试点仍不支持跨 IPC Promise 闸门、运行期 Git 准备、failWrite、sideEntries 与虚拟 Node CLI；文件快照不包含权限/符号链接/时间戳；不是不可信代码安全沙箱。

调试输出仅留系统临时目录；可复跑入口及验收范围见本单 test-cases.md/design.md。未推送，等待人工测试验收。

## 明细

（过程证据口径 REQ-20261021-011：套件内断言 + 退出码——「npm test」全量退出码 0 即为本单证据，
覆盖率由套件内自证用例插桩断言变更范围分支 100%；执行留痕 txt 与 coverage/execution/case-catalog
等过程输出不再写入条目目录，仅留存本地临时目录调试）
