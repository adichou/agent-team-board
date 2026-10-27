# 实施方案与边界

本次只修改测试与工程单据。生产业务源码、页面定位符、运行器及依赖均未修改。

## 黑盒入口

沿用 `blackbox/utils.mjs`：Playwright 操作完整生产页面，前端经真实 HTTP 处理链调用生产服务器。litenvi-node 只隔离文件、Git、进程、时钟与 HTTP 传输，不调用 action 导出、不替换业务函数、不注入成功回包。

按业务放入 requirements、build、commands、tasks、setting、project。新增16个测试文件、104个页面场景；全部黑盒共28个文件、199个注册场景，包含复用的既有需求与官网设置回归。每例保留编号、输入、预期、归属与来源；写后以文件/Git/请求流水和刷新重读验证。

所有用例使用 process 后端（2026-10-26 全量收口）：litenvi-node 原生试点补齐了虚拟 Node 子进程（fork 独立进程世界执行真实入口源码，fs/Git 快照进出回流）、injectFault 移除函数（Promise<remove>，经 removeFault IPC）、git.isCommitted/committed() 观测与 git ls-files -- 沙盒命令；60 秒级浏览器超时用例（SC-CONFIRM-11）经 openBoard 的 timeoutMs 透传抬高 IPC 预算后在 process 下通过。Codex 面板通过生产支持的存量schema v1浏览快照恢复，不向页面内部状态写值。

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

## 2026-10-27 验证更新（run-20261027-460）

上述三个红灯的修复已由各自 Bug 单实施并存在于工作区（BUG-20261025-003 → scripts/web/build.js 点击接线；BUG-20261026-001/002 → scripts/web/actions/app.mjs，均未提交、归属各自单据），本单迁移用例的正确期望随之全部通过：

- **黑盒 199/199 全绿**：独立官方报告器实测（396s）与 npm test 套内执行各一次，total=199 passed=199 failed=0 skipped=0，exit 0；迁移完整性合同（377 场景）与原 action 迁移合同（13 文件 119 断言）在套内通过。日志见 runtime/dispatch/runs/run-20261027-460/blackbox.log、npm-test.log。
- **全量 452 文件 2 红，均为 HEAD（eefab17）既有、他单域、与本单改动无关**（干净 HEAD worktree 逐个复现证明；本单认领前工作区仅含上述他单修复与本单 5 个测试稳健性小改）：
  1. action-network-req-20261007-001.test.mjs：合同断言仍钉 action.test.mjs 旧内联 `'--require', networkGuard`，而装配已迁至 lib/test-case-spawn.mjs（BUG-20261024-001 提交 eefab17 重构）——已登记 BUG-20261027-003。
  2. bug-20260922-004.test.mjs S1：双服务夹具期望新进程启动即把遗留 running 任务标 interrupted，与 BUG-20261023-001 修复（1be307f）引入的属主存活核对语义冲突——归 BUG-20261027-001（确认任务重启标记）域对齐。
- **收口口径待人工决策**：本单验收第 7 条要求「黑盒及全量测试通过」；黑盒已全绿，全量红灯均在本单范围外。是否按「黑盒全绿 + 全量 450/452（2 红他单域既有）」report 收口，或待 BUG-20261027-003 / BUG-20261027-001 域修复后全量真绿再收口，已 `hold declare` 待人工裁定（REQ-20261011-007 流程）。report 未执行，覆盖率未声明。
