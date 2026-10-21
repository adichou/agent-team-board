# 设计 — REQ-20261021-001

## 装配

复用 @playwright/test 1.64.1、litenvi-node 0.1.0、现有 bootAtbEnvironment 与 createMemoryRoute。新增 board-fixture.mjs 创建独立 VM、浏览器上下文和内存项目，原样复制静态资源供真实 serveFile 响应；不提取或替换生产业务代码。仅将 utils.mjs 的 seedWebFiles 导出供复用；官网两例保持原逻辑。

每例独立准备初始状态和文档，模拟 HTTP 错误/等待均通过 injectFault；业务操作从页面按钮、表单、键盘、文件上传与选区进入，断言实际 DOM、请求、文件、Git 提交。UI 创建和删除仅影响 memfs。第二个项目使用库现有 worktree 能力准备独立文件世界，并以真实删除 API 清理复制的初始条目，不扩展 Mock 库或绕开未知调用审计。

使用 t.after 逆序关闭 context、browser、VM，核验 pageerror、桥接错误、未声明环境调用、挂起请求及监听状态。宿主网络使用库的 network-guard 封锁，浏览器所有请求通过内存路由承接，Service Worker 禁用。

## 用例分组

requirements-list、create、edit、detail、transitions、batch、policy、tasks、holds、resilience、associations 共 11 文件、93 例。已有 subcutaneous.test.mjs 自动发现全部子目录测试；加上官网两例预计 95 例。所有例子都有编号、场景、输入、预期、单号与生产方法关联，不用 API 级测试冒充 UI 操作覆盖。

## 发现与边界

- 正确预期下发现排序刷新和详情快照恢复两个生产缺陷，分别登记 BUG-20261021-001 / 002；本轮测试任务保留失败，不扩大为生产修复。
- cases/coverage 固定页签的结构化渲染仍在既有在途需求范围，本轮覆盖现有缺证据空态；隐藏模块不作为当前页面功能。
- Node 22.12.0 在多 VM/浏览器用例中出现 SIGSEGV（文件级失败，未计为通过）；最终使用 Node 24，完整记录最终运行数和退出码，不混入旧轮结果。
- 修改只发生在特性分支 codex/tdd-mock，按 AGENTS.md 的免锁例外实施。条目保持 submitted，不代替人工接受/计划/完成，不手工提交实现或推送。

## 测试先行与选型

先写列表用例并实跑，缺少 board-fixture.mjs 返回 ERR_MODULE_NOT_FOUND；随后实现环境装配。该红灯为装配失败，不冒充生产缺陷。之后逐组执行并修正装配与输入假设；缺陷复现保留红灯并登记。

复用既有 Playwright 和 litenvi-node 依赖，未新增第三方依赖或复制源码；已有依赖许可见 REQ-20261020-001/licenses.md。薄装配与初始世界为本项目约定，通用浏览器、HTTP、文件系统、Git 和时钟能力均复用既有库。
