# 实施方案与边界

本次只修改测试与工程单据。生产业务源码、页面定位符、运行器及依赖均未修改。

## 黑盒入口

沿用 `blackbox/utils.mjs`：Playwright 操作完整生产页面，前端经真实 HTTP 处理链调用生产服务器。litenvi-node 只隔离文件、Git、进程、时钟与 HTTP 传输，不调用 action 导出、不替换业务函数、不注入成功回包。

按业务放入 requirements、build、commands、tasks、setting、project。新增16个测试文件、104个页面场景；全部黑盒共28个文件、199个注册场景，包含复用的既有需求与官网设置回归。每例保留编号、输入、预期、归属与来源；写后以文件/Git/请求流水和刷新重读验证。

大多数用例使用 process 后端。命令执行依赖虚拟 Node 子进程；需要撤销持续故障的设置场景及真实60秒超时、需观察Git已入库标记的创建场景使用 VM。process 通信自身有10秒超时，不能用它验证浏览器60秒超时。Codex 面板通过生产支持的存量schema v1浏览快照恢复，不向页面内部状态写值。

## 原场景对应与保留

原87个文件、377个场景逐项登记在 `scripts/tests/lib/blackbox-migration-ledger.json`，可读版本见 [test-cases.md](./test-cases.md)。242个场景有页面黑盒对应；135个场景仅保留原测试。混合场景中可达部分迁移，内部输入/精确返回值继续保留原断言。用户已明确同意此处理方式。

完成替换的5个原文件已删除：create-requirement、create-accept、plan-refresh、reject-requirement、unplan-requirement。其他82个文件保持原始输入与断言，按完整文件SHA-256校验。web-actions/utils.mjs仍供共同环境装配与旧用例使用；保留目录不冒称黑盒目录。

保留依据包括：

- files、oncall、marketing、旧release模块被HIDDEN_VIEWS隐藏，深链回落需求；分隔条退役。
- 质量开关/MEIT没有由当前设置页渲染控件；结构化测试证据action没有接入当前抽屉渲染。
- 直接调用工厂、替换组件、写内存Map/seq/状态容器、非法类型/未知ID、精确Promise返回值与回调顺序，真实页面不提供对应输入。
- vendor/license、CSS、i18n及接线源码契约仍保留原测试；可见富Markdown、真实Mermaid与错误回退另有页面回归。
- 确认差异成功路径需要 `git ls-files -- <path>`，当前Mock未声明该命令；保留正确黑盒红灯与原差异/核验测试。

## 迁移完整性校验

新增统一根用例 `blackbox-migration-req-20261025-001.test.mjs`，只校验来源合同，不重复执行浏览器。它检查377项不重不漏、目标用例存在、业务目录匹配、保留原因、旧文件SHA-256、已替换文件实际删除，以及黑盒测试和公共方法未绕过页面或拦截路由伪造成功。

该JSON是受版本管理的测试范围合同，不是条目目录的执行/覆盖率过程输出。未新增单文件包装器，既有blackbox聚合器会自动发现新增文件。原action迁移合同已复测，119条原断言合同继续通过。

## 验证和已知阻塞

正确业务期望暴露的BUG-20261025-003（版本保存/AI应用误传MouseEvent）、BUG-20261026-001（初始化预检按钮文案未更新）与BUG-20261026-002（切换项目未重置设置上下文）保留为红灯。不修改业务代码、不跳过、不标todo、不调整期望迁就现状。完整实测结果另见 [test-report.md](./test-report.md)。

测试未全绿前不执行report、不宣称分支覆盖率100%、不代人工推进条目状态。本轮用户明确要求提交代码，按该要求记录Git提交及真实失败结果，不推送。
