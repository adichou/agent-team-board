# Getting Started

[中文](./GUIDE.md) | [English](./GUIDE_en.md)

This tutorial walks you through one full collaboration cycle in 10 minutes: install Agent Team Board (ATB for short) → register your first requirement → let AI analyze and develop → accept the result → cut a release. Every step tells you what to do, which commands to run, and what you will see.

You will need: Node.js and Git installed locally, plus a project that is already being developed with an AI Agent (such as ZCode, Codex, or Claude Code).

## Installation

### 1. Install the CLI and the plugin

ATB's command line, board, and the plugin files for each host all live in the same npm package. Run the following in the release package directory:

```bash
npm pack
npm install -g agent-team-board-<version>.tgz
```

Once installed, the `atb` command is available directly in your terminal. Confirm with:

```bash
atb help
```

It prints the command list (`init`, `new`, `claim`, `report`, `serve`, etc.). To uninstall, use `npm uninstall -g agent-team-board`.

### 2. Enable the plugin in your Agent host

Following the plugin instructions for your Agent host (ZCode, Codex, or Claude Code), enable the ATB plugin from the npm package install location, and complete the hook trust step your host requires. Once enabled, commands such as `/req`, `/bug`, `/dev`, and `/board` appear in ZCode and Claude Code; Codex uses ATB through a skill and hooks. This hook blocks unauthorized Agent writes (for example, changing source code without a claim) — it is what allows the rest of the flow to hold the rules.

### 3. Connect your project to the board

Go to the root directory of the project you want to manage and run:

```bash
atb init
```

You will see `✓ Board data directory initialized: …`, and the project gains a new `agent-team-board/` directory: `data/` holds the requirement and bug documents (committed to Git), while `runtime/` holds status and runtime data (kept on your machine only).

### 4. Start the board

```bash
atb serve --open
```

Your browser opens `http://127.0.0.1:8888`, with the "Requirements", "Releases", "Tasks", "Commands", and "Settings" modules along the top. One server can manage multiple projects: add or switch projects in the top-bar project selector; for a project not yet connected, just click "Initialize".

## First Use

The following example uses a requirement: "Add a remember-me option to the login page".

### 1. Register the requirement

In the "Requirements" module in the browser, click "+ New". The panel shows the target project; fill in the title and description, then click "Create". You can also run this in the terminal:

```bash
atb new req "Add a remember-me option to the login page"
```

You will see `✓ Created REQ-…: Add a remember-me option to the login page (status submitted)`, and the requirement appears in the "Pending Acceptance" list.

Registering a bug works the same way, with the `/bug` command or `atb new bug "<title>"`.

### 2. Accept and let AI analyze

Open the requirement in the requirement list, confirm you want it done, and click "Accept". The item moves to "Accepted".

Back in the requirement list, click the "▶ AI Analyze" button, and the board copies a dispatch prompt to your clipboard. Paste it into the project's Agent session and send it. The Agent picks up the accepted item and fills in the requirement description, an item-by-item numbered specification, and test cases; when a UI is involved, it also attaches an interactive demo.

You can follow the analysis progress in the "Tasks" module. Once the analysis finishes, open the item detail: the tabs sit above the title, the "Description" holds the completed documents, and anything still awaiting your confirmation is highlighted. The basic info shows the latest test case run — red test cases during the analysis stage are normal and mean "the expected behavior is not implemented yet".

If the Agent has questions it is unsure about, the item moves to "Pending Manual Confirmation (Analysis)". Open it in the "Tasks" module, click "Copy Questions & Context" to discuss them elsewhere, and once you have decided, answer each question in the panel — the analysis then continues.

### 3. Move to planned and let AI develop

Once the description and test cases look good, click "Move to Planned" in the detail view. The item enters "Planned", and the system commits the item documents to Git at the same time.

Click the "▶ AI Develop" button on the requirement page and, as before, paste the copied prompt into the Agent session. The Agent claims the item, and the system checks out a separate copy of the code for this job (an isolated workspace at `<project-dir>-worktrees/<item-ID>/`), where the Agent writes tests first, then changes the implementation, and finally reports back.

A few things worth knowing about this step:

- **Your main directory stays clean**: all changes live in the workspace, and the board directory is untouched until they are merged back. To preview in-flight content early, click "Switch to Workspace" in the detail view.
- **Merge-back happens automatically**: after the Agent reports, the system first re-runs the related test cases, then merges this item's changes back into dev, re-verifies, and writes the results into the "Self-Test Report" in the item detail.
- **Test cases are protected**: if the Agent modified or deleted confirmed test cases when reporting, it gets blocked; a mismatch between the spec and the cases is sent back as well.
- **It stops when it needs you**: when a decision is required, the item enters the pending-manual-confirmation area and resumes once you have answered; if a merge-back fails, the scene is preserved and no changes are lost.

When development finishes, the item enters "Ready for Testing".

### 4. Acceptance

Open the detail of an item that is ready for testing and review, in order:

1. **Self-Test Report**: the Agent's self-test results and the verification before and after merge-back.
2. **Test Cases**: cases are shown as cards; click "Run" on a single case or "Run All", and results appear right next to the cards.
3. **Code Review**: click "Code Review" in the basic info to generate a report showing coverage, the source of uncovered lines, and per-commit listings of test, doc, and config changes.

If you think a test case itself is wrong, click "Return to Accepted (Back to Analysis)" to send the item for re-analysis. When acceptance passes, mark the item as "Done".

## Common Tasks

### Configure scheduled testing

Open the "Scheduled Tasks" tab in the "Tasks" module and click "New Scheduled Task", then enter a cron expression (five fields: "minute hour day-of-month month day-of-week"; for example, `30 2 * * *` means 02:30 every day). Once saved, when the time comes and the project is idle, the board runs `npm test` in the background: failing cases are re-run automatically, and bugs are filed automatically for those that still fail. It also runs mutation testing to find ineffective cases that "pass even with a wrong implementation" and files bugs for them. Claiming is paused while a run is in progress, and you can terminate it manually.

To verify your configuration right away, click "Run Now". Results appear in the "Scheduled Test Results" area of the "Global" panel in the top bar.

### Handle pending manual confirmations

The "Pending Manual Confirmation" area in the "Tasks" module holds two kinds of cards: questions that need your answers during AI analysis, and situations that need verification, such as incomplete submissions at development close-out. Open a card to "Copy Questions & Context" and resume after answering, or to "Re-verify" or "Confirm & Continue". During verification, the page shows exactly which test case is running, and only the cases related to this item are run.

### Cut a release

1. In the "Releases" module, create a release plan: fill in the version number and check the completed items to ship in this version. Items are automatically linked to their commits; completed items without commits yet can also be included.
2. "Cherry-pick Merge": the selected commits are merged into the main branch one by one (main, or master if the project only has master). Conflicts list the specific files; resolve them and continue.
3. "Docs & Translation": release documents are generated from what actually landed in this version. The default language is summarized by AI first and reviewed by you file by file; the other languages are then translated by AI and reviewed file by file.
4. "Docs Merge": approved documents are merged into the main branch separately.
5. "Release": an automatic check runs first; once it passes, a second confirmation marks the release plan as "Released". Releasing does not push to the remote — source pushes are still done by you in the repository.

If your project is an iOS / macOS app, you can select App Store first under "Settings → App Store Targets": the release plan gains an extra "Internal Testing" step that pushes the build to App Store Connect (TestFlight); after internal testing completes you release, and the release check confirms the app is live on the App Store. For details, see the [Feature Overview](./FEATURES_en.md).

### Run commands without the terminal

The "Commands" module turns common `atb` commands into buttons: pick a command, fill in parameters as prompted, preview, then run — output appears right in the page; high-risk commands require a second confirmation. "Recent Runs" keeps the last 10 entries; click one to refill its parameters and run again.

## What's Next

- For the full feature set, see the [Feature Overview](./FEATURES_en.md); for what changed in each version, see the [Changelog](./CHANGELOG_en.md).
- For the data conventions and process rules that apply when Agents manage other projects, see [skills/agent-team-board/SKILL.md](./skills/agent-team-board/SKILL.md) in the repository.

[Back to README](./README_en.md)
