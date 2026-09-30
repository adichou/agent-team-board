# 测试报告 — BUG-20260930-008 内测页面的What's New区域和下面的同步到 ASC 按钮 删除不显示。

- 时间：2026-09-30T08:33:22.671Z
- 执行者：atb-0930-e48d
- 测试框架：node:test 风格自写断言（scripts/tests/*.test.mjs 既有口径）
- 覆盖率：11%

## 总结

内测页签 What's New 展示区与「同步 What's New 到 ASC」按钮删除：build.js 删 bld-beta-wn 区块/装配变量/doBetaInfoSync 与事件接线/只读清单项；i18n 清理 EN 5 条+EN_DYNAMIC 3 条；style.css 删死样式；服务端 /beta/info 路由与 CHANGELOG 自动同步保留（引入来源 REQ-20260930-003）；新增 bug-20260930-008.test.mjs 11 例（先红后绿），req-20260930-003 G4b/G4c 断言翻转，npm test 全量 395 文件 0 失败

## 明细

（可粘贴命令输出、失败用例说明等）
