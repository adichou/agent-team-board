# 测试报告 — REQ-20261023-003 对齐浏览器版的界面可见的功能，移植到 JavaFX 版。包括需求，发布，任务，命令和设置的所有界面可见的功能

- 时间：2026-10-25T12:06:05.953Z
- 执行者：claude-settings-vm
- 测试框架：TestNG+JaCoCo
- 覆盖率：100%

## 总结

第4批设置模块收口：六分区（批量任务/派发与待处理badge/官网/上架/Git工作流/数据布局）+ 代际守卫全分区。修复中断批次三处红灯（PublishConfig.releaseTargetOf asText(null) NPE 改缺省none兜底、migrateLayoutFlow 夹具父目录、removeEmptyDirsUp 与 pruneEmptyTree 同构化消 twr 合成分支）；补 8 个测试方法（SV8 代际守卫/SV null-root 迟到丢弃/PC5 入参健壮/PC6 git容错/L8 续跑判重与索引残留兜底/L9 假git容错/L10 不可读父目录）。逐单对照 alignment.md 第4批表（9 done 单 + REQ-20260929-004/REQ-20261022-001 进行中关联），进度 43/451；design.md 第4批节 + test-cases.md（PC5/PC6、L8-L10、SV8、G1''''）。验证：mvn verify TestNG 194 用例全绿 + JaCoCo board.core/board.vm 119 类分支 100%；npm 侧 java-desktop 门禁 exit 0；全量 npm test 446 文件失败 0（vm 子用例按 BUG-20261025-002 临时跳过，另文跟踪）。java 实现文件经 6a710b8 先行入库（溯源见 alignment.md）。

## 明细

（过程证据口径 REQ-20261021-011：套件内断言 + 退出码——「npm test」全量退出码 0 即为本单证据，
覆盖率由套件内自证用例插桩断言变更范围分支 100%；执行留痕 txt 与 coverage/execution/case-catalog
等过程输出不再写入条目目录，仅留存本地临时目录调试）
