# Agent Team Board

[中文](./README.md) | [English](./README_en.md)

## Introduction

Agent Team Board (ATB) brings requirements, bugs, AI analysis and development, and version releases together in one local board: people plan and accept requirements, and start AI queues so AI agents automatically pick up items to analyze, develop, and commit to Git. All requirement documents are managed with Git, fully traceable end to end.

#### Who It Is For

Anyone doing real development with AI agents. The moment you find that work "chatted out with an agent" needs to become a formal process — requirements to file, to schedule, to accept, to trace, to release — that is when to use it. It suits independent developers and small teams alike; the projects it manages are not limited by language or domain, and the board itself relies only on local Node.js and Git, connects to no cloud services, and your data never leaves your machine.

The project is open source; questions, bug reports (Issues), code contributions (Pull Requests), and new feature suggestions are all welcome.

For first-time use, see the [Getting Started Guide](./GUIDE_en.md). To develop this product with agents, read [AGENTS.md](./AGENTS_en.md) first; to manage other projects with this product, read the [task management skill](./skills/agent-team-board/SKILL.md) first.

## Release Notes

The current version is 2.0.1, focused on straightening out the stretch from "In test" to release completion:

- **Merged means releasable**: items In test are marked "Merged" or "Not merged"; items whose code has been merged back to dev go straight into the release candidates, with no need to manually confirm each one as done.
- **Release means done**: once a version is released successfully, its items are automatically marked Done. To back out, use "Cancel merge" or "Cancel publish"; the system creates new rollback and duplicate items.
- **Two-step verification for npm publishing**: when your npm account has two-step verification enabled, you can complete web verification or enter a verification code in the board, and see npm's actual error message if verification fails.

The previous version, 2.0.0, made "AI analysis → AI development → wrap-up and merge back" more reliable: each item is developed in an isolated workspace, test cases are protected, tests run on a schedule, code review is available from item details, plus support for Apple TestFlight and App Store submission.

See the [Changelog](./CHANGELOG_en.md) for details.

## Getting Started

This project is built for Vibe Coding, so you need to install the plugin in each agent host to extend the agent's capabilities.

#### Install the Agent Plugin

This project is itself a plugin that can be loaded into agent hosts, providing filing and development commands such as `/req`, `/bug`, `/dev`, and `/board`, a task management skill, and a PreToolUse hook guard that blocks unauthorized writes. The plugin manifests for ZCode, Codex, and Claude Code are `.zcode-plugin/plugin.json`, `.codex-plugin/plugin.json`, and `.claude-plugin/plugin.json` respectively (slash commands are provided for ZCode and Claude Code; Codex uses the plugin through skills and hooks).

The CLI, the board, and the plugin files for the three hosts above are delivered in the same npm package: run `npm pack` in the release package directory to build the installable archive (`.tgz`), then run `npm install -g <path to the tgz>` to install; to uninstall, run `npm uninstall -g agent-team-board`. After installation, follow each host's plugin guide to enable the plugin from the npm package install location, and complete the hook trust step required by the host. Afterwards, `atb` works in any directory; run `atb init` in the root of a managed project to finish onboarding, and you can then use the commands above in agent sessions to file requirements, develop, and view the board.

#### Product Interface

![1790092127929](image/README/1790092127929_en.png)

The current version is used mainly through a browser. Run the following command in the root directory to open `http://127.0.0.1:8888`.

```bash
atb serve --open
```

One server can manage multiple local projects; add or switch projects in the board, and click "Initialize" for projects not yet onboarded. When you find an issue in a project you manage, use the "Feedback" button in the top bar to submit a requirement or bug to ATB; pasting or uploading screenshots is supported.

#### A Complete Collaboration Cycle

```mermaid
flowchart TB
    subgraph P1["① Requirement Creation"]
        A["Human: create requirement / bug<br/>fill in description · screenshots optional"]
    end

    subgraph P2["② Requirement Acceptance"]
        B["Human: accept, entering the Accepted queue"] --> C["AI analysis: paste the prompt into an agent session<br/>agents analyze in parallel, completing specs, notes, and test cases<br/>board items come with an interactive demo"]
    end

    subgraph P3["③ Requirement Planning"]
        E["Human: review the notes document and confirm"] --> F["Move into the Planned queue (item documents committed automatically)"]
        F --> G["Start AI development: paste the prompt into an agent session<br/>the main session dispatches subagents"]
    end

    subgraph P4["④ Requirement Development"]
        H["Agent: claim → develop in an isolated workspace<br/>test → implement → report"] --> I["System: auto-verify and merge back to dev"]
        I --> J["In test · marked Merged / Not merged<br/>self-test report visible in item details"]
        H -.->|"needs decision / merge back failed"| HOLD["Items awaiting human confirmation on the board"]
        HOLD -.->|"decisions supplied · work resumed"| H
    end

    subgraph P5["⑤ Version Release"]
        L["Human: create a version plan<br/>select merged items that are In test"] --> M["Selective merge: chosen commits are merged into main"]
        M --> N["Documentation: AI summary → human review<br/>→ AI translation → file-by-file review"]
        N --> O["Docs merged into main<br/>Release: after checks and confirmation, complete in order<br/>full test on main → push → mark Published → npm"]
        O --> P["Items of this version automatically marked Done"]
    end

    A --> B
    C --> E
    G --> H
    J --> L
```

## Documentation

[Getting Started Guide](./GUIDE_en.md) · [Changelog](./CHANGELOG_en.md) · [Features](./FEATURES_en.md) · [Design](./DESIGN_en.md) · [AGENTS.md](./AGENTS_en.md)

## License

This project is open source under the [MIT License](./LICENSE.md).
