# Features

[中文](./FEATURES.md) | [English](./FEATURES_en.md)

Applies to version: 2.0.3

## Requirements and bugs

Register issues in the Requirements module, fill in the description and acceptance criteria, and optionally attach screenshots; you can also use "Create and accept" to finish in one step. Creating or deleting an entry is committed to Git in sync for traceability. The creation panel shows the target project throughout, so entries never land in the wrong place when you switch between multiple projects. After a human accepts an entry and moves it into Planned (the system commits the entry documents automatically at that point), an Agent claims it for implementation; after the report, the system merges back automatically, and the moment the code lands on dev the entry is set to "Merged", then completed automatically when the release succeeds. Lists support search, sorting, and batch operations where the status allows, with the search and sorting tools at the lower left; the completed list shows the 100 most recent entries by default, and earlier entries can be located through search. When an in-development entry needs a human decision, the entry point for supplying that decision appears in real time as the board polls.

### Merged: release candidates

"Merged" is a standalone status and a system-exclusive one: only the system can set it, automatically the moment code is merged back into dev, recording "merged back to dev, automatically set to merged" in the entry history — neither humans nor agents can set it directly; merged entries are the release candidates. The board columns are "In development | Merged | Completed".

- **In development (not merged)**: entries that have been reported but are not yet merged back, are being merged, or whose merge-back failed stay in the in-development column; you can send them back to Planned or back to Accepted (return for analysis) to redo analysis and development.
- **Merged**: cannot be sent back. To abandon this merge, click Cancel merge and pick a reason (unreasonable requirement / unreasonable implementation / insufficient quality); the system then creates two requirements pending acceptance — one reverts all commits of this entry, and the other copies the original entry content and states the reason. The original entry stays unchanged.
- **No "Confirm completion"**: the board button, the terminal command `atb status <ID> done`, and the status API all block the action; completion is handled only automatically by the release flow.

### Completed

For completed entries the code has been merged back into dev and shipped with a release, so completion cannot be overturned (the terminal command `atb status <ID> in-progress` is rejected as well). To roll back, click Cancel publish, which works the same way as Cancel merge: after choosing a reason, the system creates one revert requirement and one copied requirement, and the original entry stays completed.

When you delete an entry, its dedicated worktree and its dedicated test files are cleaned up along with it; if the worktree still has uncommitted changes or unmerged commits, the deletion is blocked and the reason is explained, and you can force-delete after acknowledging the risk.

The detail tabs sit above the title, where you can read the description, design, test cases, code review, and reports, switch between adjacent entries, and copy the entry ID. "To be confirmed" content in the description and design documents is highlighted; commit status is collapsed by default, and Git data is read only when you expand it; when the entry directory contains `ui-demo.html`, a "UI demo" tab appears and you can operate the demo right inside the detail view. Bugs are registered separately; when fixing one, the introduction source is recorded in the description and design for easy traceability.

### Test cases tab

The test case document (`test-cases.md`) is rendered as Markdown. Cases registered with "quote blocks" are displayed as cards together with the real source code; you can run a single case or "Run all" in document order, and results and errors appear next to the corresponding card, with the option to jump to the next failing case. After the AI analysis is reported, the basic info panel shows the most recent case execution status (expected red, declared as not run, or no record).

### Code review

Click "Code review" in the basic info area: the system runs the test files referenced by the test cases tab and generates a report divided into three sections — "Case statistics → Coverage → Standard error output" — committed automatically for traceability. In the uncovered list, you can view the corresponding source code and its context in place. The report lists changes to tests, requirement documents, SKILLS files, configuration, product documents, and public interfaces commit by commit (the config-file scope matches the manifest diff); the summary reports code lines added / modified / deleted (source code only, excluding config and tests) together with product-document change statistics; the "Test case changes" and "Configuration changes" details show case specifics and code changes in separate panes, with the differences compared by location. A summary of the code review report appears in the same spot in the basic info area.

## AI analysis and AI development

"AI analysis" completes the description and acceptance criteria for accepted entries and, when UI is involved, generates an interactive UI demo; "AI development" picks entries from the planned queue and performs claiming, testing, implementation, and reporting. The concurrency of both pipelines is configurable in settings (default 3, minimum 1, maximum 10). On the requirements page, the "▶ AI analysis" and "▶ AI development" buttons copy the main orchestration prompt with one click — paste it directly into your project's Agent session to start; the board provides execution records and task control entries. During a batch run, an entry that needs human confirmation is suspended on its own while the remaining entries keep being dispatched.

At the analysis stage, the specifications are numbered item by item first, and test cases are then derived from them. When AI analysis reports "refinement complete", the system automatically checks case registration, lint, and the red-light results; when either analysis or development reports, it verifies that every specification item has a corresponding test case, and mismatches are sent back with the missing item numbers called out. When AI development reports, modifying or deleting confirmed cases is blocked; new cases introduced during development must be registered back into the case document.

### Dedicated worktree

Once an entry is claimed, the system checks out a dedicated copy of the code for it: located at `<project-dir>-worktrees/<entry-ID>/`, with the working branch `atb/<entry-ID>`. All AI changes are written in this worktree, keeping the board's main directory clean.

- **Merge-back at closure**: when reporting, the system first saves the scene and syncs dev, then merges this entry's changes back. Before the merge, the associated cases are retested against the synced code; after the merge, they are re-verified, and a "self-test report" is provided in the entry details. After the merge-back to dev the board starts a full test run automatically; while it runs, the merged entries carry a "Full test running" badge, which disappears once the result is recorded.
- **Protected paths**: a project lists files AI must not change quietly (hook configs, lint rules, guard fixtures, etc.) in `arch/protected-paths.json` at the repository root. When an entry's change hits the list, or the list file itself is changed, the board does not merge back automatically — a human confirms the diff first. Changes to `package.json` and ESLint config are likewise confirmed by a human before pre-merge verification. The list is shown read-only under "Settings → Project directories"; to change its scope, edit the file directly and go through your Git flow.
- **Dependency local debug**: libraries under debug are linked locally only in the project root; after installing or reinstalling dependencies inside an entry worktree, run `atb deps sync <entry-ID>` (from the project root) to align the links into the worktree, otherwise the worktree resolves the published versions.
- **Parking**: if the merge-back fails (conflicts, related uncommitted changes in the main directory, etc.), the changes are committed to the bookmark branch `atb/parked/<entry-ID>`, the worktree directory is kept, the entry moves to pending human confirmation, and it can be claimed again to continue once resolved.
- **Return for analysis**: when a confirmed case itself seems wrong, choose "Return to Accepted (return for analysis)"; the entry goes through AI analysis again and the worktree is parked.
- **Writing to the wrong place**: executors use the worktree as their working directory; source code mistakenly written into the main directory is blocked by the guard, and leftover files left in the main directory are flagged at reporting time.
- **In-flight preview**: the entry details can switch to show the content in the worktree that has not yet been merged back.

When a human decision is needed, the question enters the pending human confirmation area, where you can take it elsewhere for discussion with one click of "Copy question and background"; a human supplies the decision and resumes the work. "Re-verify" and "Confirm and continue" run only the cases this entry involves, showing exactly which case is running as it goes. The global task view aggregates active tasks across projects; the task ledger is stored on this machine.

The automatic merge-back after development completes goes only into the local dev branch; it does not amount to human acceptance, and nothing is pushed to the remote automatically.

## Scheduled tasks

The "Scheduled tasks" tab in the Tasks module lets you configure multiple cron rules for a project (five fields "minute hour day month weekday", interpreted in the time zone of the machine running the board service). When the time arrives and the project is idle, the background first runs static checks (`npm run lint`), then runs the full test suite with coverage (failing cases are rerun automatically, up to two rounds); if the project has in-flight AI tasks, entries pending human confirmation, or manually claimed entries, the run is deferred until the project is idle. Failing cases are rerun automatically; cases that still fail, that fail the static check, or that fail on the first run and pass on rerun all get a Bug filed automatically, and the same case is never filed twice. Claiming is paused during a run; you can stop it manually, or click "Run now" to execute once immediately.

The full test run also tracks branch coverage and case execution time: an alert fires when branch coverage is lower than the project's most recent successful run that collected coverage, and when any case takes over 2 seconds. Earlier mutation testing records remain viewable read-only; new runs no longer perform mutation testing. Results can be viewed in the "Scheduled test results" area of the "Global" panel in the top bar.

## Release

The Release module is organized around "version number + stability". Version tabs show the release plan ID and version number directly (for example, BLD-20261226-001 · 2.0.3); "＋ New version" only asks for the version number, and the scope is taken automatically from all currently merged entries. Each release plan's detail has four tabs:

- **Overview**: creation time, plan status, and version stability, plus the changelog excerpt referenced from the project's CHANGELOG (rendered as Markdown and switching language with the interface language; when the CHANGELOG has no section for that version yet, it shows "changelog entry not generated yet").
- **Manifest diff**: against main as the baseline, this release's changes are listed in four groups — SKILLS files, config files, product docs, and public interface files — with a file list on the left and the diff on the right, and protected files marked. The grouping comes from the category entries under "Settings → Project directories" (defaults and manual entries): recognition rules come from the project's stack defaults, the "Public interface files" group reads the package.json bin entries by default (Shell wrappers such as `bin/atb` are followed to the real entry point), and files the rules miss are added manually under "Settings → Project directories" (persisting across versions, removable). One click copies a prompt (including manually declared categories) you can send to an AI agent to analyze this release's changes, their user impact, and the requirements they came from.
- **Release**: one click runs the 13-step action checklist (see below).
- **Items**: unpublished versions list the currently merged entries automatically; published versions read the scope frozen at release time.

### Release module feature flag

The Release module's visibility is controlled under "Settings → Feature flags": off by default in standard mode (installed via npm), on by default in beta mode (run from source); an explicit choice is saved as selected, and when it is off the "Release" tab is hidden from the top navigation.

### Release check

When a version turns from unstable to stable, the board automatically creates a "release check" requirement (accepted on creation) for AI development to handle three things from the checklist: write the version number into every version-bearing location in the project (package.json, the lockfile, and the existing host plugin manifests) and commit it to dev; review the release documents one by one (README, GUIDE, CHANGELOG, FEATURES, AGENTS, DESIGN, and their language variants, with CHANGELOG gaining the section for this version and exactly one license text kept at the root); and record the conclusions in the requirement's test report for traceability. Other product documents at the repository root are reviewed the same way (for this project, the command-line reference). The version number therefore sits on dev in advance, and the release actions no longer write it back. Publishing is initiated by a human clicking "Publish" on the board.

### One-click publish: the 13-step action checklist

On the "Release" tab, clicking "Publish" runs the thirteen steps in order, with no pre-check or confirmation dialogs; any failing step stops the run and keeps the later steps unexecuted, retries resume from the failed step, and succeeded / skipped steps are never redone.

1. Check the version number is written into dev;
2. Check the dependency versions are published to the package registry;
3. Check the project version number conflicts with nothing on the remote;
4. Check dev is clean (no in-flight AI tasks, no accepted, planned, or in-development entries, and no uncommitted non-entry documents);
5. Full test run on dev (failing cases are rerun once automatically);
6. Local package build on dev (artifacts are deleted on success);
7. Merge dev into main (dev cleanliness is re-checked before merging);
8. Full test run on main (failing cases are rerun once automatically);
9. Local package build on main (artifacts are kept);
10. Tag main with `v<version>`;
11. Push dev, main, and the tag;
12. Mark the release plan as "Released" (the scope is frozen into the version record; merged entries in this release are set to Completed automatically, recorded as "auto-completed on successful release"; entries skipped because their documents were uncommitted are listed on the release page, and "Redo auto-complete" finishes them once the documents are committed);
13. Publish the artifact kept by step 9 to the release target (for NPM, see the next section).

When the merge in step 7 conflicts, the page lists the conflicting files instead of only "git merge failed".

Pushed and published steps show the remote address as a clickable link. The failed step and its reason are shown on the page.

### Uploading to npm: waiting for manual upload

With the NPM release target, step 13 is not uploaded by the board automatically: the step stops at "Waiting for manual upload" (neither failed nor complete; the release plan was already marked Released in step 12), and the page shows a copy-ready upload command (`npm publish <package path> --registry <registry>`). Run it in a terminal — login and two-factor authentication are handled right there — then click "Query version": the board checks the npm registry (query only, no upload); finding the version marks step 13 complete and the run successful. When the registry does not have the version yet, or the query fails, the board says so and keeps waiting; you can query again.

### Release targets

Under "Settings → Release target" you choose where the project ships: App Store, NPM, or "Not applicable". Publishing runs the same 13-step checklist for every release target — choosing App Store does not change the checklist structure; the difference is at step 13, where App Store completes with the local version package while the actual App Store upload is verified separately in the matching Apple project; if App Store Connect credentials are not detected, configure them first (credential contents never enter board data or logs). With the NPM target, step 13 stops at "Waiting for manual upload" (see above) and completes with the local version package without uploading when no npm registry is configured; with "Not applicable", step 13 skips publishing and every other step runs as usual.


## Command execution

The Commands module presents `atb` CLI commands as buttons grouped by data & dispatch, entry lifecycle, batch development, execution receipts, human decisions, and more: pick a command, fill in the parameters as prompted, preview the full command, and execute it — output, exit code, and duration are displayed right away. High-risk commands require a second confirmation before running; side-effect commands such as `serve` come with an impact note. "Recent runs" keeps 10 entries deduplicated by command; click one to refill the parameters and rerun quickly. Commands are delivered through a server-side whitelist and apply only to projects on this machine.

## Feedback

When managing non-ATB projects in default mode, the Feedback button in the top bar files requirements or bugs against the ATB project. In the panel you can paste images or click "Upload images" to pick files — up to 9 images, 8MB each — with "View image" and remove supported; after submission, screenshots are saved as-is as entry attachments, and bug entries still attach logs as before. If submission fails, the title, description, and screenshots are preserved, and retrying after a fix does not create duplicate entries.

## Multi-project management and settings

One local service manages multiple projects: you can add, switch, and remove projects, and nonexistent directories are detected. The board is used mainly through the browser (port 8888 by default). Only one service instance may run on a machine at a time: starting the service while another instance runs on a different port fails outright, naming that instance's port, PID, and launch mode. `atb serve` output includes a "Version:" line; when an existing instance is reused it shows the version that instance actually runs. It supports Chinese and English interfaces, keyboard shortcuts, and view restoration after refresh, interface times are shown in the browser's local time zone, and the browser tab title shows only the current project name. Settings come in eight sections: Task workflow, Project directories, Scheduled release, Dependency debug, Release target, Git workflow, Data layout, and Feature flags.

- **Task workflow**: the AI analysis / AI development concurrency (1–10 each, default 3), the V1 / V2 mode, the test runner, and related configuration. The V1 / V2 mode defaults to "follow project dependencies": when the project manifest declares a litenvi-family dependency, V2 applies — AI analysis produces executable failing tests and AI development implements against the confirmed cases, verified by lint plus this entry's related tests only; without the declaration, V1 applies — analysis fills in the entry documents and development writes failing tests first and then implements.
- **Project directories**: manages the project's path categories in one place; both the release manifest diff and code review read from here. Test code, build code, UI code, and SKILLS files follow `eslint.config.mjs` (read-only on the page); config files and product docs are recognized by default rules and can be added manually; public interface files read the package.json bin entries by default (Shell wrappers such as `bin/atb` are followed to the real entry point) and can be added manually; protected paths are shown read-only — the list lives in `arch/protected-paths.json` at the repository root, so edit that file directly and go through your Git flow to change its scope.
- **Feature flags**: controls the Release module's visibility — off by default in standard mode, on by default in beta mode.
- **Dependency debug**: links a project's dependencies to local development directories per project (Node via `npm install --no-save`, SwiftPM via `swift package edit`); links are restored automatically after dependency installs during merge-back and release, and the switches show the actual link state on disk.

## Installation and upgrades

The command line, the board, and the ZCode / Codex / Claude Code plugin files are delivered by the same npm package. Run `npm pack` in the release package directory to get the package file, then run `npm install -g <package-path>`; to uninstall, use `npm uninstall -g agent-team-board`. The old `atb cli install` installation method has been retired and shows a migration hint when run. The distribution package does not include the development-phase test directory.

## Files and data

Entry documents live in `agent-team-board/data/` and are managed with the project's Git.

Status, configuration, the execution ledger, and the entry worktree registry live in `agent-team-board/runtime/`; the data stays local. An entry's dedicated worktree sits in `<project-dir-name>-worktrees/` at the same level as the project directory.

[Back to README](./README_en.md) · [Changelog](./CHANGELOG_en.md) · [Getting started guide](./GUIDE_en.md) · [Design document](./DESIGN_en.md)
