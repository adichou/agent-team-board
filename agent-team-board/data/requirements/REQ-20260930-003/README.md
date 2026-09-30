# REQ-20260930-003 内测任务流程收敛：上传后下一步指引、版本号锁定版本计划、What's New 自动取 CHANGELOG 同步

- 状态：submitted（待人工接受）
- 创建：2026-09-30T07:11:34.378Z

## 描述

使用方现场反馈（cam-media-man BLD-20260930-001 走通后）：1) 内测任务上传成功后，看板界面应显示下一步操作指引——到 TestFlight 把该构建加入相应测试组（含 TestFlight 入口链接），当前无任何指引，用户不知道接下来要做什么；2) 推送表单的版本信息区域去掉——版本号直接取版本计划的版本号（只读展示，不允许修改），构建号维持自动生成；3) What's New 不再手填——自动从项目根 CHANGELOG.md 解析对应版本小节的更新说明，经 ASC API 同步到 TestFlight 的 What to Test（betaBuildDetails.whatsNew），并展示同步状态。涉及 UI：README 内嵌界面线框，完善阶段提供 ui-demo.html。

## 验收标准

- [ ] （待补充）
