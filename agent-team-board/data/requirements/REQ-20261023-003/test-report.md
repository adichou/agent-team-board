# 测试报告 — REQ-20261023-003 对齐浏览器版的界面可见的功能，移植到 JavaFX 版。包括需求，发布，任务，命令和设置的所有界面可见的功能

- 时间：2026-10-23T17:15:57.407Z
- 执行者：zcode-batch-115-1
- 测试框架：TestNG+JaCoCo（desktop/ Maven 工程；npm 门禁 java-desktop-req-20261023-003.test.mjs 解析 jacoco.csv 断言）
- 覆盖率：100%

## 总结

分轮第 1 批（q2）：命令模块 JavaFX 迁移完成（q1=A 纯 Java）。新增 board.core.CliRegistry（清单资源 board/cmd/cli-commands.json 13 组 64 命令，与 cli-registry.mjs 同步由 npm 门禁 G2 双向比对兜底）/CliRunner（同一 CLI 入口 node atb.mjs …--dir、per 项目互斥、512KiB 截断、拉起失败与中断不悬挂）/CommandRecents（最近执行按项目持久化 runtime/desktop/、损坏降级、去重前 10 仅成功计入、残留隐藏记录忽略不删除）/AtbLocator + board.vm.CommandsViewModel（页签默认最近执行、搜索、回填、高危确认、历史 20、迟到结果代际守卫）+ board.ui.CommandsPane 与 App 模块页签（需求/命令，只列已实现模块）。逐单落实 REQ-20260920-004/BUG-20260921-009/BUG-20260921-010/REQ-20260922-001，对照与差异（i18n/快捷键/初始化卡归后续批次）见 alignment.md；451 done 基数本轮分析 4 单，其余按批次待续，不宣称全部对齐。验证：TDD 先红后绿；mvn verify 114 用例全绿 + JaCoCo board.core/board.vm 86 类分支 100%（含新增 5 类）；npm test 446 文件中 445 绿含本轮门禁，唯一红 action.test.mjs 为既有 BUG-20261023-002（本机 Node v22.12.0 子进程随机崩溃，submitted 待人工接受；其 425+ 实际用例 0 失败，且该文件先于本轮任何改动运行，本轮改动面 desktop/+新门禁测试/条目文档不涉及其命中文件）。

## 明细

（过程证据口径 REQ-20261021-011：套件内断言 + 退出码——「npm test」全量退出码 0 即为本单证据，
覆盖率由套件内自证用例插桩断言变更范围分支 100%；执行留痕 txt 与 coverage/execution/case-catalog
等过程输出不再写入条目目录，仅留存本地临时目录调试）
