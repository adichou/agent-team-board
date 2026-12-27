# Design Notes

[中文](./DESIGN.md) | [English](./DESIGN_en.md)

## User Pain Points

As large AI models grow ever more capable, more and more people are building products with AI agents. I am no exception. My daily drivers are Codex and Zcode.

But today's AI agents all share one common ailment: the mess of their chat session list design is a problem you immediately and deeply feel once you have more than 10 sessions.

At the end of the day, these agents are more like chat tools than product development tools.

Since the vendors aren't stepping up, I'll just do it myself.

## Design Philosophy

Standardizing product development comes down to getting three disciplines right: "requirements management", "release management", and "quality management".

Requirements management turns ideas into shippable code, and release management turns code into a distributable product. Quality management is the safety net under everything.

### Requirements Management

There are plenty of mature requirements management tools on the market, but they were all built for old-school programming. In today's world of Vibe Coding, requirements management needs AI agents to deliver a more efficient, more stable requirements development workflow—especially for a "one-person company".

#### Design Principles

- **Human in the loop**: People handle the decisions—accepting, planning, and sign-off—while AI agents handle the execution—analysis, development, testing, and reporting. The board is the only collaboration interface between the two sides, and state transitions are made by the system, not by verbal agreement.
- **Hard constraints over conventions**: The entry state machine is managed by the system (an agent's routine state operations are only claim and report), source code changes are protected by agent hook guards, and the development wrap-up is committed by the system from the entry's dedicated worktree and merged back into dev. Rules are not written into documents waiting for humans or AI to obey—they are written into the tooling and enforced.
- **Local-first**: One Node process plus one Git repository is all it takes to run—no external services, no account system. Data stays on your own machine, ready to back up, migrate, or audit at any time.
- **Simplicity above everything**: In the old-school programming era, parallel development across many branches was a hard choice that invited complexity. In the era of the one-person company, two branches are enough: a single dev branch develops requirements in order, and the main branch archives released versions.
- **Persistent memory**: Every requirement and bug entry is a document directory, every wrap-up is a Git commit, and every version is grounded in its commits. When something goes wrong, you can trace back layer by layer through entries, commits, and version plans. Just name an entry ID, and an agent can quickly recover its "memory"—whether in a brand-new session or across multiple collaborating agents.

#### Architecture

```mermaid
flowchart TB
    HUMAN["Human"]
    AGENT["Agent"]
    CMD["Collaboration rules<br/>commands · skills"]

    subgraph ENTRY["Entry layer"]
        WEB["Board UI<br/>scripts/web"]
        CLI["CLI<br/>scripts/atb.mjs"]
    end

    subgraph CORE["Service & business layer"]
        SRV["Local service scripts/server.mjs<br/>HTTP API · default 8888"]
        LIB["Business logic scripts/lib<br/>State machine · Git wrap-up · Release pipeline"]
    end

    subgraph STORE["Storage layer"]
        direction LR
        DATA[("agent-team-board/data<br/>Entry Markdown · managed in Git")]
        RT[("agent-team-board/runtime<br/>State · locks · ledgers · local only")]
    end

    GUARD["Guard<br/>hooks + scripts/state-guard.mjs<br/>Intercepts unauthorized writes"]

    HUMAN -->|"Accept · Plan · Sign-off"| WEB
    AGENT -->|"Claim · Implement · Report"| CLI
    CMD -.->|"Rule constraints"| AGENT
    WEB --> SRV
    CLI --> LIB
    SRV --> LIB
    LIB --> DATA
    LIB --> RT
    AGENT -.->|"Intercepts unauthorized writes"| GUARD
```

- **Entry layer**: The browser board (a native single-page application) and the CLI share the same service and data.
- **Service layer**: `scripts/server.mjs` implements a zero-dependency local service on Node's built-in http (default port 8888, adjustable via `ATB_PORT` / `ATB_HOST`), serving a JSON API and static assets.
- **Business layer**: `scripts/lib/` is split by domain—entries and the state machine (core), claim and automatic wrap-up (commit-store), the release pipeline (publish-flow), document summarization and translation (docs-summary / docs-translate), blocked-decision handling (hold-*), the command registry (cli-registry), and more.
- **Storage layer**: Entry documents live in `agent-team-board/data/` (managed in Git), while runtime state lives in `agent-team-board/runtime/` (local only). The former is the collaborative output of humans and agents; the latter is the state ledger the system runs on.
- **Cross-cutting guard**: Hooks route the agent host's write operations into `scripts/state-guard.mjs`, which intercepts unauthorized writes when no valid lock is held.

#### AI Collaboration Pipeline Design

Two parallel queues, both dispatched by "copying a prompt into an agent session"—the board never runs models directly; the prompt is the contract between the board and the agent session:

- **AI analysis**: For accepted entries, it completes the description document and acceptance criteria; when a UI is involved, it produces an interactive HTML demo. Once the results are confirmed, the entry can move into planning automatically (configurable; manual by default).
- **AI development**: For planned entries, the main session dispatches subagents per the prompt, each executing one entry through "claim → test-first → implement → report", with the wrap-up committed automatically.
- **Human intervention points** are unified as "pending manual confirmation": blocked declarations, doubtful attribution of automatic commits, and AI analysis confirmations all resume once the decision is supplied on the board.
- The global task view aggregates active tasks across projects; execution ledgers are kept on the local machine only.

Using prompts instead of an SDK or CLI to run models directly inside the board is a trade-off with several benefits:

1. It works with every agent, because not every agent offers a CLI or an SDK.
2. It does not violate the vendors' Coding Plan terms. Vendor agreements usually require Coding Plans to be used through the client, while SDKs must go through pay-as-you-go API billing. The two cost models are not in the same order of magnitude.
3. It does not waste the quota vendors give away. As everyone knows, using Zhipu models in the Zcode desktop client comes with an extra 50% quota. To promote their clients, vendors always offer better deals than API billing—and quota is the best deal of all. Just look at Tibo, known as the god of resets, and you will understand that in this world, "quota is king" is the law.

So I chose prompts, at the cost of a little repetitive copy-paste work.

#### Markdown + Git as the Storage Architecture

This product stores task data as Markdown files and manages them with Git, without introducing a database:

- **Humans and agents share one medium**. Agents natively read and write plain text; Markdown needs no drivers, connection strings, or query layers. Humans can view and edit it in any editor, and the AI session and the board see the very same data.
- **Version history and audit come for free**. Git naturally records who changed what and when; development wrap-ups commit automatically per entry, change attribution stays clear, and release documents and version plans can be verified against real commits.
- **Zero deployment, zero operations**. No service process to start, no schema to migrate, no separate backup strategy to maintain—`git clone` gets you all the data, and `atb rebuild` can even rebuild runtime state from Git history.
- **The diff is the review interface**. Every change to an entry document is readable, reviewable, and revertible; humans and agents alike can complete confirmation by reading the diff directly.
- **Data and code share one lifecycle**. Entry descriptions, designs, and reports ship with the repository; a new member gets the full context just by cloning it, with no dependence on a database instance living on some particular machine.

This trade-off also draws a boundary: Markdown + Git does not chase high-concurrency writes, complex queries, or massive data volumes—a task board does not need them. Runtime state that requires transactional guarantees (status, locks, settings, execution ledgers) is stored as JSON in `agent-team-board/runtime/`, kept local only and never committed to Git—"documents go into Git, runtime state stays local" is the core layering of this storage design.

## Release Management

The core of releasing a version is defining the scope, writing the documents, and locking the branch.

1. Define the scope, and you know what the documents should say.
2. Write the documents well, and you know how users will use your product.
3. Lock the branch, and the version stays stable.

Since 2.0.2, the release board is organized around **version number + stability**: a release plan only asks for the version number, with the scope taken automatically from all currently merged entries; when a version turns stable, a release-check requirement is created automatically, and the release actions are consolidated into a one-click 13-step action checklist.

```mermaid
flowchart LR
    A["Code merged back to dev<br/>entry automatically set to Merged"] --> B["Plan asks only the version number<br/>scope auto-taken from merged entries"]
    B --> C["Version turns stable<br/>release-check requirement auto-created"]
    C --> D["AI development: version number into dev<br/>release documents reviewed file by file"]
    D --> E["Human clicks Publish: 13-step checklist<br/>checks → tests → merge main → tag → push → published"]
    E --> F["Merged entries in scope auto-complete"]
```

**Scope is defined by merged facts, not by words**. What a version contains is determined by "which entries have their code merged back into dev", not by requirement descriptions, manual selection, or whatever happens to exist on the dev branch. Creating a version only asks for the version number, and the scope is taken automatically from all currently merged entries; the moment you click "Publish", the scope is frozen into the run record — entries merged afterwards do not belong to this version. The "Items" tab of an unpublished version reflects the automatic scope in real time, and a published version reads the frozen result.

**Stability drives the release check**. Stability is re-evaluated and persisted by the server as entry statuses change (the interface only reads the persisted result, with no dedicated polling; release-check requirements themselves never count as instability, avoiding a self-triggering loop): when a version turns from unstable to stable, the board automatically creates a release-check requirement (accepted on creation) for AI development to write the version number into dev in advance, review the release documents one by one, and record the conclusions. The version number therefore sits on dev before any release action, and publishing no longer writes it back — "writing the version number" is a prerequisite fact verified by checks, not a step inside the release.

**Publishing is a one-click 13-step action checklist**. Clicking "Publish" runs, in order: four checks (version number written into dev, dependency versions published to the package registry, version number consistent with the remote, dev clean), then full tests on dev (failing cases are auto-retried once), a local package on dev, merging dev into main, full tests on main, a local package on main, tagging, pushing dev / main and the tag, marking the version plan as published, and publishing to the release target (for NPM the board no longer uploads itself: it shows the upload command and waits for a manual terminal upload, closed out by "Query version"). Any failing step stops the run and keeps the later steps unexecuted; retries resume from the failed step, succeeded / skipped steps are never redone, and an interrupted run recovers from its records (the step that was running at interruption is marked failed) — the whole checklist is initiated by the single human action of clicking "Publish", and all remote actions run within that one initiation.

**Review the manifest diff before publishing**. The "Manifest diff" tab of a version plan takes main as the baseline and lists this release's changes in four groups — SKILLS files, config files, product docs, and public interface files; the grouping comes from the category entries under "Settings → Project directories": recognition rules come from the project's stack defaults, the "Public interface files" group reads the package.json bin entries by default, files the rules miss are added manually there and persist across versions, and code review reads the same categories. Before publishing, a human reviews every change in the manifest diff, or copies a prompt with one click for an AI to analyze — the manifest diff is the human gate in front of the release actions.

#### Technical Design

Release capabilities are carried by four components: stability evaluation and release-check creation live in `release-stability` (scope freezing via `i_mergedScope`, the release-check requirement template); the manifest diff lives in `release-inspect` (four-group diff against main); path categories live in `project-dirs-store` (the "Project directories" settings, shared by the manifest diff and code review); the one-click publish executor lives in `build-publish` (the 13 steps recorded step by step, commands executed through lite facades, stack-related steps taking their capabilities from the stack directory's `release-info` / `package-info`); run records and state live in `build-publish-store` (release runs, step statuses, the published scope frozen in `items.json`).

```mermaid
flowchart TB
    DEV[("dev<br/>wrap-up commits · version number written")] -->|"Stability evaluation"| RS["release-stability<br/>scope freeze · release-check requirement"]
    RS -->|"AI development: version number · document review"| BP["build-publish<br/>13-step action checklist"]
    BP -->|"Each step recorded"| STORE[("build-publish-store<br/>run records · items.json")]
    BP -->|"Merge · tag · push"| MAIN[("main<br/>Version archive")]
    RI["release-inspect manifest diff"] -.->|"Human review before publishing"| BP
```

- dev and main keep closed responsibilities: dev only takes in development and never releases; main only releases and never develops; merging, tagging, and pushing main exist on exactly one channel — the 13-step action checklist.
- Published versions are immutable: when the version plan is marked as published, the scope is frozen (items.json) and the published version is read-only; merged entries auto-complete at step 12, and an entry has exactly one path to completion: merge back to dev → included in a version → the release succeeds.

## Quality Management

Quality management is not an inspection performed right before a release; it is a constraint embedded at the entrance of every workflow. At its core is the TDD philosophy: tests first, test cases as the specification, and rules written into the tooling so they are enforced.

- **Tests first**: Every entry gets its tests written first and failing red, then passing green after implementation; test files are named after the entry ID (for example, bug-20260922-001.test.mjs), so every requirement or defect traces directly to its test cases.
- **Regression baseline**: Before delivery, the full npm test suite must pass; existing behavior is pinned down by test cases, and whether a change breaks past capabilities is answered by the full test run.
- **State machine as the safety net**: A correct process is itself quality. An agent's routine state operations are only claim and report; accepting and planning are human-only, while "Merged" is set automatically when code lands on dev and "Completed" when the release succeeds — neither has a human or agent entry point.
- **Guard interception**: PreToolUse hooks intercept direct writes to state files, source code changes without a lock, and non-compliant commits; the file-editing and Bash channels are held to the same standard—not self-discipline, but deterministic interception.
- **Protected paths**: the files the guard depends on (hook configs, lint rules, fixtures) live in the same repository as the code they guard, so an AI writing tests could loosen them along the way. That is why changes to files listed in `arch/protected-paths.json`, to `package.json`, or to ESLint config are not merged back automatically — a human reviews the diff first.
- **Attributable commits**: Commit subjects must carry the entry ID (validated by commit-store), wrap-ups are attributed against the changes in the entry's dedicated worktree, and every change traces back to its entry.

[Back to README](./README_en.md) · [Changelog](./CHANGELOG_en.md) · [Features](./FEATURES_en.md)
