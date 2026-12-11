# Changelog

[中文](./CHANGELOG.md) | [English](./CHANGELOG_en.md)

## 2.0.1 Clarifying the Path from Pending Test to Release Completion

This release is a cleanup pass along the release line: pending-test entries now show whether their code has been merged, entries complete automatically when a release succeeds, and publishing to npm supports two-factor authentication. A total of 9 requirements and 4 bug fixes were merged.

### Pending Test, Completion, and Cancellation

- **Pending-test entries distinguish "Merged" from "Not merged"**. List cards and details show a badge: entries whose code has been merged back to dev are "Merged"; those not yet merged, still being merged, or whose merge failed are "Not merged". Not-merged entries can still be returned to Planned or returned to Accepted (returned for analysis).
- **Merged entries can no longer be returned; use "Cancel merge" instead**. The code is already on dev, so returning the entry would leave the board status out of sync with the code. After clicking "Cancel merge" and choosing a reason (unreasonable requirement / unreasonable implementation / insufficient quality), the system creates two pending-acceptance requirements: one that reverts all of the entry's commits, and one that copies the original entry's content and states the reason. The terminal commands `atb status <编号> planned` / `accepted` are likewise rejected for merged entries.
- **Pending-test entries no longer offer "Confirm completion"**. The board button, `atb status <编号> done`, and the status API all block the action; entries are instead completed automatically by the release flow (see below).
- **Completed entries can no longer be "rejected from done"; use "Cancel publish" instead**. It works like "Cancel merge": after choosing a reason, the system creates one revert requirement and one copy requirement, and the original entry stays completed. `atb status <编号> in-progress` is likewise rejected for completed entries.

### Version Release

- **Release candidates are now entries that are "merged while pending test"**. When creating a version or adding entries, only entries whose code has been merged back to dev and that are not yet part of another version plan are listed; checking one automatically links its commits. Completed entries no longer appear as candidates. When the candidate list is empty, the panel explains whether no entries have been merged yet or all have already been included in version plans.
- **Entries complete automatically after a successful release**. When the release action marks the version plan as "Published", entries still pending test in this version are automatically set to completed, and the entry history records "completed automatically on successful release". From then on there is only one path to completion: merge back to dev → include in a version → release succeeds.
- **Publishing to npm supports two-factor authentication**. When an npm account has two-factor authentication enabled, npm rejects the upload and the release page shows an "npm requires two-factor authentication" panel offering two options:
  - **Web verification**: the board provides npm's verification link; once you complete verification in the browser with a security key, the upload continues automatically. The wait can be canceled and defaults to a maximum of 10 minutes.
  - **One-time code**: enter the code from your authenticator app and the board re-uploads with it; if the code is wrong or expired, you can retry with a new one.

  Both options rerun only the npm step, without repeating tests, pushes, or packaging; the verification link and one-time code are never written to disk.
- **Correction to the earlier description of "Publish"**: the release action actually runs, in order, full tests on main (when the project has a test script) → push main → push dev → mark the version plan as published → publish to npm (when the project has an npm registry configured; projects with a `package.json` first get their version number written back and are packaged). The 2.0.0 entry's statement that "no remote pushes are performed" no longer matches current behavior; this entry is the authoritative description.
- **The settings page retires "Website configuration"**. Settings now contain only four categories: task workflow, store target, Git workflow, and data layout. Previously entered website configuration data is kept as-is, but no feature uses it anymore.

### Interface

- **Feedback supports screenshots**. The "Feedback" panel in the top bar accepts pasted or uploaded images (up to 9 images, 8 MB each), which are submitted with the feedback and saved as attachments in the generated requirement or Bug.
- **The beta board's tab title carries "beta"** (e.g. "Agent Team Board beta"), so it can be told apart from the production board at a glance; the default-mode title is unchanged.

### Engineering and Stability

- Scheduled tests no longer run mutation testing: when due, they first run static checks, then the full test suite with coverage, tracking branch coverage and per-case durations (with an alert when coverage drops or a case exceeds 2 seconds). The 2.0.0 entry's "mutation testing added" no longer applies.
- Automated tests use a controllable clock throughout: polling, timeout, retry, and similar scenarios advance time within the test itself instead of relying on real waiting, reducing flaky failures; lint checks enforce this pattern.
- `scripts/lib` re-enables the internal library import boundary check: lint reports an error when a file inside the library imports a local module from outside it.
- Fixed 4 bugs: a failed npm publish now shows npm's actual error (no longer truncated by the package file manifest); when the same version was published manually outside the board after an npm failure, "Query version" can now close it out properly; completed entries no longer leave uncommitted docs behind in the board directory; re-claiming an entry after it was returned and parked no longer reuses an outdated baseline commit.

## 2.0.0 Dedicated Workspaces and a Hardened Close-Out Flow

This release makes the "AI analysis → AI development → close-out and merge-back" chain more reliable, with a total of 72 requirements and 147 bug fixes merged. The main changes are as follows.

### Dedicated Workspaces and Close-Out

- **Every entry in development gets its own dedicated workspace**. After an entry is claimed, the system checks out a copy of the code at `<项目目录>-worktrees/<条目编号>/` (working branch `atb/<条目编号>`), and the AI writes all changes there. On report (`atb report`), the system first saves the current state and syncs dev, then merges this entry's changes back; only after the merge-back do the changes appear in the main directory where the board lives. The old attribution scheme of "snapshotting the workspace at claim time and diffing at report time" is retired along with it.
- **Automatic verification before and after the merge-back**. Before merging back, the linked test cases are re-run against the synced code; after merging back, they are verified again and the results are written into the entry detail's "Self-Test Report", so there is no need to go back to the terminal and re-run during review.
- **The scene is not lost when close-out fails**. If the merge-back fails (conflicts, related uncommitted changes in the main directory, and so on), the changes are committed to the bookmark branch `atb/parked/<条目编号>`, the workspace directory is kept, and the entry moves to pending manual confirmation. When a confirmed test case itself looks wrong, use "Return to Accepted (send back for analysis)" to send the entry through AI analysis again.
- **Entry documents are committed automatically when moved into the plan**, so uncommitted documents are not mistaken for stale changes or rejected by Git during the merge.
- **Writes to the wrong place are blocked or flagged**: the executor works in the entry workspace, so source code mistakenly written into the main directory is intercepted by the guard, and leftover files remaining in the main directory are pointed out at report time.
- **Deleting an entry also cleans up the associated workspace**; when the workspace still has uncommitted changes or unmerged commits, deletion is blocked first and the reason is explained.
- Batch AI analysis and AI development no longer stall the whole batch when they hit an entry that needs manual confirmation; later entries keep being dispatched.
- The new-entry panel prominently shows the target project at all times, so entries are not created in the wrong project.

### Protecting Test Cases, Leaving Verification to the Machine

- AI analysis first numbers the spec items one by one in the entry description, then derives test cases. When analysis results and development work are reported, the system checks that "every spec item has a corresponding test case"; mismatches are sent back with the missing numbers called out.
- When AI analysis reports "refinement done" (`atb refine done`), the system automatically checks three things: the test-case reference blocks are fully registered and parseable, lint passes, and the cases were actually run and are red. If there genuinely are no red cases, a reason must be stated and handed to a human for review.
- The requirement's basic-info panel shows the most recent test-case run, distinguishing "expected red", "declared not run", and "no record".
- When AI development is reported, modifying or deleting confirmed test cases is blocked; cases added during development must be registered back into `test-cases.md` so that "Run all" does not miss them.
- When this repository is on a local branch other than dev / main, source code can be modified without a claim lock.

### Scheduled Tasks and Mutation Testing

- The "Tasks" module gains a "Scheduled Tasks" tab. When a cron expression comes due, if the project is idle, the board backend automatically runs `npm test`; failing cases are re-run automatically, and cases that still fail get a Bug filed automatically (the same case is not filed twice). Claiming is paused while a run is in progress, and runs can be stopped manually; results can be viewed in the "Scheduled Test Results" area of the top-bar "Global" panel, and "Run Now" triggers an immediate run.
- Mutation testing is added: cases merged that day are verified against a baseline of yesterday midnight, and cases that fail the full run yet pass after mutation get a Bug filed automatically, preventing useless cases from landing together with the implementation.
- Entries claimed manually (`/dev`) also count as in flight, and scheduled tests yield to them before starting.

### Entry Details and Code Review

- The details tabs moved above the title; when an entry carries `ui-demo.html`, a "UI demo" tab appears so it can be operated right inside the details.
- The "Test cases" tab renders as Markdown; cases referencing source code are shown as cards that can be run individually or all at once, and on failure you can jump quickly to the next case.
- "Pending confirmation" content in the description and design docs is highlighted; the details copy button now uses an icon; commit status is collapsed by default and Git data is read only when expanded; the pending-manual-confirmation panel offers one-click "Copy issue and context".
- Search and sorting tools moved to the bottom left, and the homepage tagline was removed.
- **Code review**: clicking "Code review" in basic info generates a report (case statistics → coverage → standard error output), and uncovered lines can be viewed in place against the source; the report lists changes to tests, requirement docs, configuration, and public interfaces commit by commit. The test-case change details show case specifics and code changes in separate boxes, with diffs aligned by position. The dependency and model items of the old "Batch execution settings" are retired, and the original spot now holds the code review report summary.
- Test runs from "Re-verify" and "Confirm and continue" show exactly which case is running and run only the cases this entry involves, no longer the full suite.

### Installation and Distribution

- The command line, the board, and the plugin files for the three hosts ZCode / Codex / Claude Code are now delivered through a single npm package: pack with `npm pack`, install with `npm install -g <安装包路径>`, uninstall with `npm uninstall -g agent-team-board`.
- The old `atb cli install` / `uninstall` / `status` installation method is retired and prints migration hints when run.
- The distribution package no longer includes development-time directories such as `scripts/tests/`.

### Apple Beta Testing and App Store Release

- After selecting App Store as the "Store target" in settings, the version plan becomes six steps with "Beta testing" inserted after "Doc merge"; the release page gains a store release section, and release checks add an "ASC store status" item.
- The Beta testing tab pushes builds to App Store Connect (TestFlight): a default `ExportOptions.plist` is generated automatically when missing; signing capability is pre-checked before building and signing errors come with handling guidance; after a successful upload the next step is suggested, the version number is locked to the version plan's version number, What's New is taken automatically from the project CHANGELOG, and after bug fixes with a new build number you can upload again.

### Engineering and Stability

- The test foundation migrated to litenvi-node and lite-ai-agent: black-box cases driven by a real browser are grouped by business directory with gaps filled, and old cases that are already covered are retired; black-box case failures are no longer retried automatically.
- ESLint is introduced to carry the code boundary guards, and `npm test` runs lint first; settings gain an "adopt litenvi dependency" switch.
- The code, docs, and test cases of the already-hidden Discussion, Files, Marketing, Release, and Growth-data modules were removed.
- 147 bugs were fixed, covering close-out boundaries, board performance and loading stalls, time and timezone display, and more.

## 1.0.1 Release Module Fix Patch

A patch release focused on simplifying the release flow and fixing defects, with 2 requirements and 4 bug fixes in total.

### Simplified Release Flow

- The release action is now just "check → second confirmation → update version plan status": main/dev are no longer pushed to the remote and the website repository is no longer built; once the second confirmation passes, the version plan is only marked as "Published" (the publish time is taken at the moment of confirmation; publishing is irreversible and the version plan becomes view-only). The release plan shrinks from 3 steps to 1, the release button is no longer disabled because the "website repository is not configured", and projects in non-Web-App forms without a package.json (such as Chrome extensions) can release normally; source pushes and website updates, if still needed, are done manually in the repositories.
- Adaptation for projects with a master trunk: the main branch name is resolved from the project's actual state (preferring main, falling back to master when only master exists locally), so creating a release no longer fails with a `git rev-parse` error; projects with a main branch behave unchanged. Existing release run records (including old stage data) are read and displayed as-is, with no migration.

### Version Plan

- Completed entries without linked commits can still be included in a version: such entries are no longer grayed out in the candidate panel, an inline hint reads "No linked commits yet (can still be included in a version)", and "Select all" no longer skips them; pick-and-merge automatically skips their commit merge actions, and the version's linked-entry list and release docs include the entry normally and show a "No linked commits yet" empty state.

### Bug Fixes

- After a version plan is published, both the list and the right-side details show a "Published" label uniformly instead of the mistaken "Merged"; edit, delete, merge, and other modification entries for a published version are uniformly grayed out with the reason explained.
- Times in the interface are displayed uniformly in the browser's local timezone instead of UTC.
- AI summary prompts are generated according to the release plan's language set: single-language projects no longer require a language-switch line, while multilingual projects keep cross-linking per the language set.

## 1.0.0 First Baseline Release

The first official release, covering the complete chain from requirement registration to version release, with a total of 199 requirements and 226 bug fixes merged.

### Requirement Board

Requirements or Bugs are managed through their full lifecycle in 6 states: pending acceptance, accepted, planned, in progress, pending test, and completed. Creation supports screenshot upload with double-click zoom and one-step "Create and accept"; both creation and deletion are committed to Git for traceability. The list and details are split into columns with tabbed details and quick prev/next browsing, supporting search, sorting, pagination, bulk acceptance and move into the plan, editing and deletion, and copying entry IDs; the completed list shows the most recent 100 items by default, and earlier entries are located via search. When an in-progress entry needs a human decision, the decision entry appears in the requirement list in real time; pending-test entries can be returned to Planned by a human to re-queue.

### AI Task Board

AI analysis completes the description and acceptance criteria for accepted entries, producing interactive demos when the UI is involved; up to 3 subagents can analyze in parallel, and after confirmation entries can move into the plan automatically (manual by default).

AI development implements the planned queue one entry at a time: claim, test first, implement, report — the system automatically commits this entry's changes to the dev branch for human acceptance. Blocked entries enter the pending-manual-confirmation area and resume after a human supplies the decision; when an automatic commit has omissions or its attribution is in doubt, it is suspended pending confirmation, with a diff page to assist verification. Provides project-level task management and a cross-project global overview of tasks.

### Release Board

The "Release" module advances through five steps: "select entries and commits → pick and merge → docs and translation → doc merge → publish". Checking an entry automatically links all commits that belong to it; the selected commits are deduplicated by hash and merged into main in Git topological order, shared commits merge only once, commits that do not affect the merge are clearly distinguished, and conflicts come with file-level details. After features are merged, docs are written based on what was actually merged: the default language goes through AI summarization followed by human per-file review (optionally assisted by AI proofreading), the other languages go through AI translation followed by per-file review, and committing unlocks once everything passes; after the docs are merged into main separately, the two human actions — pushing to the remote and updating website materials — each verify their own result.

The version plan's "Overview" tab supports AI refinement and in-place editing, and versions can be deleted; branch browsing provides a branch list, commit tree visualization, and search, and can sync the remote and push branches.

### Command Board

The "Commands" tab: `atb` CLI commands are presented as buttons grouped by category, with parameters filled in and executed in the web page and full output echoed back, second confirmation for high-risk commands, and the whitelist delivered from the server; "Recent runs" keeps the most recent 10 entries deduplicated by command, and clicking one refills the parameters. Commands not covered by dedicated UIs, such as `serve` and `rebuild`, can be used without a terminal.

[Back to README](./README_en.md) · [Features](./FEATURES_en.md) · [Getting Started](./GUIDE_en.md) · [Design Doc](./DESIGN_en.md)
