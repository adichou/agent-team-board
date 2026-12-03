# 测试用例

## 用例统计

共 1 个 CLI 用例，覆盖 EXPECT-01（本轮第 1 次交回分析修订）。

修订原因：原夹具在模拟 Git 的「首笔 commit」注入遗留业务文件，但实测首笔 commit 是上报阶段的「同步前现场保存」（scripts/lib/core.mjs，REQ-20261128-001 SPEC-02）——那时留下的文件在合回前会被现场收编兜底进提交计划，不会出现「整理提交漏掉业务组」的本单缺陷，夹具注入点与预期互相矛盾。修订为在「合回整理提交的业务组提交」（软重置后按 doc/test/业务重提阶段，主题 feat:/fix: 的 commit --only）时注入，这样遗留文件才不在提交计划里，命中本单缺陷场景。预期行为（快进前停止、点名路径、保留工作区）不变。

执行命令：`node --test --test-name-pattern=BUG-20261203-006 scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs`。红灯口径：在未修复实现（停放提交 0294c3ef 的父版本 scripts/lib/worktree.mjs）下运行，夹具能命中真实缺陷——遗留文件被兜底带进 dev、dev 快进，用例在「有遗留业务文件时不得快进 dev」断言处 ERR_ASSERTION 失败；在含兜底闸的当前实现下该用例通过（绿灯），红灯核对已实测留痕于运行记录。

## 具体用例

### EXPECT-01 工作区按文档、测试、业务三组整理后，若仍有应合回的业务文件未提交，系统在快进目标分支前停止，列出遗留路径并保留工作区。

#### 异常流程

在模拟 Git 执行合回整理提交的业务组提交时留下一个未纳入提交计划的业务文件。经 CLI 上报后，核对 dev 提交位置保持原值、输出列出遗留路径，且工作区保留文件内容。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs","method":"testStopsMergeWithUncommittedBusinessFile"}
```
