# Agent Team Board

[中文](./README.md) | [English](./README_en.md)

## Project Introduction

Agent Team Board (ATB) brings requirements, bugs, AI analysis and development, and release management together in one local board: humans plan and accept requirements, then start an AI queue so agents automatically pick up items for analysis, development, and Git commits. All requirement documents are managed with Git, leaving a complete, traceable record of the whole process.

#### Who It's For

Anyone doing real development with AI agents. When you find that the work you shaped through conversation with an agent needs to become a formal process — registering requirements, scheduling, acceptance, record keeping, releasing — that's when this tool fits. It suits solo developers and small teams alike; the projects it manages can be in any language or domain. The board itself depends only on the local Node.js and Git on your machine, connects to no cloud service, and your data never leaves your machine.

The project is open source — questions, bug reports (Issues), code contributions (Pull Requests), and feature suggestions are all welcome.

For first-time use, see the [Getting Started guide](./GUIDE_en.md). If you use an agent to develop this product, read [AGENTS.md](./AGENTS_en.md) first; to use this product to manage other projects, start with the [task management skill](./skills/agent-team-board/SKILL.md).

## Version

The current version is 2.0.0. Its focus is making the "AI analysis → AI development → wrap-up and merge-back" chain more reliable:

- **Isolated workspaces**: each entry under development is changed in its own code workspace; after reporting, the system verifies the work and merges it back to dev automatically, and if the merge fails the scene is preserved so no changes are lost.
- **Protected test cases**: AI cannot get tests to pass by altering the cases; the correspondence between specs and cases, lint, and red-light results are all checked by the system.
- **Scheduled tasks**: tests and mutation testing run automatically on schedule, and invalid cases automatically raise bugs.
- **Enhanced entry details**: test cases can be run directly, and code review shows changes commit by commit.
- **Apple beta testing and App Store release**: once the release target is set to App Store, pushing TestFlight internal builds and App Store readiness checks are supported.

See the [Changelog](./CHANGELOG_en.md) for details.

## Getting Started

This project was built for Vibe Coding, so you need to install a plugin in each agent to extend the agent's capabilities.

#### Install the Agent Plugin

This project is also a plugin that can be loaded into an agent host, providing registration and development commands such as `/req`, `/bug`, `/dev`, and `/board`, a task management skill, and a PreToolUse hook guard that blocks unauthorized writes. The plugin manifests for ZCode, Codex, and Claude Code are `.zcode-plugin/plugin.json`, `.codex-plugin/plugin.json`, and `.claude-plugin/plugin.json` respectively (slash commands are provided for ZCode and Claude Code; on Codex it is used through skills and hooks).

The CLI, the board, and the plugin files for the three hosts above ship in a single npm package: run `npm pack` in the release package directory to build the installer (`.tgz`), then run `npm install -g <installer path>` to install it; uninstall with `npm uninstall -g agent-team-board`. After installing, follow each host's plugin guide to enable the matching version of the plugin from the npm package installation location, and complete any hook trust step the host requires. After that, `atb` is available from any directory; run `atb init` in the root of the project you want to manage to hook it up, and you can then register requirements, develop, and view the board from your agent sessions with the commands above.

#### Product Interface

![1790092127929](image/README/1790092127929_en.png)

The current version is used mainly through the browser. Run the following command from the repository root to open `http://127.0.0.1:8888`.

```bash
atb serve --open
```

A single server can manage multiple local projects; add or switch projects in the board, and click "Initialize" for projects that have not been hooked up yet.

#### A Complete Collaboration Cycle

```mermaid
flowchart TB
    subgraph P1["① Requirement Creation"]
        A["Human: create a requirement / bug<br/>fill in the description · optionally attach screenshots"]
    end

    subgraph P2["② Requirement Acceptance"]
        B["Human: accept; the item enters the accepted queue"] --> C["AI analysis: paste the prompt into the agent session<br/>agents analyze in parallel, completing the spec, notes, and test cases<br/>board items come with interactive demos"]
    end

    subgraph P3["③ Requirement Planning"]
        E["Human: review the notes document and confirm"] --> F["Move into the planned queue (entry documents are committed automatically)"]
        F --> G["Start AI development: paste the prompt into the agent session<br/>the main session dispatches subagents to handle the work"]
    end

    subgraph P4["④ Requirement Development"]
        H["Agent: claim → in an isolated workspace<br/>test → implement → report"] --> I["System: verify automatically and merge back to dev"]
        I --> J["Pending test · self-test report viewable in details"]
        J --> K["Human: test and confirm completion"]
        H -.->|"needs a decision / merge-back failed"| HOLD["Board: items pending manual confirmation"]
        HOLD -.->|"decision supplied · resume work"| H
    end

    subgraph P5["⑤ Release"]
        L["Human: create a version plan<br/>selecting completed entries and this release's commits"] --> M["Curated merge: the selected commits are merged into main"]
        M --> N["Documentation: AI summary → human review<br/>→ AI translation → per-file review"]
        N --> O["Docs merged into main<br/>Release: mark the version as released after confirmation<br/>(no automatic push; the remote release is done manually)"]
    end

    A --> B
    C --> E
    G --> H
    K --> L
```

## Documentation

[Getting Started guide](./GUIDE_en.md) · [Changelog](./CHANGELOG_en.md) · [Features](./FEATURES_en.md) · [Design](./DESIGN_en.md) · [AGENTS.md](./AGENTS_en.md)

## License

This project is open source under the [MIT License](./LICENSE.md).
