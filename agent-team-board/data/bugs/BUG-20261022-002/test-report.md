# 测试报告 — BUG-20261022-002 全量套件在默认 Node 22 下因探针合同硬依赖 Node 24 确定性失败并阻断条目核验

- 时间：2026-10-22T12:57:34.497Z
- 执行者：atb-1022-1f42
- 测试框架：node:test
- 覆盖率：未统计

## 总结

两个探针合同增加运行时能力探测(typeof nodeModule.registerHooks,与探针本体判定同款):无 registerHooks 的运行时响亮跳过——stderr 留痕『需要 Node 24,当前 vX——按能力缺失跳过(非通过)』,node:test 形式经 {skip:原因} 计入 skipped,脚本形式不打印 ✓;Node 24 行为零变化全量执行。定点验证:v22 直跑 exit 0(留痕 3+1 处)、v22 --test 形态 pass0 fail0 skipped2、v24 全执行 COV-08P/09P 2/2 与 integrity 1/1。全量:v22 444 文件探针两件套转绿,唯一残余 action.test.mjs 系独立缺陷(BUG-20261022-003:v22 下 93 子文件聚合器被原生竞态概率性打死,~3%/子文件;v24 实测干净通过,本轮 exit 0);v22 崩溃率为今日在途 litenvi-node 改动叠加 v22 V8 所致,非本单改动引入。修复动作经用户例外授权(项目暂停阻断认领,dev-closeout 例外路径),授权与阻塞已在 design.md 记录。

## 明细

（过程证据口径 REQ-20261021-011：套件内断言 + 退出码——「npm test」全量退出码 0 即为本单证据，
覆盖率由套件内自证用例插桩断言变更范围分支 100%；执行留痕 txt 与 coverage/execution/case-catalog
等过程输出不再写入条目目录，仅留存本地临时目录调试）
