# Getting Started

[中文](./GUIDE.md) | [English](./GUIDE_en.md)

This tutorial walks you through one complete collaboration cycle in 10 minutes: install Agent Team Board (ATB for short) → file your first requirement → have AI analyze and develop → accept the work → publish a release. Every step spells out what to do, which commands to run, and what you will see.

You will need: Node.js and Git on your machine, plus a project that is already being developed with an AI agent (such as ZCode, Codex, or Claude Code).

## Installation

### 1. Install the CLI and the plugin

ATB's command line, board, and plugin files for each host all live in the same npm package. Run this in the release package directory:

```bash
npm pack
npm install -g agent-team-board-<版本号>.tgz
```

Once installed, the `atb` command is available directly in your terminal. Confirm with:

```bash
atb help
```

It prints the command list (`init`, `new`, `claim`, `report`, `serve`, and so on). To uninstall, use `npm uninstall -g agent-team-board`.

### 2. Enable the plugin in your agent host

Following the plugin guide for your agent host (ZCode, Codex, or Claude Code), enable the ATB plugin from its npm installation location, and complete the hook trust step your host requires. Once enabled, commands such as `/req`, `/bug`, `/dev`, and `/board` appear in ZCode and Claude Code; Codex uses ATB through the skill and hooks. This hook blocks unauthorized writes by the agent (for example, editing source code without claiming an item first) — it is what allows the rest of the workflow to keep enforcing the rules.

### 3. Connect the board to your project

Go to the root directory of the project you want to manage and run:

```bash
atb init
```

You will see `✓ 已初始化看板数据目录：…`, and the project gains an `agent-team-board/` directory: `data/` holds the requirement and bug documents (committed to Git), while `runtime/` holds status and run data (kept only on this machine).

### 4. Start the board

```bash
atb serve --open
```

Your browser opens `http://127.0.0.1:8888`, with the Requirements, Release, Tasks, Commands, and Settings modules at the top. One server can manage multiple projects: add or switch projects in the project selector in the top bar; for a project that is not connected yet, just click "Initialize". Settings has four categories: Task workflow, Release target, Git workflow, and Data layout.

## First run

The walkthrough below uses a requirement as its example: add a "Remember me" option to the login page.

### 1. File the requirement

In the Requirements module in the browser, click "＋ New". The panel shows the target project; fill in the title and description, then click "Create". Alternatively, run this in a terminal:

```bash
atb new req "登录页增加记住我选项"
```

You will see `✓ 已创建 REQ-……：登录页增加记住我选项（状态 submitted）`, and the requirement appears in the "Pending acceptance" list.

Filing a bug works the same way: use the `/bug` command or `atb new bug "<标题>"`.

### 2. Accept it and have AI analyze

Open the requirement from the requirement list, confirm it should be done, and click "Accept". The item moves to "Accepted".

Back in the requirement list, click the "▶ AI analysis" button — the board copies a dispatch prompt to your clipboard. Paste it into your project's agent session and send it. The agent picks up the accepted item and completes the requirement description, the numbered specifications, and the test cases; when a UI is involved, it also attaches an interactive demo.

You can follow the analysis progress in the Tasks module. When the analysis finishes, open the item detail: the tabs sit above the title, the Description tab holds the completed documents, and anything still awaiting your confirmation is highlighted; the basic info shows the latest test case run — red test cases during the analysis stage are normal and mean "the expected behavior is not implemented yet".

If the agent runs into questions it cannot resolve, the item enters "analysis pending manual confirmation". Open it in the Tasks module, click "Copy questions and context" to discuss it elsewhere, and once you have made up your mind, answer the questions one by one in the panel — the analysis then continues.

### 3. Move it to planned and have AI develop

Once the description and test cases look good, click "Move to planned" in the detail view. The item enters "Planned", and the system commits the item documents to Git at the same time.

Click the "▶ AI development" button on the requirements page and paste the copied prompt into the agent session, just like before. The agent claims the item, and the system checks out a separate copy of the code for this item (an isolated workspace at `<项目目录>-worktrees/<条目编号>/`). Inside it, the agent writes tests first, then changes the implementation, and finally reports back.

A few things worth knowing about this step:

- **The main directory stays clean**: all changes live in the workspace, and the board directory is unaffected until the merge back. To preview in-flight content from the detail view ahead of time, click "Switch to workspace".
- **Merging back happens automatically**: after the agent reports, the system first re-runs the related test cases, then merges this item's changes back into dev, re-verifies afterwards, and writes the results into the "Self-test report" in the item detail.
- **Test cases are protected**: if the agent modified or deleted confirmed test cases when reporting, it is blocked; a mismatch between the specifications and the test cases is also sent back.
- **It stops when it hits a problem**: when a decision is yours to make, the item enters the pending-manual-confirmation area and resumes after you answer; if the merge back fails, the scene is preserved and no changes are lost.

When development finishes, the item enters "Pending test" carrying a badge: **Merged** (the code has already been merged back into dev) or **Not merged** (not merged yet, merging in progress, or the merge failed).

### 4. Accept the work

Open the detail of the pending-test item and review in order:

1. **Self-test report**: the agent's own test results and the verification before and after the merge back.
2. **Test cases**: cases are shown as cards; click "Run" on a single case or "Run all", and results appear right next to the cards.
3. **Code review**: in the basic info, click "Code review" to generate a report showing coverage, the source code of uncovered lines, and per-commit listings of test, documentation, and configuration changes.

Starting with this version, pending-test items have no "Confirm completion" button: the system marks items as completed automatically once the release containing them succeeds. Handle acceptance depending on the situation:

- **No problems**: do nothing. Merged items appear automatically among the release candidates; just let them ship with a release (see "Publish a release" below).
- **There is a problem, and the item is "Not merged"**: click "Return to planned" to develop it again, or click "Return to accepted (return for analysis)" to analyze it again.
- **There is a problem, and the item is "Merged"**: it cannot be returned (the code is already on dev; returning it would leave the board and the code out of sync). Click "Cancel merge", pick a reason (unreasonable requirement / unreasonable implementation / insufficient quality), and the system creates two new pending-acceptance requirements: one to revert all commits of this item, and one that duplicates the original item's content with the reason noted. The original item stays unchanged.
- **Only the test cases themselves are wrong**: while the item is not merged, click "Return to accepted (return for analysis)" to have this item analyzed again.

In a terminal, `atb status <编号> done` is likewise rejected for pending-test items, with a hint pointing to the approaches above.

## Common tasks

### Configure scheduled tests

Open the "Scheduled tasks" tab in the Tasks module and click "New scheduled task", then fill in a cron expression (five fields: minute hour day month weekday; for example `30 2 * * *` means 02:30 every day). Once saved, when the time comes and the project is idle, the board background first runs a static check (`npm run lint`), then runs the full test suite with coverage: failing cases are retried automatically (up to twice), and cases that still fail — or a failed static check — automatically file a bug. The full run also tracks branch coverage and per-case duration: a warning is raised when coverage is lower than the last successful run, or when any case takes more than 2 seconds. Claiming is paused while a run is in progress, and a run can be stopped manually.

To verify the configuration right away, click "Run now". Results appear in the "Scheduled test results" area of the "Global" panel in the top bar.

### Handle pending manual confirmations

The "Pending manual confirmation" area of the Tasks module collects two kinds of cards: questions from AI analysis that need your answers, and situations that need verification, such as incomplete commits at development wrap-up. Open a card to "Copy questions and context" and resume after answering, or use "Re-verify" and "Confirm and continue". During verification, the page shows exactly which test case is being run, and only the cases involved in this item are run.

### Publish a release

1. In the Release module, create a new release plan: fill in the version number and check the items to ship in this release. There is only one kind of candidate: items that are **pending test and merged** and not yet claimed by another release plan; checking one automatically associates its commits. When the list comes up empty, the panel explains whether there are "no merged items yet" or "all items are already in release plans".
2. "Cherry-pick merge": the selected commits are merged into the main branch one by one (main, or master if the project only has master). Conflicts list the specific files; you can continue after resolving them.
3. "Documentation and translation": release documents are generated from what actually merged into this release. The default language is summarized by AI first, and you review the files one by one; the other languages are then translated by AI and reviewed one by one.
4. "Documentation merge": the approved documents are merged into the main branch separately.
5. "Publish": clicking "Publish" first runs automatic checks (for example, whether all release documents have been reviewed and merged into the main branch). Once they pass, an action checklist pops up; after you confirm, the system executes in order:
   1. if the project has a `package.json`, write the version number back into the manifest and run `npm pack` to build the installable package;
   2. run the full test suite on main (only when the project has a test script configured; a failure automatically files a bug and stops the release);
   3. push main to the remote, then push dev (both are plain pushes; they are rejected and the release stops if the remote has new commits);
   4. mark the release plan as "Published" — **once this step completes, the items still pending test in this release are automatically marked completed**;
   5. publish to npm (when the project has an npm registry configured, the package built in step 1 is uploaded; without one, only a local package is built).

If a release fails partway through, the page shows which step failed and why; clicking "Retry" skips the steps that already succeeded and continues from there. If the npm step failed but you have already published the same version yourself in a terminal, click "Query version": the board only checks against the npm registry and does not upload again, and records this run as successful once it finds the version.

If your project is an iOS / macOS app, you can select App Store first under "Settings → Release target": the release plan gains an extra "Beta testing" step that pushes the build to App Store Connect (TestFlight); publishing happens after beta testing completes, and the release check confirms the app is on the store. For details, see the [Feature overview](./FEATURES_en.md).

### What to do when npm requires two-step verification

When your npm account has two-step verification enabled, step 5 is rejected by npm and an "npm requires two-step verification" panel appears on the release page. At that point, all the earlier steps are done and the version is already "Published"; you only need to complete the npm step. Pick either of these ways:

- **Web verification**: click "Web verification", and the panel shows an npm verification link. Open it in your browser and complete verification with your security key; once npm verifies you, the upload continues automatically. While waiting, you can click "Cancel waiting"; the default wait is up to 10 minutes.
- **One-time code**: enter the code from your authenticator app into the input box and submit; the board re-runs the npm upload with that code. If the code is wrong or expired, the panel says so — just enter a fresh one and submit again.

Both ways re-run only the npm step; tests, pushes, and packaging are never repeated.

### Cancel items that are merged or completed

- **A pending-test, merged** item has a problem: click "Cancel merge" in the detail view.
- **A completed** item has a problem: click "Cancel publish" in the detail view. Completed items can no longer have "Reject completion" applied, because their code has already shipped with a release.

Both buttons work the same way: pick a reason (unreasonable requirement / unreasonable implementation / insufficient quality) and confirm; the system then creates a "revert requirement" (to revert all commits of that item) and a "duplicate requirement" (carrying the original item's content and the reason). Both appear in the pending-acceptance list — just process them through the normal flow. The original item keeps its original status.

### Submit feedback with screenshots

When you find a problem with ATB in a project you manage, click "Feedback" in the top bar. Below the description, you can paste images or click "Upload images" to pick files (up to 9 images, each no larger than 8MB). After submission, the screenshots are saved as attachments in the requirement or bug generated in the ATB project. Double-click a thumbnail to view the full-size image.

### Run commands without a terminal

The Commands module turns common `atb` commands into buttons: pick a command, fill in the parameters as prompted, preview, then run — output shows directly on the page; high-risk commands ask for confirmation a second time. "Recent runs" keeps the last 10 entries; click one to refill its parameters and run it again.

## Next steps

- For the full set of features, see the [Feature overview](./FEATURES_en.md); for what changed in each version, see the [Changelog](./CHANGELOG_en.md).
- For the data conventions and workflow rules that apply when the agent manages other projects, see [skills/agent-team-board/SKILL.md](./skills/agent-team-board/SKILL.md) in the repository.

[Back to README](./README_en.md)
