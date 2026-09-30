# BUG-20260930-007 queryProcessing 判定已废弃的 processed 字段，VALID 构建永远判为处理中

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：REQ-20260929-004（引入 queryProcessing 状态判定；从未在真实 ASC 响应上验证）
- 创建：2026-09-30T07:21:41.145Z

## 现象

内测推送上传成功后，看板内测任务卡在「ASC 处理：等待处理」，轮询 10 分钟超时标记失败——而 ASC 侧构建实际早已处理完成（TestFlight 可见、可加入测试组）。

实测（2026-09-30，raw JWT 直查）：`GET /v1/builds?filter[preReleaseVersion.version]=1.1.0&filter[version]=1790731970` 返回 HTTP 200、1 条构建，attributes 为 `processingState: "VALID"`，**`processed` 字段不存在**（ASC builds 资源已将 processed 布尔迁移为 processingState 枚举）。

## 复现步骤

1. 任一已上传 ASC 的构建（处理完成），看板重跑 beta 推送进入等待轮询；
2. 轮询始终显示「等待 ASC 处理」，10 分钟后超时失败；
3. 同查询直调 ASC API 可见 `processingState: VALID`。

## 期望行为

`queryProcessing` 按 `processingState` 判定：VALID → 轮询立即返回成功（看板进入「内测中」）；INVALID → 失败（带 processingError）；其余（PROCESSING 等）→ 继续等待。

## 验收标准

- 对 `processingState: VALID` 的构建，轮询单次查询即返回成功，看板内测任务状态归位「内测中」；
- `processingState: INVALID` 时返回失败并带 `processingError` 原因；
- 查询不到构建（HTTP 非 200 / 空列表）维持「尚不可见」等待语义不变；
- 单元测试覆盖三种 processingState 与空结果路径；既有用例不回归。

