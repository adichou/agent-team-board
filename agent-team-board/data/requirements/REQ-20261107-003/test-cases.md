# 测试用例 — REQ-20261107-003 条目详情按需显示 ui-demo 界面演示页签

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

| # | 用例 | 优先级 | 结果 |
| -- | ---- | ------ | ---- |
| SC-DEMO-TAB-01 | 有 ui-demo.html 的条目详情显示「界面演示」页签且紧邻「说明」之后；无文件的条目不显示该页签也不留占位 | P0 | 通过（req-ui-demo-embed-tab.test.mjs SC-DEMO-TAB-01/02） |
| SC-DEMO-TAB-02 | 页签显隐只按条目目录文件存在性判定：说明无演示链接但文件存在仍显示；需求、独立 Bug、归属需求的存量 Bug 均按各自目录判断 | P0 | 通过（SC-DEMO-TAB-01/02 预期 3/4 + req-ui-demo-embed-routes.test.mjs Bug 条目回包） |
| SC-DEMO-TAB-03 | 点击「界面演示」后加载中提示可见，随后演示在详情内容区以内嵌 iframe 展示（demo-embed 端点 + sandbox 隔离属性），演示内按钮 / 输入交互可用 | P0 | 通过（SC-DEMO-TAB-03，预检响应经闸门挂起验证加载态） |
| SC-DEMO-TAB-04 | 内嵌演示与看板隔离：iframe sandbox 无 allow-same-origin / allow-top-navigation，演示脚本读不到看板页面；服务端响应 CSP frame-ancestors 'self' 且无缓存 | P0 | 通过（SC-DEMO-TAB-04，安全头经真实 socket 直调回包断言） |
| SC-DEMO-TAB-05 | 加载失败保留页签并显示「界面演示加载失败」与原因，提供「重试」；重试成功后恢复演示内容；失败不残留空白或旧演示画面 | P0 | 通过（SC-DEMO-TAB-05，500 JSON 错误注入 + 重试恢复） |
| SC-DEMO-TAB-06 | 停留在「界面演示」页签时演示文件被删除：刷新详情后页签移除并回到「说明」页签（说明内容展示），不残留旧演示画面 | P0 | 通过（SC-DEMO-TAB-06，refreshDrawer 生产入口驱动） |
| SC-DEMO-TAB-07 | 条目间切换页签显隐与演示内容各自正确，不出现上一条目的画面；说明页签往返切换正常 | P1 | 通过（SC-DEMO-TAB-07，逐条目不同演示内容断言） |
| SC-DEMO-TAB-08 | 新增文案（页签 / 加载中 / 失败 / 重试）中英文随语言切换正确 | P1 | 通过（SC-DEMO-TAB-08，#btnLang 切换双向断言） |
| COV-DEMO-TAB-01 | 套件内自证：demo-embed 路由模块（Node 侧 istanbul）与 app.js / app.mjs / items.mjs 本次新增及修改函数（浏览器侧 istanbul）分支覆盖 100%，源码 SHA-256 一致 | P0 | 通过（两套件内自证断言全绿：新生产源码 ×2 与 activateDrawerTab/showUiDemo*/normalizeDrawerTab/drawerDocument/drawerDocTabs/refreshDrawer/loadUiDemoFrame/uiDemoEmbedUrl/probeUiDemoEmbed） |
