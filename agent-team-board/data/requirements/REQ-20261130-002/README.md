# REQ-20261130-002 迁移 ATB Agent 测试至 lite-ai-agent 新宿主接口

- 状态：submitted（待人工接受）
- 创建：2026-11-30T03:42:28.076Z

> 阅读提示：本条目在 2026-11-30 被开发交回分析一次（开发把既有用例的修订稿交回，请分析确认；开发记录为 38 例，本轮按差异清点为 42 例）。本轮分析逐条核对了这些修订，并对照上游源码核实了宿主接口，结论写在 [test-cases.md](./test-cases.md) 和 [design.md](./design.md)。规格条目保留用户登记时的原文，本轮只补了三样东西：规格的维度编号（SPEC-01 至 SPEC-06）、开头的名词解释、文末的「待人工确认」。
>
> 本单不涉及界面。用户登记时已写明「不涉及产品界面变更」，迁移只改变测试代码怎样调用宿主工具，所以没有 ui-demo.html。

## 背景

litenvi-node 的 lite-ai-agent 已改为通过 initAdapter 创建独立宿主实例，再由实例提供 Codex 或 ZCode 的工具接口。createHost、getAdapter、dispatchToolCall、runHooks 等旧入口已移除。

几个名词的解释，方便不熟悉这块的读者：

- **宿主**：AI Agent 运行所在的应用，这里是 ZCode 或 Codex。Agent 读写文件、执行命令都要调用宿主提供的「工具」，例如 ZCode 的 Bash、Write、Edit，Codex 的 exec_command、apply_patch。
- **钩子（hooks）**：宿主在工具执行前后自动运行的脚本。ATB 发布的钩子配置（`hooks/hooks.json`、`hooks/codex.json`）会在工具调用前启动守卫 `scripts/state-guard.mjs`，由守卫决定放行还是拦截，例如拦截 Agent 直写条目状态文件、拦截流程外的裸 `git commit`。
- **lite-ai-agent**：litenvi-node 里模拟宿主工具与钩子的模块。`initAdapter` 每调用一次得到一个独立的宿主实例，钩子配置在创建实例时传入。
- **mock Agent**：ATB 测试共用的装配 `scripts/tests/lib/mock-agent.mjs`。它提供两种用法：「命令行边界」让测试像 Agent 一样执行完整的 `atb` 命令；「工具调用边界」让测试像 Agent 一样调用 Write、Edit、Bash、补丁等工具。

## 痛点

ATB 的 scripts/tests/lib/mock-agent.mjs 仍导入旧入口，需迁移以恢复相关测试，并让 Agent 发起的业务操作真正经过工具及 hooks 流程。

以下是分析对照代码核实过的现状，说明痛点具体表现在哪里：

- 迁移前，装配导入的 `createHost`、`getAdapter` 在已安装的 litenvi-node 里已经不存在（该模块现在只导出 `initAdapter`），装配一加载就报错，导入它的测试文件在用例注册之前整体失败。
- 迁移前，命令行边界直接启动 `atb` 命令，不经过宿主工具，也就不经过钩子。所以测试里让「模拟 Agent」执行人工专属操作（接受、置计划、确认完成等）不会被守卫拦下。这与真实环境不一致：真实环境里 Agent 的这类命令会被守卫拦截。

## 规格

每条规格要改善的痛点和对应的验收用例如下。用例编号在 test-cases.md 里逐例说明。

| 维度 | 规格（原文见下） | 要改善什么 | 验收用例 |
| --- | --- | --- | --- |
| SPEC-01 | 第 1 条：装配与调用方迁移到 initAdapter | 装配能加载，测试恢复运行 | SC-18、加载护栏 ATB-AGENT-01 |
| SPEC-02 | 第 2 条：Agent 命令经宿主终端工具执行 | Agent 的命令自动经过钩子，与真实环境一致 | SC-02、SC-03、SC-04、SC-05、SC-12、SC-15 |
| SPEC-03 | 第 3 条：保留宿主差异 | 两种宿主各按自己的契约调用，不被抹平 | SC-11、SC-16、SC-19 |
| SPEC-04 | 第 4 条：只跑守卫的用例迁为完整工具调用 | 守卫覆盖不丢失，放行的操作真实执行 | SC-09、SC-10、SC-13、SC-20 |
| SPEC-05 | 第 5 条：读取状态检查，区分各类失败 | 失败不被误当成放行 | SC-06、SC-07、SC-08、SC-14、SC-17 |
| SPEC-06 | 第 6 条：盘点消费方、记录受影响用例并修订 | 既有用例的修订有据可查 | 见 test-cases.md「用例影响与变更」 |

### 正常流程

**SPEC-01** 将 mock-agent 及所有相关调用方迁移至 initAdapter，hooks 配置在初始化时按宿主传入。Codex 使用 exec_command、write_stdin、apply_patch；ZCode 使用 Bash、Read、Write、Edit、apply_patch。不得恢复旧接口别名，或在 ATB 自行复制宿主工具执行实现。

**SPEC-02** 终端发起的 ATB 命令（包括条目 report、run receipt 等）通过宿主终端工具执行完整 CLI，内部自动触发 hooks。保留正确的项目目录、安装环境和参数转义；非零退出、标准输出/错误输出及会话轮询按对应宿主契约处理，不能继续绕过适配器直接 spawn 来模拟 Agent 行为。

**SPEC-03** 保留宿主差异：Codex exec_command 的工具参数是 cmd/workdir，hooks 中规范名为 Bash、输入使用 command；补丁接收字符串。ZCode Bash 使用 command，补丁接收 patch_text 对象。工具真实返回值与 ATB 测试 helper 的便捷返回值应明确区分，必要的适配集中在 helper 内。

**SPEC-04** 将原先仅运行守卫的 bash/execCommand/applyPatch 用例迁移为完整工具调用。执行前拦截时无业务副作用；放行时实际执行命令或补丁；执行后拒绝保留已发生的副作用。Shell 写文件不等同于直接调用 Write/Edit/apply_patch，不得通过更换工具入口减少原有守卫覆盖。

### 异常流程

**SPEC-05** 文件用例遵循新接口的读取状态检查：覆盖或编辑现有文件前通过同一 ZCode 实例读取，外部改写后须重读。区分权限拒绝 HOOK_BLOCKED、文件工具自身失败、普通命令非零退出与 hook 装配故障，不把失败当作放行成功。

**SPEC-06** 分析阶段先盘点 mock-agent 消费方，在 test-cases.md 记录受影响用例、现有行为及修订依据，再调整可执行用例。保留正常、拒绝、错误、超时、取消以及会话隔离等适用分支；不放宽断言、跳过用例或修改 lint 来掩盖迁移问题。实际依赖以安装和锁文件为准，确认消费的是包含新接口的 litenvi-node。

### 初步影响范围与边界

直接迁移点为 scripts/tests/lib/mock-agent.mjs；已发现 agent/hooks.test.mjs、agent/codex.test.mjs、agent/lite-ai-agent-req-20261126-004.test.mjs 及其他 helper 消费方，完整清单在分析阶段核实。仓库中匹配 mock-agent 导入或工厂使用的文件当前有 57 个，此数量仅为检索范围，不代表每个文件都必须修改。

本轮核实：实际导入该装配的既有测试文件是 56 个，加上本单新增的 1 个共 57 个。其中大部分只用命令行边界，返回形状不变，不需要改动；需要修订的既有用例逐项列在 test-cases.md。

本需求不新增 remoteCall、destroyAdapter 或其他远程工具，不扩展模型推理能力，不调整业务状态机；不涉及产品界面变更。此次仅登记需求，后续接受、计划、认领及实施按看板流程执行。

### 界面设计

不涉及界面。本单只改变测试装配怎样调用宿主工具，看板页面、命令行输出和界面文案都不变。

#### 界面展示

本次迁移只改变 Agent 测试如何调用宿主工具，不涉及界面改动。按项目规则，人工明确「不涉及界面」的条目不建 ui-demo.html。

### 验收条件

- [ ] ATB 不再导入或调用 lite-ai-agent 已移除的公开接口，模块加载正常。（对应：加载护栏 ATB-AGENT-01）
- [ ] ZCode、Codex 的正常与拦截场景均通过真实 hooks 配置验证，命令和文件效果在 lite 内存世界中发生，不访问真实业务文件或外部服务。（对应：SC-02、SC-03、SC-06、SC-07、SC-10、SC-11、SC-20）
- [ ] report/receipt 等 Agent 发起的业务用例通过适配器执行完整 CLI，能验证输出、退出结果和业务状态，不用预置业务结果代替执行。（对应：SC-04；`run receipt` 由既有消费方用例经命令行边界覆盖，见 test-cases.md）
- [ ] 放行补丁、读取后编辑、旧文本不匹配、过期读取、hook 拒绝、错误及 Codex 会话处理有明确可观察断言；原有工具入口的守卫覆盖不丢失。（对应：SC-08、SC-09、SC-10、SC-11、SC-13、SC-16、SC-20）
- [ ] 按项目当前 litenvi 策略完成 lint 和全部受影响用例验证，记录测试结果、依赖版本及尚未支持能力。缺失能力先明确登记，不在 ATB 补造 lite-ai-agent 实现。（对应：test-cases.md「运行命令与结果」「未覆盖范围」）

## 待人工确认

下面两点不是规格缺陷，分析无法自行决定，需要人在合并或发布前处理：

1. **本单依赖的两个上游改动都还没提交。** 已安装的 litenvi-node 是指向本地 `../litenvi-node` 仓库的链接，`initAdapter` 只存在于该仓库未提交的改动里；本机的 `atb-eslint-plugin` 里「识别宿主终端工具」的规则增强也尚未提交。本机可以开发和测试，但别的机器按版本号 0.1.0 装到的是旧接口，加载装配会失败。合并或发布前需要先在两个上游仓库提交并发版，再按 package.json 里的依赖写法登记切换到正式版本。
2. **迁移后仍有 35 例既有用例失败，分析判断与本单无关。** 原因分布见 test-cases.md「运行命令与结果」。开发阶段对其中「用例保护检查拦下上报」的一类做过对照实验：换回迁移前的直连方式仍被拦。其余几类从错误信息看是样本测试文件没通过 lint、界面文案与期望不一致，都不经过本单改动的那部分装配。迁移前这些文件整体加载失败，所以没有迁移前的通过基线可比；是否接受这 35 例失败与本单无关，由人确认。
