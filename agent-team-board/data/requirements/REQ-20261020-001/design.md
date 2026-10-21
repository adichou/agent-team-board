# 设计 — REQ-20261020-001

## 方案

- `scripts/tests/subcutaneous.test.mjs` 自动发现 `subcutaneous/*.test.mjs`，通过 Node 测试运行器串行执行并传递失败退出码；现有 npm test 自动纳入。
- 每个业务用例启动独立 Playwright 无头 Chromium、浏览器上下文和 litenvi-node 服务环境。真实 index.html、经典脚本和模块完整加载，不抽取源码、不调用隐藏业务入口。
- 可通过 ATB_BROWSER_CHANNEL=chrome 选择本机 Chrome；未设置时使用 Playwright 配套 Chromium。两者始终 headless:true。本轮下载配套 Chromium 速度过慢，验证改用本机 Chrome，未绕过浏览器或使用 DOM 替身。
- 静态资源仅在装配期按原路径复制至 memfs，由生产 serveFile 响应。context.route 将同源请求转给 environment.http.request，响应状态、响应头和正文来自生产服务端；错误留痕并 abort，禁止真实网络回退。
- 沿用既有 bootAtbEnvironment 的项目播种和 network-guard。Playwright 使用管道控制浏览器，不建立 HTTP 服务；禁用 Service Worker，避免绕过请求拦截。
- 官网配置种在内存家目录；旧、新官网目录各有内存 `.git/refs/heads/main`，由生产 validateRepo 调用库的 Git 替身校验。
- 用例通过真实按钮和表单执行。SC-HOMEPAGE-01 断言初始配置展示及零写入；SC-HOMEPAGE-02 断言原始请求、生产归一、文件持久化和刷新重新读取，保留其他项目映射和上架目标。
- 使用测试生命周期钩子逆序关闭浏览器上下文、浏览器和 VM，并断言无 pageerror、桥接错误、未声明环境调用和悬挂请求。

## 开源选型

以 npm devDependency 引入 @playwright/test，复用其浏览器驱动与可重试 DOM 断言；沿用 litenvi-node、memfs 和 FakeTimers。许可记录见 licenses.md。

## 风险与边界

- 本轮不修改生产逻辑或 litenvi-node 源码；Git 为有限命令模拟，不证明真实 Git 完整语义。
- 本轮两个成功场景不需要推进 VM 虚拟时间；真实浏览器仍使用自己的时钟。后续延迟或超时场景必须显式协调两侧时钟。
- HTTP 桥接沿用库现有文本/JSON 传输能力，本轮未覆盖二进制上传下载、WebSocket 和响应头安全边界。
- 特性分支 codex/tdd-mock 按 AGENTS.md 的 REQ-20261008-001 例外实施；条目状态仍为 submitted，不代替人工接受、计划或完成，不手工提交代码或推送。

## 红灯

先新增两个业务用例与聚合入口，执行 `node scripts/tests/subcutaneous.test.mjs` 返回 exit=1：缺少 subcutaneous/utils.mjs 请求桥接装配。随后实现桥接并执行真实浏览器验证。
