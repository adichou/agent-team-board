# Features

[中文](./FEATURES.md) | [English](./FEATURES_en.md)

Applicable version: 2.0.0

## Requirements and Bugs

In the Requirements module, you register issues, fill in the description and acceptance criteria, and can attach screenshots; "Create and Accept" does it all in one step. Both creating and deleting an entry are committed to Git in sync for traceability. The creation panel shows the target project throughout, so entries never land in the wrong project when you switch between multiple projects. After a person accepts an entry and moves it into the plan (the system commits the entry documents automatically at that point), an Agent claims and implements it; once reported, the entry shows as pending test and is completed through manual acceptance, and a pending-test entry can also be sent back to planned to requeue. Lists support search, sorting, and batch operations where the status allows, with the search and sorting tools at the lower left; the completed list shows the 100 most recent entries by default, and earlier entries can be located through search. When an in-development entry needs a human decision, the entry point for supplying the decision appears in real time as the board polls.

When you delete an entry, its standalone workspace and its dedicated test files are cleaned up along with it; if the workspace still has uncommitted changes or unmerged commits, the deletion is blocked and the reason is explained.

The detail tabs sit above the title, where you can read the description, design, test cases, code review, and reports, switch between adjacent entries, and copy the entry number. "To be confirmed" content in the description and design documents is highlighted; commit status is collapsed by default, and Git data is read only when you expand it; when the entry directory contains `ui-demo.html`, a "UI Demo" tab appears and you can operate the demo right inside the detail view. Bugs are registered separately; when fixing one, the introduction source is recorded in the description and design for easy traceability.

### Test Cases Tab

The test case document (`test-cases.md`) is rendered as Markdown. Cases registered with "quote blocks" are displayed as cards together with the real source code; you can run a single case or "Run All" in document order, and results and errors appear next to the corresponding card, with the option to jump to the next failing case. After the AI analysis is reported, the basic information panel shows the most recent case execution status (expected red, declared as not run, or no record).

### Code Review

Click "Code Review" in the basic information area: the system runs the test files referenced by the Test Cases tab and generates a report divided into three sections — "Case statistics → Coverage → Standard error output" — committed automatically for traceability. In the uncovered list, you can view the corresponding source code and its context in place. The report lists changes to tests, requirement documents, configuration, and public interfaces commit by commit; the "Test case changes" and "Configuration changes" details show case specifics and code changes in separate panes, with the differences compared by location. A summary of the code review report appears in the same spot in the basic information area.

## AI Analysis and AI Development

AI Analysis completes the description and acceptance criteria for accepted entries and, when UI is involved, generates an interactive interface demo; up to 3 subagents can analyze in parallel. AI Development picks entries from the planned queue and performs claiming, testing, implementation, and reporting. On the requirements page, the "▶ AI Analysis" and "▶ AI Development" buttons copy the main orchestration prompt with one click — paste it directly into your project's Agent session to start; the board provides execution records and task control entries. During a batch run, an entry that needs human confirmation is suspended on its own while the remaining entries keep being dispatched.

At the analysis stage, the specifications are numbered item by item first, and test cases are then derived from them. When AI Analysis reports "refinement complete", the system automatically checks case registration, lint, and the red-light results; when either analysis or development reports, it verifies that every specification item has a corresponding test case, and mismatches are sent back with the missing item numbers called out. When AI Development reports, modifying or deleting confirmed cases is blocked; new cases introduced during development must be registered back into the case document.

### Standalone Workspace

Once an entry is claimed, the system checks out a dedicated copy of the code for it: located at `<项目目录>-worktrees/<条目编号>/`, with the working branch `atb/<条目编号>`. All AI changes are written in this workspace, keeping the board's main directory clean.

- **Merge-back at wrap-up**: when reporting, the system first saves the scene and syncs dev, then merges this entry's changes back. Before the merge, the associated cases are retested against the synced code; after the merge, they are re-verified, and a "self-test report" is provided in the entry details.
- **Parking**: if the merge-back fails (conflicts, related uncommitted changes in the main directory, etc.), the changes are committed to the bookmark branch `atb/parked/<条目编号>`, the workspace directory is kept, the entry moves to pending manual confirmation, and it can be claimed again to continue once resolved.
- **Return for analysis**: when a confirmed case itself seems wrong, choose "Return to accepted (return for analysis)"; the entry goes through AI analysis again and the workspace is parked.
- **Writing to the wrong place**: executors use the workspace as their working directory; source code mistakenly written into the main directory is blocked by the guard, and leftover files left in the main directory are flagged at reporting time.
- **In-flight preview**: the entry details can switch to show the content in the workspace that has not yet been merged back.

When a human decision is needed, the question enters the pending manual confirmation area, where you can take it elsewhere for discussion with one click of "Copy question and background"; a person supplies the decision and resumes the work. "Re-verify" and "Confirm and continue" run only the cases this entry involves, showing exactly which case is running as it goes. The global task view aggregates active tasks across projects; the task ledger is stored on this machine.

The automatic merge-back after development completes goes only into the local dev branch; it does not amount to manual acceptance, and nothing is pushed to the remote automatically.

## Scheduled Tasks

The "Scheduled Tasks" tab in the Tasks module lets you configure multiple cron rules for a project (five fields "minute hour day month weekday", interpreted in the time zone of the machine running the board service). When the time arrives and the project is idle, the background automatically runs `npm test` (lint first, then all test files); if the project has in-flight AI tasks, entries pending manual confirmation, or manually claimed entries, the run is deferred until the project is idle. Failing cases are rerun automatically; if they still fail or lint fails, a bug is filed automatically, and the same case is never filed twice. Claiming is paused during a run; you can stop it manually, or click "Run Now" to execute once immediately.

Scheduled testing includes mutation testing: the cases merged in during the day are verified against a baseline of yesterday at 0:00, and cases that fail the full run but pass after mutation (as well as cases that never actually executed) automatically get a bug filed. Results can be viewed in the "Scheduled test results" area of the "Global" panel in the top bar.

## Version Release

In the Release module, you create a version plan and select completed requirements or bugs; checking an entry automatically associates all commits that belong to it. Entries that are completed but have no associated commits yet can also be included in the version. Version numbers follow the x.y.z format and are assigned by you. The detail "Overview" tab supports AI refinement of version information with in-place editing, and versions no longer in use can be deleted.

The basic release flow has five steps: select entries and commits → cherry-pick and merge → documentation and translation → documentation merge → release.

- **Cherry-pick and merge**: the selected commits are deduplicated by hash and merged into the main branch one by one in Git history order, replaying only the changes carried by the selected commits themselves; the main branch is resolved from the project's actual state (main preferred, falling back to master when only master exists). Commits that would have no effect on the merge are clearly marked; on conflicts, the specific files and reasons are shown, and you can continue once they are resolved.
- **Documentation and translation**: after the features are merged, documents are written based on what was actually merged into this version. The default-language documents (README, CHANGELOG, FEATURES, AGENTS, and GUIDE, with custom documents added as needed) go through AI summarization → manual file-by-file review (optionally assisted by AI proofreading) → AI translation into the remaining languages of the language set → manual file-by-file review; when the default language is modified, the corresponding translations automatically return to pending translation. Commits are unlocked once every file has passed review.
- **Documentation merge**: the approved release documents are committed separately and merged into the main branch.
- **Release**: clicking "Release" first runs the checks defined by the check rules; once they pass, a second confirmation follows, and confirming marks the version plan as "Released". Release performs no remote pushes or website builds; when source-code pushes and website updates are needed, a person carries them out manually in the repository.

### Apple TestFlight and App Store Listing

After you set the project's release target to App Store in "Settings → Release target", the version plan becomes six steps, with "Internal testing" inserted after "Documentation merge", and a listing area appears on the release page.

- **Internal testing**: the Internal Testing tab pushes builds to App Store Connect (TestFlight). When `ExportOptions.plist` is missing, a default file is generated automatically (an existing one at the project root takes precedence); a signing capability precheck runs before the build, and signing errors come with handling guidance; the version number is locked to the version plan's version number, and What's New is taken automatically from the project CHANGELOG; after a successful upload, the next step is suggested, and you can upload again with a new build number. Once TestFlight finishes processing the build, click "Internal testing complete" to finish the internal testing task.
- **App Store listing**: the listing area on the release page automatically configures the automatable version information through the App Store Connect API and provides related links; the release checks add an "ASC listing status" check that passes only when the app is live.

When the release target is "Not applicable", there is no internal testing task and the release stays at five steps.

The "Branch Browse" tab shows branch lists and commit records; the commit history is visualized as a tree and supports search, and you can sync the remote and push branches.

## Command Execution

The Commands module presents `atb` CLI commands as buttons grouped by data & distribution, entry lifecycle, batch development, execution receipts, human decisions, and more: pick a command, fill in the parameters as prompted, preview the full command, and execute it — output, exit code, and duration are displayed right away. High-risk commands require a second confirmation before running; side-effect commands such as `serve` come with an impact note. "Recent executions" keeps 10 entries deduplicated by command; click one to refill the parameters and rerun quickly. Commands are delivered through a server-side whitelist and apply only to projects on this machine.

## Multi-Project Management and Settings

One local service manages multiple projects: you can add, switch, and remove projects, and nonexistent directories are detected. The board is used mainly through the browser (port 8888 by default); it supports Chinese and English interfaces, keyboard shortcuts, and view restoration after refresh, and interface times are shown in the browser's local time zone. The "Whether to introduce the litenvi dependency" switch in Settings is saved per project: when enabled, AI Analysis and AI Development run only lint and the tests this entry involves, and drive the full production logic through an in-memory environment.

## Installation and Upgrade

The command line, the board, and the ZCode / Codex / Claude Code plugin files are delivered by the same npm package. Run `npm pack` in the release package directory to get the package file, then run `npm install -g <安装包路径>`; to uninstall, use `npm uninstall -g agent-team-board`. The old `atb cli install` installation method has been retired and shows a migration hint when run. The distribution package does not include the development-phase test directory.

## Files and Data

Entry documents live in `agent-team-board/data/` and are managed with the project's Git.

Status, configuration, execution ledgers, and the entry workspace registry live in `agent-team-board/runtime/`; the data stays local. An entry's standalone workspace sits in `<项目目录名>-worktrees/` at the same level as the project directory.

[返回 README](./README_en.md) · [更新日志](./CHANGELOG_en.md) · [上手教程](./GUIDE_en.md) · [设计文档](./DESIGN_en.md)
