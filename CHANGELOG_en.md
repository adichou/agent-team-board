# Changelog

[中文](./CHANGELOG.md) | [English](./CHANGELOG_en.md)

## 2.0.0 Dedicated Workspaces and a Hardened Close-Out Flow

This release makes the "AI analysis → AI development → close-out and merge-back" chain more reliable, with 72 requirements and 147 bug fixes merged in total. The main changes are as follows.

### Dedicated Workspaces and Close-Out

- **Every entry in development now has its own dedicated workspace**. Once an entry is claimed, the system checks out a copy of the code at `<项目目录>-worktrees/<条目编号>/` (working branch `atb/<条目编号>`), and all AI changes are written there. On report (`atb report`), the system first saves the current state and syncs dev, then merges this entry's changes back; only after the merge-back do the changes appear in the main directory where the board lives. The old attribution approach — snapshotting the workspace at claim time and comparing differences at report time — is retired with it.
- **Automatic verification before and after the merge-back**. Before merging back, the linked test cases are re-run against the synced code; after merging back, they are verified again and the results are written into the entry detail's "Self-Test Report", so there is no need to go back to the terminal and re-run during review.
- **The scene is not lost when close-out fails**. If the merge-back fails (conflicts, related uncommitted changes in the main directory, etc.), the changes are committed to the bookmark branch `atb/parked/<条目编号>`, the workspace directory is kept, and the entry moves to pending manual confirmation. When a confirmed test case itself looks wrong, use "Return to Accepted (send back for analysis)" to send the entry through AI analysis again.
- **Entry documents are committed automatically when moved into the plan**, so uncommitted documents are not mistaken for stale changes or rejected by Git during the merge.
- **Writes to the wrong place are blocked or flagged**: executors work in the entry workspace, source code mistakenly written into the main directory is intercepted by the guard, and leftover files remaining in the main directory are pointed out at report time.
- **Deleting an entry also cleans up the associated workspace**; if the workspace still contains uncommitted changes or unmerged commits, deletion is blocked first and the reason is explained.
- Batch AI analysis and AI development no longer stall the whole batch when they hit an entry that needs manual confirmation; later entries keep being dispatched.
- The new-entry panel prominently shows the target project throughout, preventing entries from being created in another project.

### Protecting Test Cases, Leaving Verification to the Machine

- AI analysis first numbers the specification items one by one in the entry description, then derives test cases from them. Both when analysis results are reported and when development is reported, the system checks that "every spec item has a corresponding test case"; if they do not match, the work is sent back and the missing numbers are called out.
- When AI analysis reports "refinement done" (`atb refine done`), the system automatically checks three things: the test-case reference blocks are fully registered and parseable, lint passes, and the cases were actually run and are red. If there genuinely are no red cases, a reason must be stated and handed to a human for review.
- The requirements basic-info panel shows the most recent test-case run, distinguishing "expected red", "declared not run", and "no record".
- When AI development is reported, modifying or deleting confirmed test cases is blocked; cases added during development must be registered back into `test-cases.md` so that "Run All" does not miss them.
- When this repository is on a local branch other than dev / main, source code can be modified without a claim lock.

### Scheduled Tasks and Mutation Testing

- The "Tasks" module gains a "Scheduled Tasks" tab. When a cron expression comes due, if the project is idle, the board backend automatically runs `npm test`; failing cases are re-run automatically, and cases that still fail automatically file a Bug (the same case is not filed twice). Claiming is paused while a run is in progress, and runs can be stopped manually; results can be viewed in the "Scheduled Test Results" area of the top-bar "Global" panel, and "Run Now" triggers an immediate run.
- Mutation testing is added: with midnight yesterday as the baseline, the cases merged in that day are verified; cases that fail the full run yet pass after mutation automatically file a Bug, preventing invalid cases from being merged in together with the implementation.
- Entries under manual claim (`/dev`) also count as in flight, and scheduled tests yield to them before starting.

### Entry Details and Code Review

- Detail tabs move above the title; when an entry carries a `ui-demo.html`, an "Interface Demo" tab appears and the demo can be operated right inside the detail view.
- The "Test Cases" tab renders as Markdown; cases that reference source code are shown as cards, can be run one by one or all at once, and on failure you can jump quickly to the next case.
- "Pending confirmation" content in descriptions and design documents is highlighted; the detail copy buttons switch to icons; commit status is collapsed by default and Git data is read only when expanded; the pending-manual-confirmation panel offers one-click "Copy issues and context".
- Search and sorting tools move to the bottom left, and the homepage tagline is removed.
- **Code review**: clicking "Code Review" in the basic info generates a report (case statistics → coverage → standard error output), and uncovered lines can be viewed in place in the source; the report lists changes to tests, requirement documents, configuration, and public interfaces commit by commit. The test-case change details show case specifics and code changes in separate panes, with differences aligned by location. The dependency and model items of the former "Batch Execution Settings" are retired, and their place is taken by the code review report summary.
- Test runs from "Re-verify" and "Confirm and Continue" show exactly which case is being run and run only the cases this entry involves, instead of the full suite.

### Installation and Distribution

- The command line, the board, and the plugin files for the three hosts ZCode / Codex / Claude Code are delivered through a single npm package: pack with `npm pack`, install with `npm install -g <安装包路径>`, uninstall with `npm uninstall -g agent-team-board`.
- The old `atb cli install` / `uninstall` / `status` installation method is retired and shows a migration hint when used.
- The distribution package no longer includes development-time directories such as `scripts/tests/`.

### Apple Beta Testing and App Store Submission

- After "Store Target" is set to App Store in Settings, the version plan becomes six steps, with "Beta Testing" inserted after "Documentation Merge"; a store submission area appears on the release page, and release checks gain an "ASC store status" check item.
- The beta-testing tab pushes builds to App Store Connect (TestFlight): a default `ExportOptions.plist` is generated automatically when missing; a signing-capability precheck runs before the build, and signing errors come with handling guidance; after a successful upload the next step is suggested, the version number is locked to the version plan's version number, and What's New is taken automatically from the project CHANGELOG; after a bug fix produces a new build number, you can upload again.

### Engineering and Stability

- The test foundation migrates to litenvi-node and lite-ai-agent: black-box cases driven by a real browser are organized by business directory with gaps filled in, and old cases already covered are retired; black-box case failures are no longer retried automatically.
- ESLint is introduced to carry the code-boundary guard, and `npm test` runs lint first; Settings gains an "introduce litenvi dependencies" toggle.
- The code, documents, and test cases of the already-hidden Discussion, Files, Marketing, Release, and Growth Data modules are removed.
- 147 defects fixed, covering close-out boundaries, board performance and loading freezes, time and time-zone display, and more.

## 1.0.1 Release Module Patch

A patch release focused on simplifying the release flow and fixing defects, with 2 requirements and 4 bug fixes in total.

### Release Flow Simplified

- The release action is consolidated into "Check → Second Confirmation → Update Version Plan Status": main/dev are no longer pushed to the remote and the website repository is no longer built; after the second confirmation passes, the version plan is simply marked as "Released" (the release time is taken at the moment of confirmation; once released, the state is irreversible and the version plan becomes view-only). The release plan is reduced from 3 steps to 1, the release button is no longer disabled due to "website repository not configured", and projects in non-Web-App forms without package.json (such as Chrome extensions) can release normally; if source push and website updates are still needed, they are performed manually in the repository.
- Adapts to projects whose mainline is master: the main branch name is resolved from the project's actual state (main first, falling back to master when only master exists locally), and creating a release no longer fails with a `git rev-parse` error; behavior is unchanged for projects that have a main branch. Existing release run records (including old-phase data) are read and displayed as-is, without migration.

### Version Plans

- Completed entries with no linked commits can still be included in a version: such entries are no longer grayed out in the candidate panel, an inline hint reads "No linked commits (can still be included in the version)", and "Select All" no longer skips them; cherry-pick merge automatically skips their commit-merge step, and the version's linked-entry list and the release documents include the entry as usual, showing a "No linked commits" empty state.

### Bug Fixes

- After a version plan is released, both the list and the right-side detail consistently show a "Released" label instead of incorrectly showing "Merged"; modification entry points such as edit, delete, and merge for released versions are uniformly grayed out with the reason explained.
- Interface times are now displayed uniformly in the browser's local time zone instead of UTC.
- AI summarization prompts are generated according to the release plan's language set: single-language projects are no longer required to insert a language-switch line, while multi-language projects keep cross-linking across the language set.

## 1.0.0 First Baseline Release

The first official release, covering the complete pipeline from requirement registration to version release, with 199 requirements and 226 bug fixes merged in total.

### Requirements Board

Requirements and bugs are managed across their full lifecycle under six statuses: Pending Acceptance, Accepted, Planned, In Development, Pending Test, and Done. Creating an entry supports screenshot upload with double-click zoom and a one-step "Create and Accept"; both creation and deletion are synchronously committed to Git for the record. The list–detail split layout, tabbed detail views, and quick browsing between adjacent entries support search, sorting, pagination, bulk accept and move-to-plan, editing and deletion, and entry-ID copying; the Done list shows the most recent 100 entries by default, with older entries located via search. When an in-development entry hits a decision pending a human, the supplementary-decision entry point appears in the requirements list in real time; pending-test entries can be sent back to Planned by a human for re-queuing.

### AI Task Board

AI analysis automatically completes the description and acceptance criteria for accepted entries, producing an interactive demo when the UI is involved; up to 3 subagents can analyze in parallel, and once confirmed, entries can automatically move into the plan (manual by default).

AI development works through the planned queue entry by entry — claim, test-first, implement, report — and the system automatically commits each entry's changes to the dev branch for human acceptance. Blocked entries go to the pending manual confirmation area and resume once the human supplies the missing decision; when automatic commits have omissions or attribution questions, the entry is held pending confirmation, with a diff-comparison page to assist review. Project-level task management and a global task overview across projects are also provided.

### Release Board

The "Release" module advances in five steps: "Select Entries & Commits → Cherry-pick Merge → Documentation & Translation → Documentation Merge → Release". Checking an entry automatically links all commits that should be attributed to it; the selected commits are deduplicated by hash and merged into main in Git topology order, shared commits are merged only once, commits with no effect on the merge are clearly distinguished, and conflicts are reported with file-level detail. After features are merged, documentation is written based on the actually merged content: the default language is first summarized by AI and reviewed by a human file by file (optionally assisted by AI proofreading), other languages are reviewed file by file after AI translation, and commits are unlocked once all files pass; after documentation is separately merged into main, the results of the two manual actions — pushing to the remote and updating website materials — are each verified.

The "Overview" tab of a version plan supports AI refinement and in-place editing, and versions can be deleted; branch browsing provides a branch list, commit-tree visualization with search, plus remote sync and branch push.

### Command Board

The "Commands" tab: `atb` CLI commands are presented as buttons grouped by category — fill in parameters and run them right on the web page with the full output echoed back, a second confirmation for high-risk commands, and the whitelist delivered by the server; "Recent Runs" keeps the latest 10 entries deduplicated by command, and clicking one refills its parameters. Commands not covered by dedicated pages, such as `serve` and `rebuild`, can be used without a terminal.

[返回 README](./README_en.md) · [功能说明](./FEATURES_en.md) · [上手教程](./GUIDE_en.md) · [设计文档](./DESIGN_en.md)
