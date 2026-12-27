# Changelog

[中文](./CHANGELOG.md) | [English](./CHANGELOG_en.md)

## 2.0.3 Release Hardening and Settings Consolidation

This release addresses real-world issues found after 2.0.2: the npm upload is handed back to the terminal, the manifest diff and code review share one set of path categories, and changes to files that could be quietly loosened now require human confirmation before they merge back. A total of 26 requirements and 71 bug fixes were merged.

### Release

- **Step 13 no longer uploads to npm automatically**. When the release target is NPM, the step stops at "Waiting for manual upload" and the page shows a copy-ready upload command. After you upload from a terminal (login and two-factor authentication are handled right there), click "Query version": the board checks the npm registry and closes out the run; if the registry does not have the version yet, it says so and keeps waiting. The two-factor panel, verification code, web verification, and "Re-upload npm package" entry are all retired.
- **The release module has a feature flag**. Off by default in standard mode (installed via npm), on by default in beta mode (run from source); switch it explicitly under "Settings → Feature flags" and the choice is saved, and when it is off the "Release" tab is hidden from the top navigation.
- **Auto-completion at release can be redone**. Entries skipped because their documents were uncommitted are listed on the release page with the reason; once the documents are committed, click "Redo auto-complete" to finish them without waiting for the next version.
- **Stricter pre-release checks**. Uncommitted non-entry documents in the repository are called out and block the pre-release check; when merging dev into main conflicts, the page lists the conflicting files instead of only "git merge failed".
- **The manifest diff groups changes four ways**: SKILLS files, config files, product docs, and public interface files. The classification rules and manual entries are maintained under "Settings → Project directories", and code review reads from the same place. The default rules follow Shell wrappers such as `bin/atb` to the real entry point (`scripts/atb.mjs`), and the "Public interface files" row reads the package.json bin entries by default; protected files are marked in the list. The "Add file" entry moves to settings — clicking it only shows a pointer — and "Copy analysis prompt" includes manually declared categories.

### Merge-Back and Workspaces

- **Protected paths**. A project can list files that AI must not change quietly (hook configs, lint rules, guard fixtures, etc.) in `arch/protected-paths.json`. When a change hits the list, or the list file itself is changed, the board does not merge back automatically: a human confirms the diff first. Changes to `package.json` and ESLint config are likewise confirmed by a human before pre-merge verification, instead of being swapped for another file during verification.
- **Merged entries show "Full test running"**. After AI development merges back to dev, the board starts a full test run; while it runs the affected entries carry a "Full test running" badge, which disappears once the result is recorded. Entries developed concurrently are merged back serially by the merge-back agent.
- **Dependency local-debug is more reliable**. Switches show the actual link state on disk; turning one library on no longer removes another's link, and switches turn off cleanly. After installing dependencies inside an entry workspace, run `atb deps sync <itemID>` to align the libraries under debug. New `atb deps list` and `atb deps debug <lib> --on|--off` commands share the channel with the settings page.
- **Public interface manifest**. The stack's public interfaces (stack directory contract methods and language-router exports) are recorded in `arch/stack-public-api.json`, and lint keeps the manifest, router exports, and stack objects consistent; `arch/` is a protected path. Adding, changing, or removing a public interface must be proposed in the requirement's analysis phase — development may not do it on its own.

### Settings and Board

- **New "Project directories" settings section** manages the project's path categories in one place: test code, build code, UI code, and SKILLS files (these four follow `eslint.config.mjs` and are read-only here), config files, product docs, and public interface files (recognized by default rules, with manual additions), plus protected paths (read-only). The manifest-diff extra files, test directory, and protected-paths sections formerly under "Task workflow" move in. Settings sections are now: Task workflow, Project directories, Scheduled release, Dependency debug, Release target, Git workflow, Data layout, Feature flags.
- **Only one board service instance at a time**. Starting the service while another instance is running on a different port fails outright, naming that instance's port, PID, and launch mode — no more two half-connected boards. `atb serve` output gains a "Version:" line; when an existing instance is reused it shows the version that instance actually runs.
- **Code review**: the config-file scope now matches the manifest diff; the summary adds a "SKILLS files" change category; attachment JSON under the board data directory is no longer counted as a config change.

### Swift and atb-lintest

- ATB runs and verifies scoped Swift tests through `atb-lintest`, with batch calls filtered per its actual contract (named `indexes` / `lints` / `tests` config and `--filter`); an Xcode project that declares litenvi-swift only in `project.pbxproj` is no longer classified as V1.
- Zero-match confirmation at merge-back and close-out is more accurate: cases with `@Test` titles and parameterized cases ("with N test cases passed") are recognized; assertion failures, compile failures, and "no case executed" are reported separately, and compile error output is kept.

### Engineering and Stability

- Upgraded atb-eslint-plugin to a release with the four-element check, and migrated existing test comments to method-level "scenario / input / expected / ticket" comments.
- Fixed 71 bugs, focusing on: red full-suite runs on dev from the guard, hook, and mock-agent clusters (dangling fixture dependencies under the workspace layout), entries that could not merge back because pre-merge verification swapped `package.json` / ESLint config, several boundaries in release checks and auto-completion, scrolling and refresh issues in the manifest diff tab, scheduled-test manual termination killing the child process group through the process facade (no longer risking a real process whose PID collides via a raw `process.kill`), and malformed case-reference blocks in entry documents being called out one by one during concurrent merge-back instead of crashing it on JSON parsing (merge-back failures keep the full stack trace and name unmerged entries).

## 2.0.2 Merged Status and Release Pipeline Rework

This release promotes "Merged" to a standalone status and straightens out the stretch after code is merged back: an entry is set to "Merged" automatically the moment its code lands on dev and becomes a release candidate; release management is reorganized around "version number + stability" — a release-check requirement is created automatically once a version turns stable, and the release actions are consolidated into a one-click 13-step checklist. A total of 47 requirements and 105 bug fixes were merged.

### Status and Release

- **"Merged" is now a system-exclusive, standalone status**. The moment code is merged back to dev, the entry is set to Merged automatically (neither humans nor agents can set it directly) and the board columns become "In development | Merged | Completed", without the old "Pending test" column that mixed two kinds of entries; the "Merged / Not merged" badges are gone too — entries that were reported but not yet merged back simply stay in the In-development column. Merged entries can no longer be returned; use "Cancel merge" to abandon a merge. The "Confirm completion" action is gone — entries complete automatically when their release succeeds.
- **Version plans are organized by version number**. Creating a version only asks for the version number; the scope is taken automatically from all currently merged entries not yet in another plan, and frozen for the record when you click "Publish" — published plans are read-only. Version tabs show the plan ID and version number directly, and each plan has four tabs: Overview, Manifest diff, Release, and Items.
- **Release checks are created from stability**. When a version turns from unstable to stable, the board automatically creates a release-check requirement (accepted on creation); AI development writes the version number into dev in advance and reviews the release documents checklist by checklist. Publishing no longer writes back the version number.
- **Publishing runs a one-click 13-step action checklist**. Clicking "Publish" runs, in order: four checks (version number written into dev, dependency versions published to the package registry, version number consistent with the remote, dev clean), then full tests on dev / main (failing cases are auto-retried once) with local packing, merge dev into main, tagging, pushing, marking the version plan as published, and publishing to the release target. Any failing step stops the run and keeps later steps unexecuted; retries resume from the failed step and never redo succeeded steps. The pre-check and confirmation dialogs are gone.
- **The old multi-step release wizard is retired**. The previous "pick & merge → docs & translation → docs merge → release" flow and its tabs are gone, replaced by the version plan and the 13-step checklist; release documents are reviewed and translated as part of the release-check requirement, on dev.
- **Manifest diff**. Against main as the baseline, this version's changes are grouped into config changes / public API changes / product-document changes, with a file list on the left and the diff on the right; unrecognized files can be added manually (persisting across versions), and one click copies a prompt you can send to an AI agent to analyze this version's changes and their impact.
- **npm upload wrap-up**. npm failures now tell "invalid login credentials" apart from "package / version not found" (a 404 is followed by a login-state query to classify it), and credential failures are called out with guidance to log in from a terminal and click "Retry"; the two-factor panel gains "Query version" and "Retry" actions; when Git publishing succeeded but the npm upload was skipped, you can query the registry and re-upload the original run's package. Pushed and published steps now link to the remote addresses directly.

### Stack Support (Work in Progress)

- **Stack-related capabilities are resolved through a "stack directory"**: release, testing, coverage, and packaging take their capabilities from the stack the project declares; the guide for onboarding a new language lives at `skills/references/stack-support.md`. **Support for TypeScript and Swift projects is still being verified and is not a supported capability in this release**; related entry points may change or be unavailable.
- A project can declare its ATB language explicitly in package.json (`"atb": { "language": "js" }`) to avoid being mis-detected as TypeScript merely because a dependency ships it.
- The MEIT (mock environment) switch and the stack whitelist are retired: tests run against real logic, with no mock-environment tier.

### Board and Items

- **The browser tab title shows only the current project name**, without ATB or beta markers.
- **Code review reports are richer**: the summary adds product-document change statistics and code added / modified / deleted line counts (source code only, excluding config and tests); the config-file scope matches the manifest diff.
- **Concurrency of AI analysis and AI development is configurable in settings** (default 3, minimum 1, maximum 10).
- **Dependency local-debug mode**: settings can link litenvi-family dependencies to local copies for debugging, and links are restored automatically after dependency installs during merge-back.
- A version plan's changelog supports Markdown rendering and switches language with the interface language; the item overview shows the detailed explanation of amber statuses; the reply limit for pending decisions is raised to 2000 characters; entries with workspaces can be force-deleted.

### Engineering and Stability

- Scheduled tests auto-file bugs even for cases that fail on the first run and pass on rerun; full-suite results are judged by exit code, so a failed pretest lint is no longer recorded as a pass.
- Skills are read from `runtime/skills` and copied into projects; agents developing an entry can commit root product documents through compliant channels (in the main repo without a lock, or inside the entry's workspace while holding its claim lock, including local images referenced by the documents), and committed changes flow into dev with the wrap-up — managed projects additionally admit documents and config files inside the workspace.
- The board service is no longer blocked for long stretches by synchronous Git queries; close-out locks detect whether their holder is alive; fixes include close-out commits failing on non-ASCII paths and entry documents being committed automatically before AI analysis and development start.
- Fixed 105 bugs, focused on: status-machine and close-out boundaries, the release flow and the many failure modes of the npm upload path, scheduled-test false alarms and flaky cases, various wrong blocks and bypasses in the state guard, and test stability.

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
