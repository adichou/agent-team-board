# 设计 — REQ-20261022-001

首批迁移官网仓库配置的初始化查看、修改保存两个 Blackbox 用例。需求页面与 action 测试保留 VM 后端；此试点不代表完成整个测试体系迁移。

浏览器进程保持真实时钟，通过 Playwright 路由把请求传到独立业务子进程。每个用例一个进程，完整 ESM 依赖图从空缓存加载，避免 restoreAll 与入口查询参数无法清理传递依赖的问题。子进程内部通过 Node mock.module 装配系统模块替身，复用既有 memfs、Git、HTTP 与 Sinon FakeTimers。没有改用 Node MockTimers。

通用库 environment.mjs 统一导出 buildProcessEnvironment；项目 web-actions/utils 只装配项目入口和初始数据，blackbox/utils 选择后端，setting/setting_util 默认使用 process。试点 HTTP 仍由真实 server.mjs 与真实配置 store 处理，没有把成功响应写死在浏览器路由中。

IPC 负责请求、故障注入、推进时钟、刷新观测与清理；普通文件内容增量同步到父进程的只读视图。初始化的写通道仍是 initialData，业务启动后的写入来自生产业务。快照不传递权限、符号链接和时间戳；Promise 闸门、运行期 Git 准备、sideEntries、虚拟 Node CLI 和 failWrite 仍由 VM 后端承担。

原生模块 Mock 的 CJS 桥会向 defaultExport 定义命名导出，所以 node:process 替身必须使用独立对象作为代理目标，不能代理真实 process。测试覆盖导入 node:process 后的实际请求与清理，防止破坏 IPC 事件表。模块白名单与 getBuiltinModule 拒绝记账不能替代安全沙箱。

覆盖率用 Node 22.12 可用的异步 module.register/load 钩子接入既有 Istanbul 引擎，不依赖 Node 24 registerHooks。变更文件逐字节 SHA-256 绑定。分支归属最内层函数：新文件全部函数纳入；既有文件纳入相对固定改前 Git 基线发生变化的函数，不把未修改的内嵌 Git/VM 函数算作本单函数。套件内断言覆盖率并使用退出码判断；调试探针只放系统临时目录。

全量验证同时恢复聚合器对不完整统计的英文 stderr 诊断，修复既有汇总合同失败；该新增顶层条件单独工具自证 2/2 分支。

## 2026-10-23 恢复核验

BUG-20261022-001 的挂起解除后，本单正常 claim 成功。恢复时未重新迁移或覆盖此前代码；完整生产 HTTP 读写、官网设置浏览器 2/2、litenvi-node 的 11 个合同文件与覆盖率自证 138/138 均再次通过。项目全量使用本机默认 Node 22.12.0 复验：444 个文件最终失败 0，退出码 0，Blackbox 95/95。旧 action 套件与端口分配合同各经聚合器内建的一次重试后通过，保留首败事实；旧 Node 24 探针合同在 Node 22 按能力明确跳过，不计作已验证。本单覆盖率自证使用异步加载钩子，仍实际执行并通过。

主仓库的本单实现已包含在人工补交 `04fb487ad5ff0e5c0b91b069f696a37f5ff6c1dc` 中，该提交登记在 BUG-20261022-001 下。本单收口只提交本单剩余文档，不重复提交已入库源码、不纳入认领前其他条目的脏文件。litenvi-node 为独立 Git 仓库，其工作区与本仓库的自动收口范围分别核验；不把主仓库 doc 提交描述为通用库已提交。
