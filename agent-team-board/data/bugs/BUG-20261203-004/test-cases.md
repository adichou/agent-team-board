## 用例统计

共 2 个新增 CLI 回归用例。历史生命周期用例仍按各自的初始状态验证，新增场景从 Git 已注销但目录仍存在的状态开始。

运行：

`node --test --test-name-pattern="注销工作区" scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs`

预期在清理结果和路径提示断言处红灯。

## 具体用例

### SPEC-01 已合回且 Git 已注销工作区时，若残留仅含与提交一致的文件或 Git 忽略项，重试删除残留及临时引用和记录，结束清理。

上报完成合回后，在模拟 Git 中完成工作区注销并补回残留目录，再从 CLI 重试并读取结果和磁盘。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs","method":"testRetriesUnregisteredWorktreeResidue"}
```

### SPEC-02 已合回且 Git 已注销工作区时，若残留含未入库的独有文件，重试保留现场并指出文件路径。

上报完成合回后，在模拟 Git 中完成工作区注销并补回残留目录，再从 CLI 重试并读取结果和磁盘。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs","method":"testPreservesUniqueUnregisteredWorktreeFile"}
```
