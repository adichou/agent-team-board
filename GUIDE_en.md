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

The command output includes a "Version: …" line telling you which board version is now running (when an existing instance is reused, it shows that instance's version). Your browser opens `http://127.0.0.1:8888`, with the Requirements, Release, Tasks, Commands, and Settings modules at the top. One server can manage multiple projects: add or switch projects in the project selector in the top bar; for a project that is not connected yet, just click "Initialize". Only one board service instance may run on a machine at a time: if an instance already runs on another port, starting fails outright and names its port and PID — stop it first, or open its port instead.

Settings has eight sections: Task workflow, Project directories, Scheduled release, Dependency debug, Release target, Git workflow, Data layout, and Feature flags. The Release module's visibility is controlled by "Feature flags" (off by default when installed via npm; turn it on there when you need it).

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

After the agent reports, the system merges back automatically: **the moment the code lands on dev, the item is set to "Merged"** and becomes a release candidate right away. While it has reported but not yet merged, is still merging, or the merge failed, the item stays "In development".

### 4. Accept the work

Open the detail of the merged item and review in order:

1. **Self-test report**: the agent's own test results and the verification before and after the merge back.
2. **Test cases**: cases are shown as cards; click "Run" on a single case or "Run all", and results appear right next to the cards.
3. **Code review**: in the basic info, click "Code review" to generate a report showing coverage, the source code of uncovered lines, and per-commit listings of test, documentation, and configuration changes.

There is no "Confirm completion" button: merged items are marked completed automatically by the system once the release containing them succeeds. Handle acceptance depending on the situation:

- **No problems**: do nothing. Merged items are included in the version scope automatically; just let them ship with a release (see "Publish a release" below).
- **There is a problem, and the item has not merged yet (still in development)**: click "Return to planned" to develop it again, or click "Return to accepted (return for analysis)" to analyze it again.
- **There is a problem, and the item is merged**: it cannot be returned (the code is already on dev; returning it would leave the board and the code out of sync). Click "Cancel merge", pick a reason (unreasonable requirement / unreasonable implementation / insufficient quality), and the system creates two new pending-acceptance requirements: one to revert all commits of this item, and one that duplicates the original item's content with the reason noted. The original item stays unchanged.
- **Only the test cases themselves are wrong**: while the item has not merged yet, click "Return to accepted (return for analysis)" to have this item analyzed again.

In a terminal, `atb status <编号> done` is rejected for both in-development and merged items, with a hint pointing to the approaches above.

## Common tasks

### Configure scheduled tests

Open the "Scheduled tasks" tab in the Tasks module and click "New scheduled task", then fill in a cron expression (five fields: minute hour day month weekday; for example `30 2 * * *` means 02:30 every day). Once saved, when the time comes and the project is idle, the board background first runs a static check (`npm run lint`), then runs the full test suite with coverage: failing cases are retried automatically (up to twice), and cases that still fail — or a failed static check — automatically file a bug. The full run also tracks branch coverage and per-case duration: a warning is raised when coverage is lower than the last successful run, or when any case takes more than 2 seconds. Claiming is paused while a run is in progress, and a run can be stopped manually.

To verify the configuration right away, click "Run now". Results appear in the "Scheduled test results" area of the "Global" panel in the top bar.

### Handle pending manual confirmations

The "Pending manual confirmation" area of the Tasks module collects two kinds of cards: questions from AI analysis that need your answers, and situations that need verification, such as incomplete commits at development wrap-up. Open a card to "Copy questions and context" and resume after answering, or use "Re-verify" and "Confirm and continue". During verification, the page shows exactly which test case is being run, and only the cases involved in this item are run.

### Publish a release

The Release module is organized around "version number + stability": each release plan is named only by its version number, and its detail pane has four tabs — Overview, Manifest diff, Release, and Items.

1. In the Release module, click "＋ New version" and fill in only the version number. The scope is taken automatically from all currently merged items, so you do not pick items by hand; the "Items" tab shows which items this version contains.
2. On the "Manifest diff" tab, review what this release will change: differences are listed in four groups — SKILLS files, config files, product docs, and public interface files; click a file on the left to see its diff on the right, with protected files marked. You can also click "Copy analysis prompt" to have an AI agent analyze this release. To change how a file is categorized (files the rules miss, manually added files), edit it under "Settings → Project directories" — both the manifest diff and code review read their categories from there.
3. When a version turns from unstable to stable, the board automatically creates a "release check" requirement (accepted on creation): AI development writes the version number into the project and reviews the release documents checklist by checklist, recording the conclusions in that requirement's test report for you to verify. Having the version number on dev in advance is the first gate the release checks.
4. On the "Release" tab, click "Publish", and the system runs the 13-step action checklist right away: first four checks (version number written into dev, dependency versions published, version number consistent with the remote, dev clean), then full tests on dev → local package on dev → merge dev into main → full tests on main → local package on main → tag main with the version → push dev, main, and the tag → mark the release plan as "Published" (merged items in this release are marked completed automatically) → publish to the release target. There is no confirmation dialog; versions that should not ship are stopped by the checks. Besides entry statuses, the fourth check also verifies there are no uncommitted non-entry documents in the repository.
5. Any failing step stops the run and keeps the later steps unexecuted; after fixing the cause, click "Retry from the failed step" — the steps that already succeeded are not redone.

If some entries were skipped for auto-completion at release because their documents were uncommitted, the release page lists them with the reason; commit the documents and click "Redo auto-complete", and the entries become "Completed" without waiting for the next version.

**If the release target is App Store**: the 13-step checklist has the same structure for every release target; the difference is only in the last step, "Release to release targets" — App Store completes with the local version package, while the actual App Store upload is verified separately in the matching Apple project; if App Store Connect credentials are not detected, configure them first under "Settings → Release target". For details, see the [Feature overview](./FEATURES_en.md).

### Uploading to npm is done in your own terminal

With the NPM release target, the final step "Release to release targets" is not uploaded by the board automatically. When the run reaches it, the release run stops at "Waiting for manual upload" (all earlier steps are done and the version is already "Released"), and the page gives a complete upload command (`npm publish <package path> --registry <registry>`) with a "Copy" button:

1. Copy the command and run it in a terminal. npm login and two-factor authentication are completed right there; the board does not handle them for you.
2. After the upload succeeds, go back to the release page and click "Query version": the board only checks the npm registry and never uploads again; finding the version marks the step complete and the run successful.
3. If the registry does not have the version yet (for example, the upload did not actually succeed) or the query fails, the page says so and the run stays at "Waiting for manual upload"; fix it and click "Query version" again.

### Cancel items that are merged or completed

- **A merged** item has a problem: click "Cancel merge" in the detail view.
- **A completed** item has a problem: click "Cancel publish" in the detail view. Completed items can no longer have "Reject completion" applied, because their code has already shipped with a release.

Both buttons work the same way: pick a reason (unreasonable requirement / unreasonable implementation / insufficient quality) and confirm; the system then creates a "revert requirement" (to revert all commits of that item) and a "duplicate requirement" (carrying the original item's content and the reason). Both appear in the pending-acceptance list — just process them through the normal flow. The original item keeps its original status.

### Submit feedback with screenshots

When you find a problem with ATB in a project you manage, click "Feedback" in the top bar. Below the description, you can paste images or click "Upload images" to pick files (up to 9 images, each no larger than 8MB). After submission, the screenshots are saved as attachments in the requirement or bug generated in the ATB project. Double-click a thumbnail to view the full-size image.

### Run commands without a terminal

The Commands module turns common `atb` commands into buttons: pick a command, fill in the parameters as prompted, preview, then run — output shows directly on the page; high-risk commands ask for confirmation a second time. "Recent runs" keeps the last 10 entries; click one to refill its parameters and run it again.

## Next steps

- For the full set of features, see the [Feature overview](./FEATURES_en.md); for what changed in each version, see the [Changelog](./CHANGELOG_en.md).
- For the data conventions and workflow rules that apply when the agent manages other projects, see [skills/atb-req/SKILL.md](./skills/atb-req/SKILL.md) in the repository.

[Back to README](./README_en.md)
