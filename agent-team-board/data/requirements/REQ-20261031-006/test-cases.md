# 测试用例 — REQ-20261031-006

## litenvi-node 黑盒用例

1. 真实页面显式导入门面，原生 timeout、abort/any、instanceof 和构造错误保持一致；全局引用不被改写。
2. mock 幂等，缓存过的 timeout 门面函数受后续开关控制；gate 挂起，手动触发当前批次。
3. abort 回调中新建的信号不在同批被结束；再次 trigger 才中止它。
4. unmock 清理遗留 gate，之后 timeout 恢复真实计时；重复 unmock/空 trigger 不报错。
5. 真实 fetch 在 gate 触发后报告 TimeoutError；撤销后请求可以重试成功。
6. scale/非法配置拒绝；非法 timeout 参数的错误类型与原生浏览器对照。
7. 导航获得新模块实例，缺少 AbortSignal 的旧环境可检测能力并明确拒绝启用 mock。
8. Node 中开启门面 mock 不影响真实浏览器模块实例。

## atb 接入用例

1. 正常页面完整启动：显式依赖模块通过同源 ESM 资源加载，界面无模块解析错误，确认面板可打开。
2. 固定模块 URL 返回正确 JavaScript MIME；目录、未知模块和路径越界返回拒绝/404，不泄露其他依赖文件。
3. 保持挂起请求经 gate 超时，真实页面显示请求超时，按钮解除忙状态；请求账本只含业务实际请求。
4. gate 卸载后重试保持挂起成功，确认记录保持 waiting，说明正确落盘且重读无副作用。
5. 下一用例/导航不继承 mock，真实默认行为保留；页面全局 AbortSignal.timeout 不被替换。
6. 旧 View 环境正常加载新增包依赖，并执行既有接受交互断言；不得为通过测试缩短业务超时常量或替换 action 实现。旧 action 网络审计单独检查并如实记录其当前迁移限制。
7. 新增/修改 atb 函数的套件内分支覆盖 100%，含源码 SHA-256 一致性核验；npm test 全量通过。

## 自动化入口

- `node scripts/tests/browser-timer-req-20261031-006.test.mjs`：资源白名单、缺失/EIO/恢复、保持挂起真实请求超时及重试、导航隔离、旧 View 兼容与覆盖率自证。三个独立插桩会话分别核验两个新增完整模块与一个旧装载器的修改函数，均保留全部黑盒断言。
- `node --test scripts/tests/blackbox/tasks/confirms.test.mjs`：原有 11 个确认面板用例，超时用例改用显式门面。
- `npm test`：按当前仓库聚合入口运行全部已纳入的测试；迁移期间已有排除项不计为通过。
