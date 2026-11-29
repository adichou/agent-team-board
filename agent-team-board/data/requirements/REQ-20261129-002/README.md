# REQ-20261129-002 将 ASC 模拟服务提取至 litenvi-node 并遵循 Apple 官方请求与响应契约

- 状态：submitted（待人工接受）
- 创建：2026-11-29T04:41:36.792Z

## 描述

背景：ATB 的 mock-apple-connect-store 通过 lite-server/lite-http 模拟 App Store Connect（ASC），目前覆盖构建查询和 TestFlight 测试说明本地化的查询、创建、更新。希望把这部分能力提取到 litenvi-node，供多个消费项目复用，并迁移 ATB 现有用例。
痛点：当前模拟按 ATB 使用路径简化了协议，缺少必填字段校验、官方 links 和完整错误结构；空创建请求也能成功。测试通过不能证明请求与响应符合官方契约。
规格：以 Apple 官方文档和 OpenAPI 为依据，记录采用版本与核对日期；当前已核对版本为 4.6.1。范围覆盖 GET /v1/builds、GET /v1/builds/{id}/betaBuildLocalizations、POST /v1/betaBuildLocalizations、PATCH /v1/betaBuildLocalizations/{id}。核对过滤、分页、请求体、成功状态码、响应封装和错误格式；校验创建的 type、locale、build 关联及更新的 id/type 和允许更新属性。成功响应包含官方必需的 data、links，错误项按官方结构返回 status、code、title、detail。保留构建结果序列、状态切换、调用记录与资源状态观测，覆盖超时、服务异常、拒绝、暂不可见后恢复等情况。对未实现的官方参数和能力明确说明，不得静默忽略后返回看似完整的成功结果。ATB 使用提取后的公开测试接口，业务轮询、重试、说明转换和截断仍由 ATB 真实执行。补齐独立协议契约测试和消费端回归；所有测试使用 lite 环境，不访问真实 Apple 服务，不以模拟结果宣称真实联调成功。具体入口与适配层组织在分析阶段确定，本次仅登记需求。

## 验收标准

- [ ] （待补充）
