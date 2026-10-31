# 测试用例 — BUG-20261031-002 确认面板成功提示被详情重读瞬时清空（用户几乎不可见）

> TDD 流程：先在 `scripts/tests/bug-20261031-002.test.mjs` 列用例跑红（B1/B3/B4/B6 红于
> 「提示被详情回读清空」，V/EV 红于缺静态壳与缺新函数），再实现跑绿。
> 方案见 design.md（方案 A：`#confirmPanelMsg` 移出表单重建范围 + 输入 / 新动作清空兜底）。

## 用例清单（scripts/tests/bug-20261031-002.test.mjs）

| # | 用例 | 层级 | 验证点 |
| -- | ---- | ---- | ---- |
| B1 | 分析草稿成功提示在详情回读后驻留，live region 身份稳定唯一 | 黑盒（真实页面 + lite 内存后端） | 成功文案跨详情回读驻留；反馈节点重渲染前后同一 DOM 节点、无重复 id；role=status / aria-live=polite 保持；位置在处理说明下方、按钮区上方 |
| B2 | 开发形态保持挂起成功提示在详情回读后驻留 | 黑盒 | 开发形态同口径驻留；说明落盘、记录保持 waiting |
| B3 | 面板内开始输入即清空上一次动作反馈 | 黑盒 | 旧成功提示不滞留误导 |
| B4 | 新动作开始即清空旧反馈（响应闸门确定性） | 黑盒 | 请求在途期间旧反馈已清空；完成后显示本次结果并驻留 |
| B5 | 面板关闭重开清空反馈 | 黑盒 | 既有开合清空行为保持；答案回显不回归 |
| B6 | 详情读取失败与重试不显示此前成功反馈 | 黑盒 | 非表单态反馈区隐藏且为空；重试成功后仍为空 |
| V1 | index.html 静态壳契约 | vm/静态 | 静态壳顺序 #confirmForm → #confirmPanelMsg → #confirmFormFoot；模板不再内嵌消息节点；尾区容器承载按钮区 |
| V2 | setConfirmPanelView 三态切换 | vm 片段 | 反馈节点与尾区随表单态同进退（loading/error 隐藏） |
| V3/V4 | 两形态两段渲染边界 | vm 片段 | 内容区止于处理说明；尾区含范围摘要 / 任务卡 / 续跑卡挂载点 / 对照说明 / 按钮区 |
| V4b | 渲染分支矩阵 | vm 片段 | 模板条件全路径：待核对 / 空候选 / 已入库与三类变更图标 / 归属 include+exclude 预选 / resolved+busy 禁用 / needReverify 拦截态 / 分析已确认态 / 无问题清单 |
| V5 | 四动作开始即清空反馈 | vm 片段 | 草稿 / 保持挂起 / 重新核验 / 确认并继续点击开始即清空，动作请求照常发出；关闭不承担清空 |
| V6 | 绑定细节 | vm 片段 | 错误复制三态（剪贴板 / execCommand 降级 / 拒绝报错）、归属选择、批量禁用 / busy / 生效、差异查看 |
| V7 | 输入清空委托 | vm 片段 | 静态壳容器监听 input 清空反馈；空反馈不重复写；反馈节点缺失不抛错 |
| V8 | updateConfirmScopeSummary 状态矩阵 | vm 片段 | 缺节点早退 / 待核对 / 未处理提示 / 全部已选 / 提示节点缺失 |
| V9 | renderConfirmResumeCard 状态矩阵 | vm 片段 | 开发形态早退 / 挂载点缺失 / 不可见清空 / manual+显式复制 / fetching / copied+busy / copy-failed / empty / fetch-failed / 重新复制与重新获取真实闭环 |
| EV1 | 变更函数与当前源码一致（SHA-256） | 自证 | 插桩输入 = 当前磁盘 app.js 逐字节切片；五函数相对 HEAD 变更、新函数 HEAD 不存在 |
| EV2 | 变更范围分支覆盖 100% | 自证 | istanbul 插桩执行后断言变更函数全部执行、全部分支覆盖（analyzeChangedCoverage 对照 HEAD 基线） |

## 既有用例适配（结构迁移，非行为放宽）

按 design.md「用例兼容」预案，以下用例的 vm 夹具 / 静态契约随新 DOM 结构更新，
行为断言本身不变（用例注明「BUG-20261031-002」处为适配点）：

- `bug-confirm-panel-open-20260915-001`：夹具节点清单加入静态壳的 `#confirmPanelMsg` /
  `#confirmFormFoot`；原「index.html 不得含消息节点」静态断言反转为静态壳契约（节点初始
  hidden，开合清空语义不变，`confirmPanelMsg()` 的空守卫保留）。
- `bug-confirm-panel-close-20260923-001`：`panelNodes` 加入两静态节点；A1 底部「关闭」绑定
  断言从 `form.querySelector` 改为 `foot.querySelector`；F1 同步改为在 `#confirmFormFoot`
  上挂「关闭」按钮桩。
- `bug-confirm-btn-guide-20260915-005` / `bug-confirm-panel-scope-20260915-003` /
  `bug-confirm-reason-classify-20260915-004`：渲染断言面改为「内容区 + 尾区」拼接（视觉顺序
  与重组前一致）；夹具补两容器节点与分析侧续跑卡打桩。
- `bug-20260917-003`：夹具补两容器节点；尾区绑定入口给空实现（动作按钮行为由 SC-CONFIRM
  黑盒覆盖）；归属下拉 / 批量条解析仍在内容区不受影响。
- `bug-20260920-003`：续跑卡挂载点桩同时登记全局 id 键（renderConfirmResumeCard 改全局查找）。
- SC-CONFIRM-01～11（blackbox/tasks/confirms.test.mjs）：无改定通过——其中 02/03/06/07 的
  `#confirmPanelMsg` 断言由「间歇追上瞬态」变为确定性通过（修复目标本身）。

## 范围边界

- 仅覆盖确认面板反馈生命周期；`editSide` / `holdSide` 等其他侧拉面板如存在同构问题另行登记。
- action 层（scripts/web/actions/confirms.mjs）零改动；文案、成功 / 错误样式、面板开合清空全部保持。
