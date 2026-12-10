# 测试用例

## 用例统计

新增 1 例，覆盖 SPEC-03、SPEC-04、SPEC-05 的条目分支提交、退回保留和重报。关联的既有登记回退与工作区生命周期用例保留原预期。命令为 `node --test scripts/tests/bin/tasks/refine-spec-baseline-req-20261201-001.test.mjs`。实测退出码为 1，CLI 对错误编号返回退出码 0，触发预期的退回断言。提示词入口及领取版本切换另列为未覆盖范围。

## 具体用例

### SPEC-04 不一致时退回

#### SC-01 退回保留提交，修正后重新上报

用例文档将 SPEC-01 错写为 SPEC-02。上报应指出不一致编号，保留条目分支的错误提交与来源分支哈希。改为 SPEC-01 后重新上报应读取新提交中的 README 和用例文档并通过，来源分支哈希仍相同。

```code-ref-js
{"path":"scripts/tests/bin/tasks/refine-spec-baseline-req-20261201-001.test.mjs","method":"testRejectedMapping"}
```
