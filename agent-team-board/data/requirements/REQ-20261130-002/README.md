# REQ-20261130-002 迁移 ATB Agent 测试至 lite-ai-agent 新宿主接口

- 状态：submitted（待人工接受）
- 创建：2026-11-30T03:42:28.076Z

## 描述

### 背景与痛点

litenvi-node 的 lite-ai-agent 已改为通过 initAdapter 创建独立宿主实例，再由实例提供 Codex 或 ZCode 的工具接口。createHost、getAdapter、dispatchToolCall、runHooks 等旧入口已移除。ATB 的 scripts/tests/lib/mock-agent.mjs 仍导入旧入口，需迁移以恢复相关测试，并让 Agent 发起的业务操作真正经过工具及 hooks 流程。

### 需求规格

1. 将 mock-agent 及所有相关调用方迁移至 initAdapter，hooks 配置在初始化时按宿主传入。Codex 使用 exec_command、write_stdin、apply_patch；ZCode 使用 Bash、Read、Write、Edit、apply_patch。不得恢复旧接口别名，或在 ATB 自行复制宿主工具执行实现。
2. 终端发起的 ATB 命令（包括条目 report、run receipt 等）通过宿主终端工具执行完整 CLI，内部自动触发 hooks。保留正确的项目目录、安装环境和参数转义；非零退出、标准输出/错误输出及会话轮询按对应宿主契约处理，不能继续绕过适配器直接 spawn 来模拟 Agent 行为。
3. 保留宿主差异：Codex exec_command 的工具参数是 cmd/workdir，hooks 中规范名为 Bash、输入使用 command；补丁接收字符串。ZCode Bash 使用 command，补丁接收 patch_text 对象。工具真实返回值与 ATB 测试 helper 的便捷返回值应明确区分，必要的适配集中在 helper 内。
4. 将原先仅运行守卫的 bash/execCommand/applyPatch 用例迁移为完整工具调用。执行前拦截时无业务副作用；放行时实际执行命令或补丁；执行后拒绝保留已发生的副作用。Shell 写文件不等同于直接调用 Write/Edit/apply_patch，不得通过更换工具入口减少原有守卫覆盖。
5. 文件用例遵循新接口的读取状态检查：覆盖或编辑现有文件前通过同一 ZCode 实例读取，外部改写后须重读。区分权限拒绝 HOOK_BLOCKED、文件工具自身失败、普通命令非零退出与 hook 装配故障，不把失败当作放行成功。
6. 分析阶段先盘点 mock-agent 消费方，在 test-cases.md 记录受影响用例、现有行为及修订依据，再调整可执行用例。保留正常、拒绝、错误、超时、取消以及会话隔离等适用分支；不放宽断言、跳过用例或修改 lint 来掩盖迁移问题。实际依赖以安装和锁文件为准，确认消费的是包含新接口的 litenvi-node。

### 验收要求

- ATB 不再导入或调用 lite-ai-agent 已移除的公开接口，模块加载正常。
- ZCode、Codex 的正常与拦截场景均通过真实 hooks 配置验证，命令和文件效果在 lite 内存世界中发生，不访问真实业务文件或外部服务。
- report/receipt 等 Agent 发起的业务用例通过适配器执行完整 CLI，能验证输出、退出结果和业务状态，不用预置业务结果代替执行。
- 放行补丁、读取后编辑、旧文本不匹配、过期读取、hook 拒绝、错误及 Codex 会话处理有明确可观察断言；原有工具入口的守卫覆盖不丢失。
- 按项目当前 litenvi 策略完成 lint 和全部受影响用例验证，记录测试结果、依赖版本及尚未支持能力。缺失能力先明确登记，不在 ATB 补造 lite-ai-agent 实现。

### 初步影响范围与边界

直接迁移点为 scripts/tests/lib/mock-agent.mjs；已发现 agent/hooks.test.mjs、agent/codex.test.mjs、agent/lite-ai-agent-req-20261126-004.test.mjs 及其他 helper 消费方，完整清单在分析阶段核实。仓库中匹配 mock-agent 导入或工厂使用的文件当前有 57 个，此数量仅为检索范围，不代表每个文件都必须修改。

本需求不新增 remoteCall、destroyAdapter 或其他远程工具，不扩展模型推理能力，不调整业务状态机；不涉及产品界面变更。此次仅登记需求，后续接受、计划、认领及实施按看板流程执行。


## 验收标准

- [ ] （待补充）
