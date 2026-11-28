# REQ-20261126-004 ATB 测试改用 litenvi-node 的 lite-ai-agent

- 状态：submitted（待人工接受）
- 创建：2026-11-26T12:28:58.143Z

## 描述

ATB 的 CLI 和钩子测试共用 `scripts/tests/lib/mock-agent.mjs`。这个夹具同时承担 ATB 的脚本调用、项目数据装配和 Agent 宿主的工具调用调度。ATB 的 ZCode 与 Codex 钩子配置采用不同的命令声明方式，Codex 用例目前自己解析命令并启动守卫。

等 litenvi-node 提供 `litenvi-node/lite-ai-agent.mjs` 后，ATB 的现有用例通过该依赖运行模拟宿主的钩子流程。ATB 侧按需保留测试夹具，负责 `atb.mjs` 的参数、输出解析、插件根与看板数据装配。用例继续经虚拟子进程运行真实 CLI 和守卫脚本。

建议由一个 `lite-ai-agent` 提供共享的工具调用、钩子调度和执行结果，再按宿主协议接入适配器。适配器负责读取配置、映射工具名与输入载荷、启动钩子及解释其结果。首批按 ATB 已有的 ZCode 和 Codex 配置验证。Trae、Claude Code 等宿主等有具体用例后，再按对应协议扩展。

## 验收标准

- [ ] ATB 测试从 litenvi-node 导入 `lite-ai-agent.mjs`，由该依赖处理工具调用与钩子调度。ATB 侧测试夹具只保留自身的 CLI 包装和场景数据装配。
- [ ] ZCode 与 Codex 用例通过同一个工具调用入口读取各自的真实配置并运行真实守卫。拦截时返回守卫给出的原因，待执行操作不发生。允许时，已注册的工具操作生效。钩子启动失败或异常退出时，用例可识别执行错误。
- [ ] 现有使用 `mock-agent` 的 CLI 和钩子用例通过。CLI 测试仍能观察真实 `atb.mjs` 的退出结果、输出和数据变化，原有断言继续验证同样的行为。
