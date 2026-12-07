## 用例统计

共 11 个新增 CLI 回归用例（首轮 6 个 + AI 测试补 5 个）。历史生命周期用例仍按各自的初始状态验证，新增场景从 Git 已注销但目录仍存在的状态开始。

运行：

`node --test --test-name-pattern="注销工作区" scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs`

预期在清理结果和路径提示断言处红灯。

## 具体用例

### SPEC-01 已合回且 Git 已注销工作区时，若残留仅含与提交一致的文件或 Git 忽略项，重试删除残留及临时引用和记录，结束清理。

上报完成合回后，在模拟 Git 中完成工作区注销并补回残留目录，再从 CLI 重试并读取结果和磁盘。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs","method":"testRetriesUnregisteredWorktreeResidue"}
```

### SPEC-01 补充：Git 忽略项残留也应随重试清除。

上报完成合回并注销工作区后，在残留目录补一个基线 .gitignore 覆盖的文件（node_modules/ 下），再从 CLI 重试。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs","method":"testPrunesIgnoredResidue"}
```

### SPEC-01 补充：失效的 .git 指针文件不应挡住清理。

上报完成合回并注销工作区后，在残留目录补回已失效的 .git 指针文件（实际残留实例就有它），再从 CLI 重试。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs","method":"testPrunesStaleGitPointerResidue"}
```

### SPEC-02 补充：已入库文件内容被改动时应保留，恢复后可重试。

上报完成合回并注销工作区后，改动残留里已入库文件的内容再重试，应点名路径并保留；恢复成已入库内容后同一条目再次重试应完成清理。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs","method":"testPreservesModifiedCommittedResidueUntilRestored"}
```

### SPEC-02 补充：嵌套子目录独有文件与软链接应带路径点名并保留。

上报完成合回并注销工作区后，在残留的子目录里放独有文件、并放一个软链接（无法按内容比对的非常规文件），再从 CLI 重试。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs","method":"testPreservesNestedUniqueAndSymlinkResidue"}
```

### SPEC-02 已合回且 Git 已注销工作区时，若残留含未入库的独有文件，重试保留现场并指出文件路径。

上报完成合回后，在模拟 Git 中完成工作区注销并补回残留目录，再从 CLI 重试并读取结果和磁盘。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs","method":"testPreservesUniqueUnregisteredWorktreeFile"}
```

### SPEC-01 补充：空残留目录可直接清掉（AI 测试补）。

上报完成合回并注销工作区后，目录里的文件已全部删光、只剩空目录。重试应删掉空目录、清除记录并结束清理，不因没有文件可比对而卡住；不新增提交。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs","method":"testPrunesEmptyUnregisteredResidue"}
```

### SPEC-01 补充：指向本仓已删登记目录的绝对路径 .git 指针不应挡住清理（AI 测试补）。

上报完成合回并注销工作区后，在残留目录放回 Git 实际写法形态的 .git 指针文件：绝对路径，指向主仓 .git/worktrees/<条目编号>/，而该登记目录已不存在。重试应把残留当作非有效工作区清理并结束，不回到「核对分支后报已变化」的老路；不新增提交。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs","method":"testPrunesAbsoluteStalePointerResidue"}
```

### SPEC-01 补充：未改动、但不在回带清单里的已入库文件可随重试清除（AI 测试补）。

上报完成合回并注销工作区后，残留里除了本单改动，还放着合回前就在基线里的已入库文件（内容与提交一致，且不在清理记录的回带清单里）。重试应按「与合回提交树内容一致」判定为可清内容，删除残留并结束清理；不新增提交。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs","method":"testPrunesUnchangedBaselineResidue"}
```

### SPEC-01 补充：与提交一致的二进制文件不应被误判为独有文件（AI 测试补）。

基线提交里放一个二进制文件（含无法按文本解码的字节），上报完成合回并注销工作区后，残留里保留一份逐字节相同的副本。重试应把它算作「与提交一致的文件」，删除残留并结束清理；若被误判为独有文件，含图片等二进制资源的条目会退回只能人工删目录的老问题。不新增提交。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs","method":"testPrunesCommittedBinaryResidue"}
```

### SPEC-02 补充：删除残留目录失败时保留现场，故障排除后可重试（AI 测试补）。

上报完成合回并注销工作区后，让删除残留目录这一步失败（文件系统注入 EACCES，模拟目录无权限或磁盘写满），再从 CLI 重试。预期：停在清理待处理并说明原因，回执不谎报目录已删除，残留内容与工作区记录原样保留、不新增提交；撤掉故障后同一条目再次重试应完成清理。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs","method":"testRetriesAfterResidueDeleteFailure"}
```
