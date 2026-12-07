# Agent Team Board（智能体团队看板）

[中文](./README.md) | [English](./README_en.md)

## 项目介绍

Agent Team Board（ATB，智能体团队看板）把需求、Bug、AI 分析与开发、版本发布放进同一个本地看板：人负责规划和验收需求，并启动 AI 队列让 AI 自动取单进行分析、开发和提交进 Git。所有的需求文档均使用 Git 进行管理，全程留痕、可追溯。

#### 谁适合用

任何用 AI Agent 做真实开发的人。当你发现「和 Agent 聊出来的活」需要变成正式流程——要登记需求、要排期、要验收、要留痕、要发版——就是用它的时候。它适合独立开发者，也适合小团队；被管理的项目不限语言与领域，看板本身只依赖本机的 Node.js 和 Git，不连云服务，数据不出你的机器。

项目开源，欢迎提问、报告缺陷（Issues）、提交代码（Pull Request）和新功能建议。

第一次使用请看[上手教程](./GUIDE.md)。使用 Agent 开发本产品，先读 [AGENTS.md](./AGENTS.md)；使用本产品管理其他项目，先读 [任务管理 skill](./skills/agent-team-board/SKILL.md)。

## 版本说明

当前版本号 2.0.0，重点让「AI 分析 → AI 开发 → 收口合回」这条链更可靠：

- **独立工作区**：每个开发中的条目在自己的代码工作区里改动，上报后自动验证并合回 dev，合不回时保留现场不丢改动。
- **用例受保护**：AI 不能靠改用例换取测试通过；规格与用例的对应、lint、红灯结果都由系统核对。
- **定时任务**：到点自动跑测试并做变异测试，无效用例自动提 Bug。
- **条目详情增强**：测试用例可直接运行，代码检视按提交逐笔展示变更。
- **Apple 内测与上架**：上架目标选为 App Store 后，支持推送 TestFlight 内测与上架检查。

详见[更新日志](./CHANGELOG.md)。

## 开始使用

本项目是为 Vibe Coding 而开发的，因此需要在各 Agent 中安装插件，以便扩展 Agent 的能力。

#### 安装 Agent 插件

本项目同时是一个可装入 Agent 宿主的插件，提供 `/req`、`/bug`、`/dev`、`/board` 等登记与开发命令、任务管理 skill，以及拦截越权写入的 PreToolUse 钩子守卫。ZCode、Codex 与 Claude Code 的插件清单分别为 `.zcode-plugin/plugin.json`、`.codex-plugin/plugin.json` 与 `.claude-plugin/plugin.json`（slash 命令为 ZCode 与 Claude Code 提供，Codex 经 skills 与钩子使用）。

CLI、看板与上述三个宿主的插件文件经同一个 npm 包交付：在发布包目录执行 `npm pack` 打出安装包（`.tgz`），再执行 `npm install -g <安装包路径>` 安装；卸载用 `npm uninstall -g agent-team-board`。安装后按各宿主的插件指引，从 npm 的包安装位置启用对应版本的插件，并完成宿主要求的钩子信任操作。之后在任意目录都能使用 `atb`，在被管理的项目根目录执行 `atb init` 即完成接入，随后就可以在 Agent 会话中用上述命令登记需求、开发与查看看板。

#### 产品界面

![1790092127929](image/README/1790092127929.png)

目前版本主要通过浏览器使用。在根目录下执行以下命令即可打开 `http://127.0.0.1:8888`。

```bash
atb serve --open
```

一个服务可管理多个本地项目；在看板中添加或切换项目，并为尚未接入的项目点击「初始化」。

#### 一次完整协作过程

```mermaid
flowchart TB
    subgraph P1["① 需求创建"]
        A["人：新建需求 / Bug<br/>填写描述 · 可附截图"]
    end

    subgraph P2["② 需求接受"]
        B["人：接受，进入已接收队列"] --> C["AI 分析：提示词贴入 Agent 会话<br/>Agent 并行分析，补齐规格、说明与测试用例<br/>界面条目附可交互演示"]
    end

    subgraph P3["③ 需求计划"]
        E["人：查看说明文档确认"] --> F["排入计划队列（条目文档自动提交）"]
        F --> G["启动 AI 开发：提示词贴入 Agent 会话<br/>主会话分派子代理处理"]
    end

    subgraph P4["④ 需求开发"]
        H["Agent：认领 → 在独立工作区里<br/>测试 → 实现 → 上报"] --> I["系统：自动验证并合回 dev"]
        I --> J["待测试 · 详情可看自测报告"]
        J --> K["人：测试后确认完成"]
        H -.->|"需决策 / 合回失败"| HOLD["看板待人工确认事项"]
        HOLD -.->|"补充决定 · 复工"| H
    end

    subgraph P5["⑤ 版本发布"]
        L["人：创建版本计划<br/>选择已完成条目与本版提交"] --> M["挑选合并：所选提交合入 main"]
        M --> N["文档编写：AI 总结 → 人工审核<br/>→ AI 翻译 → 逐文件审查"]
        N --> O["文档合并入 main<br/>发布：确认后标记版本已发布<br/>（不自动推送，远端发布由人工操作）"]
    end

    A --> B
    C --> E
    G --> H
    K --> L
```

## 文档

[上手教程](./GUIDE.md) · [更新日志](./CHANGELOG.md) · [功能说明](./FEATURES.md) · [设计文档](./DESIGN.md) · [AGENTS.md](./AGENTS.md)

## 开源协议

本项目基于 [MIT License](./LICENSE.md) 开源。
