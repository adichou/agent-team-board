# 设计 — REQ-20261031-006

## 背景

确认动作当前直接调用页面全局 AbortSignal.timeout，黑盒夹具通过 lite-browser 的 addInitScript 和 window 开关接管超时。用户要求改为显式模块门面，不能使用初始化脚本或覆盖全局 API。

## 接口与实现

- litenvi-node 新增浏览器可直接通过 ESM 加载的 lite-browser-timer.mjs，无 Node 或 Playwright 运行依赖。
- 默认导出包含 AbortSignal、mock、unmock、triggerSignalTimeout；同时提供同名导出。
- 默认走原生 API；mock 只接管门面的 timeout，返回真正的原生 AbortSignal。abort/any 和原型仍透传。
- gate 不缩放时间。triggerSignalTimeout 以 DOMException/TimeoutError 终止当前批次；回调中新建的信号保留给下一批。unmock 以 AbortError 清理未结束 gate，再恢复默认。
- 页面业务和测试通过同一个模块 URL 取得同一实例。Node 中调用 mock 不会改变浏览器里的实例。
- lite-browser 只负责浏览器生命周期，移除 addInitScript、setSignalMock、triggerSignalTimeout 旧入口。

## atb 接入实现

1. 确认动作显式导入 litenvi-node/lite-browser-timer.mjs 中的 AbortSignal，保留原有能力检测、请求超时文案和错误处理。
2. 页面添加 import map，将该唯一包子路径映射到固定的同源模块资源 URL；服务端只允许读取这一项依赖资源，不开放任意 node_modules 文件。
3. 测试装配中的源码读取范围覆盖该依赖资源，兼容 file: 软链接依赖；不复制库源码进 atb。
4. lite-board 在真实页面中 import 同一个资源 URL，调用 mock/unmock/triggerSignalTimeout；保留已有 fixture.environment.signals 业务用例契约。
5. 旧 View 沙箱的装载器明确把此依赖接至沙箱已有的 AbortSignal 环境边界，方式与既有 fetch 通道一致，保留完整 action 源码与全部原有断言。新增普通 ESM 页面测试直接验证真实门面。
6. 固定资源路由通过独立中间件包裹既有服务，只有 GET /vendor/litenvi-node/lite-browser-timer.mjs 被接管；其他请求继续走原路由。使用标准包解析定位源码，读取失败返回不含物理路径的 500，可恢复后重试。

## 测试边界

库测试通过真实页面加载模块和 fetch 观察信号，不调用 f_/pkg_ 方法；Node 公共接口用例验证模块上下文独立。atb 确认超时仍通过真实页面点击、超时反馈、按钮恢复、请求账本和重试验证。

新增资源中间件与页面控制夹具按完整模块插桩；旧 View 装载器按完整文件插桩，统计修改函数 toSandboxModule 及其回调。套件核验加载源码 SHA-256 与当前文件一致，并断言上述变更范围全部分支执行、函数无遗漏。既有零分支的源码排除目录助手增加依赖源码目录；确认 action 只增加导入，业务函数与 60 秒常量保持原样。全量测试另行执行并如实记录结果。

独立全量回归已完成：`npm test` 退出码 0，431 个测试文件失败 0，包含 199 个通过的浏览器黑盒用例。仓库原有 24 个迁移排除项保持明确列出，不计为通过。litenvi-node 的 24 个测试文件全部通过。

## 开源选型

复用当前项目已有的 Playwright 与原生 AbortController/AbortSignal；不增加依赖。此门面仅做原生 API 的转发、生命周期和 gate 控制，引入额外计时库的成本高于这些边界适配本身，因此自行实现最小门面。

## 风险与边界

- 浏览器不能直接解析裸包路径，必须通过正常 ESM URL/import map 加载。
- 浏览器导航产生新模块实例；测试需在导航之后启用 mock。
- Node 和页面是不同上下文；只在 Node 中开启 mock 不能控制页面。
- 撤销 mock 会中止未结束信号，错误类型是 AbortError，不追溯已结束的请求。
- 静态依赖资源只允许显式登记的模块，不能放宽现有任意文件路径边界。
- 人工已接受并移入计划，Agent 已认领；不代替人工确认完成。
- 旧 action 网络审计套件在当前迁移分支启动时被 Server.listen 防护阻断，发生于 action 装载之前；其原有执行限制须与本轮真实浏览器回归结果区分。
