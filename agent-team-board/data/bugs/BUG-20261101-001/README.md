# BUG-20261101-001 SC-DISPATCH-10 脆弱：Playwright dispatchEvent 在 busy 禁用按钮上仍触发监听致计数竞态

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-11-01T09:37:12.778Z

## 现象

blackbox/tasks/dispatch.test.mjs SC-DISPATCH-10（新模型重试绑定运行且失败保留）预期 4 依赖「按钮 busy 禁用后 dispatchEvent('click') 不触发监听器」，但本机 Chromium 对 disabled 按钮的程序化 dispatchEvent 仍会触发监听器（实测 fires=1），在途请求被闸门挂起期间该用例按注入闸门相位间歇性失败（预期请求数 2 实得 3）；独立单跑当前确定性失败、blackbox 聚合同日早间曾通过，属既有场景脆弱性与 busy 门控实现方式（仅 btn.disabled、无状态守卫、轮询重渲染会重建按钮丢 busy 态）共同作用，与 REQ-20261031-005 改动无关（该文件未改动、独立进程内无本单代码参与）。建议方向：点击处理器加状态守卫或改用真实二次点击并断言 busy 窗口内零新请求。

## 复现步骤

1.

## 期望行为
