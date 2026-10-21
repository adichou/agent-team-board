# 方案 — REQ-20261021-005

openBrowserEnvironment 增加 resources（默认空数组）和可选同步 initialData。库生成初始化函数：按顺序复制全部 {source,target}，再执行用户 initialData。createEnvironment 接收该函数，并通过 buildMockEnvironment.initialData 或项目包装环境 seed 在原装配阶段执行。

环境返回后立即登记清理，再检查初始化是否执行。有资源或用户回调却未执行时拒绝，不在环境创建完成后通过只读 fs 视图补写，也不暴露运行期写入能力。没有初始化配置的旧零参数工厂仍兼容。

复制助手移入 playwright.mjs 为内部函数；createMemoryRoute 同样内部化。移除 files.mjs，公开入口仅 openBrowserEnvironment。通用复制测试改为资源参数测试，保留二进制、显式目标、错误路径与符号链接断言；路由测试从公开装配捕获浏览器协议安装，继续使用真实 VM HTTP 服务端，不替换路由业务。项目拒绝边界升级为真实浏览器从公开装配访问未知源，验证分派前拒绝及自动关闭。

ATB utils 只声明资源、业务 initialData 与环境工厂映射，删除直接复制调用；baord-data → utils 单向依赖保持不变。独立应用浏览器集成也使用同一资源参数。

先写资源配置与单入口测试，三项因旧接口忽略回调/仍导出底层助手而红；实现后通过。无新增依赖、生产业务改动或成功回包替换。

特性分支 codex/tdd-mock 按根 AGENTS.md 的免锁例外实施，条目保持 submitted；两个仓库不手工提交实现、不推送或发布。
