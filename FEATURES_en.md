# Features

[中文](./FEATURES.md) | [English](./FEATURES_en.md)

Applies to version: 2.0.1

## Requirements and bugs

Register issues in the Requirements module, fill in the description and acceptance criteria, and optionally attach screenshots; you can also use "Create and accept" to finish in one step. Creating or deleting an entry is committed to Git in sync for traceability. The creation panel shows the target project throughout, so entries never land in the wrong place when you switch between multiple projects. After a human accepts an entry and moves it into Planned (the system commits the entry documents automatically at that point), an Agent claims it for implementation; once reported, the entry enters Pending testing and is completed automatically when the release succeeds. Lists support search, sorting, and batch operations where the status allows, with the search and sorting tools at the lower left; the completed list shows the 100 most recent entries by default, and earlier entries can be located through search. When an in-development entry needs a human decision, the entry point for supplying that decision appears in real time as the board polls.

### Pending testing: Merged and Not merged

Entries pending testing carry a Merged or Not merged badge, refreshed with polling. Merged means the code has been merged back into dev; Not merged means it has been reported but is not yet merged back, is being merged, or the merge-back failed.

- **Not merged**: you can send it back to Planned or back to Accepted (return for analysis) to redo analysis and development.
- **Merged**: cannot be sent back. To abandon this merge, click Cancel merge and pick a reason (unreasonable requirement / unreasonable implementation / insufficient quality); the system then creates two requirements pending acceptance — one reverts all commits of this entry, and the other copies the original entry content and states the reason. The original entry stays unchanged.
- **No more "Confirm completion"**: the board button, the terminal command `atb status <ID> done`, and the status API all block the Pending testing → Completed transition; completion is handled only automatically by the release flow.

### Completed

For completed entries the code has been merged back into dev and shipped with a release, so completion cannot be overturned (the terminal command `atb status <ID> in-progress` is rejected as well). To roll back, click Cancel publish, which works the same way as Cancel merge: after choosing a reason, the system creates one revert requirement and one copied requirement, and the original entry stays completed.

When you delete an entry, its dedicated worktree and its dedicated test files are cleaned up along with it; if the worktree still has uncommitted changes or unmerged commits, the deletion is blocked and the reason is explained.

The detail tabs sit above the title, where you can read the description, design, test cases, code review, and reports, switch between adjacent entries, and copy the entry ID. "To be confirmed" content in the description and design documents is highlighted; commit status is collapsed by default, and Git data is read only when you expand it; when the entry directory contains `ui-demo.html`, a "UI demo" tab appears and you can operate the demo right inside the detail view. Bugs are registered separately; when fixing one, the introduction source is recorded in the description and design for easy traceability.

### Test cases tab

The test case document (`test-cases.md`) is rendered as Markdown. Cases registered with "quote blocks" are displayed as cards together with the real source code; you can run a single case or "Run all" in document order, and results and errors appear next to the corresponding card, with the option to jump to the next failing case. After the AI analysis is reported, the basic info panel shows the most recent case execution status (expected red, declared as not run, or no record).

### Code review

Click "Code review" in the basic info area: the system runs the test files referenced by the test cases tab and generates a report divided into three sections — "Case statistics → Coverage → Standard error output" — committed automatically for traceability. In the uncovered list, you can view the corresponding source code and its context in place. The report lists changes to tests, requirement documents, configuration, and public interfaces commit by commit; the "Test case changes" and "Configuration changes" details show case specifics and code changes in separate panes, with the differences compared by location. A summary of the code review report appears in the same spot in the basic info area.

## AI analysis and AI development

"AI analysis" completes the description and acceptance criteria for accepted entries and, when UI is involved, generates an interactive UI demo; up to 3 subagents can analyze in parallel. "AI development" picks entries from the planned queue and performs claiming, testing, implementation, and reporting. On the requirements page, the "▶ AI analysis" and "▶ AI development" buttons copy the main orchestration prompt with one click — paste it directly into your project's Agent session to start; the board provides execution records and task control entries. During a batch run, an entry that needs human confirmation is suspended on its own while the remaining entries keep being dispatched.

At the analysis stage, the specifications are numbered item by item first, and test cases are then derived from them. When AI analysis reports "refinement complete", the system automatically checks case registration, lint, and the red-light results; when either analysis or development reports, it verifies that every specification item has a corresponding test case, and mismatches are sent back with the missing item numbers called out. When AI development reports, modifying or deleting confirmed cases is blocked; new cases introduced during development must be registered back into the case document.

### Dedicated worktree

Once an entry is claimed, the system checks out a dedicated copy of the code for it: located at `<project-dir>-worktrees/<entry-ID>/`, with the working branch `atb/<entry-ID>`. All AI changes are written in this worktree, keeping the board's main directory clean.

- **Merge-back at closure**: when reporting, the system first saves the scene and syncs dev, then merges this entry's changes back. Before the merge, the associated cases are retested against the synced code; after the merge, they are re-verified, and a "self-test report" is provided in the entry details.
- **Parking**: if the merge-back fails (conflicts, related uncommitted changes in the main directory, etc.), the changes are committed to the bookmark branch `atb/parked/<entry-ID>`, the worktree directory is kept, the entry moves to pending human confirmation, and it can be claimed again to continue once resolved.
- **Return for analysis**: when a confirmed case itself seems wrong, choose "Return to Accepted (return for analysis)"; the entry goes through AI analysis again and the worktree is parked.
- **Writing to the wrong place**: executors use the worktree as their working directory; source code mistakenly written into the main directory is blocked by the guard, and leftover files left in the main directory are flagged at reporting time.
- **In-flight preview**: the entry details can switch to show the content in the worktree that has not yet been merged back.

When a human decision is needed, the question enters the pending human confirmation area, where you can take it elsewhere for discussion with one click of "Copy question and background"; a human supplies the decision and resumes the work. "Re-verify" and "Confirm and continue" run only the cases this entry involves, showing exactly which case is running as it goes. The global task view aggregates active tasks across projects; the task ledger is stored on this machine.

The automatic merge-back after development completes goes only into the local dev branch; it does not amount to human acceptance, and nothing is pushed to the remote automatically.

## Scheduled tasks

The "Scheduled tasks" tab in the Tasks module lets you configure multiple cron rules for a project (five fields "minute hour day month weekday", interpreted in the time zone of the machine running the board service). When the time arrives and the project is idle, the background first runs static checks (`npm run lint`), then runs the full test suite with coverage; if the project has in-flight AI tasks, entries pending human confirmation, or manually claimed entries, the run is deferred until the project is idle. Failing cases are rerun automatically; if they still fail or lint fails, a Bug is filed automatically, and the same case is never filed twice. Claiming is paused during a run; you can stop it manually, or click "Run now" to execute once immediately.

The full test run also tracks branch coverage and case execution time: an alert fires when branch coverage is lower than the project's most recent successful run that collected coverage, and when any case takes over 2 seconds. Earlier mutation testing records remain viewable read-only; new runs no longer perform mutation testing. Results can be viewed in the "Scheduled test results" area of the "Global" panel in the top bar.

## Release

In the Release module, you create a release plan whose candidates include only requirements or bugs that are **merged while pending testing** and not yet part of another release plan; checking an entry automatically associates all of its commits. When the candidates are empty, the panel explains whether no entries are merged yet or all of them are already in release plans. Version numbers follow the x.y.z format and are assigned by you. The detail "Overview" tab supports AI refinement of the version information with in-place editing, and versions no longer in use can be deleted.

The basic release flow has five steps: select entries and commits → pick merges → documents and translation → document merge → publish.

- **Pick merges**: the selected commits are deduplicated by hash and merged into the main branch one by one in Git history order, replaying only the changes carried by the selected commits themselves; the main branch is resolved from the project's actual state (main preferred, falling back to master when only master exists). Commits that would have no effect on the merge are clearly marked; on conflicts, the specific files and reasons are shown, and you can continue once they are resolved.
- **Documents and translation**: after the features are merged, documents are written based on what was actually merged into this release. The default-language documents (README, CHANGELOG, FEATURES, AGENTS, and GUIDE, with custom documents added as needed) go through AI summarization → manual file-by-file review (optionally assisted by AI proofreading) → AI translation into the remaining languages of the language set → manual file-by-file review; when the default language is modified, the corresponding translations automatically return to pending translation. Commits are unlocked once every file has passed review.
- **Document merge**: the approved release documents are committed separately and merged into the main branch.
- **Publish**: clicking "Publish" first runs automatic checks (such as whether all release documents are reviewed and merged into the main branch); once they pass, the second confirmation lists the action checklist, and confirming runs the steps in order:
  1. When the project has a `package.json`, write back the version number and run `npm pack` to produce the package file;
  2. Full test run on main — runs when the project has a test script configured; on failure a Bug is filed automatically and the release stops;
  3. Push main to the remote, then push dev — both are plain pushes; they are rejected and the release stops when the remote has new commits;
  4. Mark the release plan as "Released" — entries of this release still pending testing are automatically set to Completed at this point, recorded in entry history as "auto-completed on successful release";
  5. Publish to npm — the package file is uploaded when the project has an npm registry configured (`publishConfig.registry`); otherwise only the local package file is kept.

If the release fails midway, the page shows the failed step and the reason; clicking "Retry" continues from the failed step, and steps that already succeeded are not repeated. If the npm step fails and the same version has already been published manually outside the board, click "Query version" to check against the npm registry: finding that version marks this run as successful, and the check never uploads twice.

### npm two-factor authentication

When two-factor authentication is enabled on the npm account, the upload is rejected by npm and an "npm requires two-factor authentication" panel appears on the release page. At that point the release plan is already "Released"; only the npm step remains to be completed:

- **Web verification**: the board provides npm's verification link; complete the verification in the browser with a security key, and npm automatically continues the upload. While waiting you can "Cancel waiting"; the wait defaults to 10 minutes, and after a timeout you can retry or switch to a one-time code.
- **One-time code**: enter the code from your authenticator app and submit; the board re-uploads with the code attached. When the code is wrong or expired the panel says so, and you can retry with a different code.

Both options re-run only the npm step. The verification link and the one-time code stay in memory only and are never written to run records or logs.

### Apple beta testing and App Store listing

After you set the project's release target to App Store in "Settings → Release target", the release plan becomes six steps, with "Beta testing" inserted after "Document merge", and a listing area appears on the release page.

- **Beta testing**: the beta testing tab pushes builds to App Store Connect (TestFlight). When `ExportOptions.plist` is missing, a default file is generated automatically (an existing one at the project root takes precedence); a signing capability precheck runs before the build, and signing errors come with handling guidance; the version number is locked to the release plan's version number, and What's New is taken automatically from the project CHANGELOG; after a successful upload, the next step is suggested, and you can upload again with a new build number. Once TestFlight finishes processing the build, click "Finish beta testing" to end the beta testing task.
- **App Store listing**: the listing area on the release page automatically configures the automatable version information through the App Store Connect API and provides related links; the release checks add an "ASC listing status" check that passes only when the app is live.

When the release target is "Not applicable", there is no beta testing task and the release stays at five steps.

The "Branch browse" tab shows branch lists and commit records; the commit history is visualized as a tree and supports search, and you can sync the remote and push branches.

## Command execution

The Commands module presents `atb` CLI commands as buttons grouped by data & dispatch, entry lifecycle, batch development, execution receipts, human decisions, and more: pick a command, fill in the parameters as prompted, preview the full command, and execute it — output, exit code, and duration are displayed right away. High-risk commands require a second confirmation before running; side-effect commands such as `serve` come with an impact note. "Recent runs" keeps 10 entries deduplicated by command; click one to refill the parameters and rerun quickly. Commands are delivered through a server-side whitelist and apply only to projects on this machine.

## Feedback

When managing non-ATB projects in default mode, the Feedback button in the top bar files requirements or bugs against the ATB project. In the panel you can paste images or click "Upload images" to pick files — up to 9 images, 8MB each — with "View image" and remove supported; after submission, screenshots are saved as-is as entry attachments, and bug entries still attach logs as before. If submission fails, the title, description, and screenshots are preserved, and retrying after a fix does not create duplicate entries.

## Multi-project management and settings

One local service manages multiple projects: you can add, switch, and remove projects, and nonexistent directories are detected. The board is used mainly through the browser (port 8888 by default); it supports Chinese and English interfaces, keyboard shortcuts, and view restoration after refresh, and interface times are shown in the browser's local time zone. Settings come in four categories: Task workflow, Release target, Git workflow, and Data layout. The "Whether to introduce the litenvi dependency" switch in Settings is saved per project: when enabled, AI analysis and AI development run only lint and the tests this entry involves, and drive the full production logic through an in-memory environment. A beta board started from source shows "beta" in the tab title to distinguish it from the production board.

## Installation and upgrades

The command line, the board, and the ZCode / Codex / Claude Code plugin files are delivered by the same npm package. Run `npm pack` in the release package directory to get the package file, then run `npm install -g <package-path>`; to uninstall, use `npm uninstall -g agent-team-board`. The old `atb cli install` installation method has been retired and shows a migration hint when run. The distribution package does not include the development-phase test directory.

## Files and data

Entry documents live in `agent-team-board/data/` and are managed with the project's Git.

Status, configuration, the execution ledger, and the entry worktree registry live in `agent-team-board/runtime/`; the data stays local. An entry's dedicated worktree sits in `<project-dir-name>-worktrees/` at the same level as the project directory.

[Back to README](./README_en.md) · [Changelog](./CHANGELOG_en.md) · [Getting started guide](./GUIDE_en.md) · [Design document](./DESIGN_en.md)
