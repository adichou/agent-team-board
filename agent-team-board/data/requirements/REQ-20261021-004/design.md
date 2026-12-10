# 方案 — REQ-20261021-004

## 通用能力

- litenvi-node/playwright.mjs：openBrowserEnvironment({createEnvironment, browserType, origin, url, setup, launchOptions, contextOptions, resources, initialData}) 为唯一公开装配入口，environment.mjs 统一再导出；createMemoryRoute 与 copyDirectoryToMemory 为内部实现不单独导出（独立 files.mjs 已并入装配入口，配合 REQ-20261021-003 的公共数据拆分）。不导入 Playwright，不包含 ATB 路径和选择器。
- 资源复制经 resources 显式声明 {source, target}：宿主文件只在装配期复制，源支持路径或 file URL，内存目标必须为绝对路径；通过 Node 标准库读 Buffer，保留二进制，递归复制普通目录；非普通条目拒绝。全部资源复制完成后执行调用方 initialData(fs)；createEnvironment 接收组合好的初始化回调，工厂未执行回调时报错并清理已返回的环境，防静默缺资源。
- 通用 fixture 返回 environment、browser、context、page、dispose 和 requests(method,path)。createEnvironment 在内部执行，适配器对资源所有权明确，启动失败同样收口。

## 生命周期与边界

顺序为创建环境 → setup → launch → context → 安装路由与页面异常监听 → page.goto。setup 由项目注入，保留原有 Git 准备和 HTTP 故障注入时序。浏览器默认无头，可通过 launchOptions 覆盖；Service Worker 强制 block。上下文监听所有页面，包含弹窗。

清理逆序尝试所有关闭动作，失败不阻断后续动作；页面、路由和关闭异常汇总成 AggregateError，原始启动异常保留。dispose 复用同一 Promise，支持重复或并发调用。环境 dispose 已检查未声明调用和监听关闭，项目不再重复检查；适配器增加残留请求检查。

ATB utils 仅组合 bootAtbEnvironment、静态资源路径、project 查询、故障初始化与 #reqView 就绪检查，注册 t.after(dispose)。其余业务操作、目录与状态读取留在 ATB；baord-data 角色与依赖方向不变。

## 测试与选型

先写库文件复制/适配器测试，首次因模块不存在报红；实现后库 6 个测试文件全通过。再写 ATB 项目接入合同，因尚未导入通用模块而红；更新项目后通过。协议替身只用于模拟浏览器边界故障；HTTP 回包来自完整 VM 示例服务器，真实浏览器集成与原有 95 个业务用例另行验证。

复用 Node 标准库、现有 memfs 与消费者自己的 Playwright，不增加 npm 依赖、复制开源库源码或改业务生产代码。两个工作区均未提交实现或推送；ATB 在 codex/tdd-mock 按特性分支例外实施，条目保持 submitted。

## 批量复核记录（zcode-batch-110-7，run-20261022-437）

领取时实现已在两个工作区就绪（此前会话完成但未认领上报）。本轮认领后统一在 node@24 下复核：库全量 6 个测试文件全通过；SC-LITENVI-01/02、SC-BRIDGE-01、SC-DATA 3 例全部通过；业务黑盒聚合 95/95 通过（78.66s）。文档口径同步最终实现（files.mjs 并入装配入口）。环境备注：宿主默认 node v22 下库内 POST 正文路由用例会因既有内存传输层行为差异报 aborted，node@24 全绿，属既有环境差异非本轮引入，项目测试统一走 node@24。
