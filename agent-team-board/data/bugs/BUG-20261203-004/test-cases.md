## 用例统计

共 6 个新增 CLI 回归用例。历史生命周期用例仍按各自的初始状态验证，新增场景从 Git 已注销但目录仍存在的状态开始。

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
