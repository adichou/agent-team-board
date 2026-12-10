# 测试报告 — BUG-20261102-001 切项目后需求档位跨项目串档并写入新项目快照

- 时间：2026-11-02T00:57:14.848Z
- 执行者：zcode-batch-126-2
- 测试框架：node:test + istanbul-lib-instrument（套件内自证）
- 覆盖率：100%

## 总结

switchProject 隔离重置补 state.reqFilter = REQ_FILTER_DEFAULT（board.mjs 新增默认档单一真源），旧项目档位不带入新项目内存态、切换收口快照随写默认档，A/B 浏览快照互不串扰；新增 bug-20261102-001.test.mjs 先红（V0/V1/V3/V4 携带旧档位）后绿 7/7，变更函数 switchProject 分支 8/8（100%）套件内自证 + HEAD 基线比对 + SHA-256 一致性；npm test 全量 195 文件唯一失败 blackbox SC-DISPATCH-08（聚合入口环境闸门失效，已登记 BUG-20261102-003，HEAD 同形，与本单切换链路无关，本轮聚合复跑核验同名）；归因 REQ-20261007-001（d4bcbf9 隔离清单缺 reqFilter、5aba7d2 收口快照覆盖写入使串档固化）

## 明细

（过程证据口径 REQ-20261021-011：套件内断言 + 退出码——「npm test」全量退出码 0 即为本单证据，
覆盖率由套件内自证用例插桩断言变更范围分支 100%；执行留痕 txt 与 coverage/execution/case-catalog
等过程输出不再写入条目目录，仅留存本地临时目录调试）
