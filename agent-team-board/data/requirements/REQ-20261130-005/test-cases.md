# REQ-20261130-005 测试用例

## 用例统计

新增 2 个红灯用例，SPEC-01 对应 SC-01，SPEC-02 对应 SC-02。用例位于 UI 分区，经 `i_openReqBoard` 启动 `atb serve` 并打开需求看板，再用 `i_openItem` 点击实际列表行。沿用清单中的 litenvi-node 0.1.0 和既有浏览器环境。

| 受影响用例 | 文件与具名方法 | 修订原因与动作 |
| --- | --- | --- |
| SC-REQ-ASSOC-01 待测试报告元信息与无提交标记 | requirements-associations.test.mjs · test_SC_REQ_ASSOC_01_待测试报告元信息与无提交标记 | 现有报告断言保留。点击提交状态后才看「未提交」。 |
| SC-REQ-ASSOC-02 关联 Git 提交号展示及复制 | requirements-associations.test.mjs · test_SC_REQ_ASSOC_02_关联_Git_提交号展示及复制 | 展开后才核对真实提交号和复制结果。列表断言保留。 |
| SC-PROJECT-16 Git 工作流幂等与真实提交索引 | project-init.test.mjs · test_SC_PROJECT_16_Git工作流幂等与真实提交索引 | 展开各条目后再核对归属，保留切分支与只读断言。 |
| SC-PROJECT-24 提交索引轮询联动与签名剪枝 | project-init.test.mjs · test_SC_PROJECT_24_提交索引轮询联动与签名剪枝 | 展开后核对提交更新，保留列表轮询与详情保位断言。 |

执行 `node --test scripts/tests/ui/requirements/detail-commit-req-20261130-005.test.mjs`。实际将该文件与 `scripts/tests/ui/requirements/requirements-associations.test.mjs`、`scripts/tests/ui/project/project-init.test.mjs` 一起传给 `node --test` 执行。9 个既有用例通过，2 个新增用例在页面断言处失败。SC-01 实际显示了应默认隐藏的短号，SC-02 点击后没有应出现的失败提示。改动的 4 个 JS 文件经 ESLint 检查，0 错误、0 警告。共享页面夹具补齐结束时的门面卸载。

## 具体用例

### SPEC-01 默认收起，点击读取

#### SC-01 打开详情无查询，展开关联提交

完成条目关联一条内存 Git 提交。从看板打开详情后，对比状态查询账本并确认短号不可见。点击提交状态后验证有读取，短号匹配 Git 历史。收起后短号再次不可见，Git 历史无新增。

```code-ref-js
{"path": "scripts/tests/ui/requirements/detail-commit-req-20261130-005.test.mjs", "method": "testCommitDetailsLoadOnDemand"}
```

### SPEC-02 读取失败可重试

#### SC-02 展开查询失败，重试后显示空状态

完成条目无关联 Git 提交。打开详情后注入一次提交状态读取失败，展开并核对失败反馈，点击详情内的重试控件后显示「未提交」。请求记录应包含重试读取且无写请求。

```code-ref-js
{"path": "scripts/tests/ui/requirements/detail-commit-req-20261130-005.test.mjs", "method": "testExpandedCommitDetailsCanRetry"}
```
