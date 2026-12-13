# 测试用例 — REQ-20261213-002

## 用例统计

本单新增 2 条验收用例，分别对应 SPEC-01 和 SPEC-02。本单沿用 litenvi-node 1.1.0 的内存文件与虚拟终端夹具。

已有 REQ-20261211-010 的 SC-12（`scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs` 中的 `testPromptsPointToSplitSkillFiles`）覆盖普通 Node 项目通过依赖声明选 v2，以及未引入时选 v1。该用例的输入与预期均适用，原样保留。新增用例覆盖自身清单和相似 Swift 包名这两个输入。

验证命令为 `npm run lint` 和 `node --test scripts/tests/bin/agent/litenvi-self-project-req-20261213-002.test.mjs`。开发复验另运行 `node --test --test-name-pattern='SC-12' scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs`。页面复制入口和单项执行提示共用项目判定，本单通过 Agent 入口验证实际生成的提示词。没有新增页面控件或更改发布、导入导出、共享数据及定时任务。

## 具体用例

### SPEC-01 Node 项目根目录的 package.json 中 name 精确等于 litenvi-node 时，即使没有声明 litenvi 依赖，ATB 生成的分析与开发提示词也默认采用 v2，并指向 Node 技术栈指引。

#### 正常流程

##### SC-01 Node 库自身收到 v2 指引

在内存看板中放入无依赖、名称为 `litenvi-node` 的真实形状清单，项目目录另起名。经 Agent 生成开发提示词及领取分析；核对命令成功、两阶段均指向各自的 v2 技能与 Node 指引。

```code-ref-js
{"path":"scripts/tests/bin/agent/litenvi-self-project-req-20261213-002.test.mjs","method":"testNodeSelfUsesV2"}
```

### SPEC-02 Swift 项目根目录的 Package.swift 中 Package 的包名精确等于 litenvi-swift 时，即使没有声明 litenvi 依赖，ATB 也默认采用 v2 并指向 Swift 技术栈指引。仅有相似包名且没有引入 litenvi 依赖时，继续采用 v1。

#### 异常流程

##### SC-02 名称带相同前缀的 Swift 包仍用 v1

在内存看板中放入无依赖、包名为 `litenvi-swift-tools` 的 Swift 清单。经 Agent 生成开发提示词；核对命令成功且指向 v1 技能。

```code-ref-js
{"path":"scripts/tests/bin/agent/litenvi-self-project-req-20261213-002.test.mjs","method":"testSimilarNamesStayV1"}
```
