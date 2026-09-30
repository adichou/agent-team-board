# 测试报告 — REQ-20260930-004 内测任务中要支持重新上传，因为会有可能解决 bug 而出新的构建号版本。

- 时间：2026-09-30T10:46:43.931Z
- 执行者：zcode-batch-014-003
- 测试框架：node:assert
- 覆盖率：16%

## 总结

内测重新上传新构建：runBetaPush 增 rebuild 语义（重走构建→上传→等待处理，nextBuildNoOf 新构建号必异旧值、上传成功才写账防错位、上一构建号/uploadId 落 buildHistory 留痕）；assertBetaRebuildable 前置校验（未推送/已完成/执行中拒绝）；betaView 透出 rebuildable/buildHistory；新增 /beta/rebuild 路由（版本号锁定同口径、不接收手填 build）；前端 testing/failed 双入口+二次确认（预览新构建号）、构建历史展示、busy 禁用；i18n 中英同步。重试推送既有恢复语义不变；npm test 全量 396 文件 0 失败

## 明细

（可粘贴命令输出、失败用例说明等）
