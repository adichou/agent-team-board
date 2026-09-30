# 测试报告 — BUG-20260930-006 cam-media-man 的内测菜单加载出现的时间很长，需要修改

- 时间：2026-09-30T08:06:07.030Z
- 执行者：zcode-batch-098-2
- 测试框架：node:assert/strict + 真实临时 Git 仓库 + PATH shim 捕获 git 子命令
- 覆盖率：90%

## 总结

根因：内测页签数据源 GET /api/build/publish-plan 串行装配中 analyzePublishIsolation 占 1.08s（接口整体约 1.3s）——每所选提交一个 git log，又为每个未选祖先再起一个 git diff-tree（REQ-20260927-004 文档提交分类），cam-media-man BLD-20260930-001 达 191 个 git 子进程，耗时随未选祖先数线性膨胀。修复：git log 同调用附 --name-only --no-renames 批量带回变更文件，isReleaseDocCommit 改纯函数，删除逐提交 diff-tree 子进程（进程 191→46，与未选祖先数无关；分析 1.08s→0.52s，接口约 1.3s→0.75s）。等价性：merge/空提交不分类、重命名展开两路径（--no-renames 免受 diff.renames 配置影响）、顺序与 seen 去重、主题含制表符解析口径均不变；cam-media-man 真实数据 147 未选祖先新旧算法零差异。新增 bug-20260930-006.test.mjs 5 用例先红后绿；相关回归（req-20260920-003/req-20260926-002/req-20260927-004/bug-20260921-015/bug-20260921-018）与 npm test 全量 393 文件全绿；无界面文案改动。

## 明细

（可粘贴命令输出、失败用例说明等）
