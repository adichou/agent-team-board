## 用例统计

共 1 个本单新行为红灯用例，覆盖 EXPECT-01 并连带覆盖 EXPECT-02；无未实现占位。未自动覆盖：浅色 / 深色主题下按钮的视觉呈现不便做页面断言，经条目 ui-demo.html 人工核对。

既有用例影响核查：SC-CASES-TAB-02（JS 单用例运行状态机与结果归属，scripts/tests/ui/requirements/req-detail-testcase.test.mjs `testSingleCaseRunStateMachineAndResultOwnership`）已覆盖打开诊断与关闭动作，其断言按 `.close` 类定位按钮、不断言按钮文案与样式，本单修复不改变其输入与预期——保留原样；本轮实测通过（绿）。

装配说明：沿用测试用例页既有装配（f_openReqBoard → i_openReqBoard → atb serve 真实前后端），入口由真实看板首页点击条目行进入详情；外部 Node 命令经 litenvi `t_onRun` 提供失败 TAP（只控制环境边界），不 Mock 自研业务函数。litenvi-node 为项目既有依赖，本单未新增依赖。

运行命令与实际结果（工作区 /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261125-004）：

- `node --test --test-name-pattern=SC-ERR-CLOSE-01 scripts/tests/ui/requirements/req-detail-testcase.test.mjs` → 红灯（预期）：req-detail-testcase.test.mjs:750 `assert.equal` 期望「✕」实际收到「关闭」（ERR_ASSERTION，stderr 为空）。
- `node --test --test-name-pattern=SC-CASES-TAB-02 scripts/tests/ui/requirements/req-detail-testcase.test.mjs` → 通过（绿）。
- `npx eslint scripts/tests/ui/requirements/req-detail-testcase.test.mjs --max-warnings 0` → 0 错误 0 警告。

## 具体用例

### EXPECT-01 关闭按钮跟随看板主题

#### 正常流程

##### SC-ERR-CLOSE-01 错误弹窗使用看板关闭图标

对应 EXPECT-01，并连带覆盖 EXPECT-02。前置：条目 test-cases.md 含可运行 JS 引用块（用例 2 为失败用例 β），外部命令返回退出码 1 的失败 TAP。操作：看板首页点击条目行打开详情 →「测试用例」页签 → 运行失败用例 β → 点击卡片失败详情入口打开错误弹窗。预期：弹窗展示诊断（含「断言失败说明」）；右上角关闭按钮可访问名称为「关闭」且文本为叉号 ✕；点击后弹窗关闭、失败详情入口仍可见、case-run 请求总数保持 1（关闭不重跑）。现有实现按钮文本为「关闭」，预期在叉号断言处红灯。

```code-ref-js
{"path":"scripts/tests/ui/requirements/req-detail-testcase.test.mjs","method":"testErrorDialogCloseIcon"}
```
