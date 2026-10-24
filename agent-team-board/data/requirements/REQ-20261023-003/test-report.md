# 测试报告 — REQ-20261023-003 对齐浏览器版的界面可见的功能，移植到 JavaFX 版。包括需求，发布，任务，命令和设置的所有界面可见的功能

- 时间：2026-10-24T01:58:49.710Z
- 执行者：zcode-batch-117-1
- 测试框架：TestNG+JaCoCo
- 覆盖率：100%

## 总结

第3批需求模块差异补齐：DocSearch 文档内容搜索（跳H1/首匹配行/摘要160/上限50+truncated，server.mjs searchDocs 同口径）+ searchFeedback 反馈条/openDocHit 命中定位；BatchOperations.operableIds 三档口径 + 全选/全不选 + 批量驳回待接受（完善中拦截计入失败）；RefineStates.badge 三态完善徽标；相邻导航冻结同状态快照（navPrev/navNext/navPos，←/→ 同口径，删除剔除+失配回退）；详情固定页签（README/design/cases/coverage 必显缺失空态 + licenses 插设计后 + test-report 末位）；命令模块「去初始化」接需求模块初始化卡；切项目重置搜索词；词典 +25 词条；逐单累计 34/451（本批 11 单）。中断续跑复核：按人工 2026-10-24 测试口径免跑 npm 侧用例，重跑 mvn verify 退出码 0（TestNG 159 用例全绿 + JaCoCo branch-gate board.core/board.vm 105 类 BRANCH_MISSED=0 分支 100%）

## 明细

（过程证据口径 REQ-20261021-011：套件内断言 + 退出码——「npm test」全量退出码 0 即为本单证据，
覆盖率由套件内自证用例插桩断言变更范围分支 100%；执行留痕 txt 与 coverage/execution/case-catalog
等过程输出不再写入条目目录，仅留存本地临时目录调试）
