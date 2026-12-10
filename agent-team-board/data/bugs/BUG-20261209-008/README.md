# BUG-20261209-008 重放时一律跳过 .md 文件，把不是条目文档的 Markdown 也丢下了，后续提交改这些文件时冲突

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：BUG-20261208-004（归因过程见 design.md「引入来源」节；BUG-20261209-007 扩大了它的触发面）
- 创建：2026-12-09T07:55:00.488Z

## 现象

挑选合并有一种“定向重放”：提交冲突后，不走 Git 的默认合并，而是逐个文件核对，把文档文件跳过、只重放代码部分。

定向重放里判定“哪些文件跳过”的条件是**扩展名是 `.md` 就跳过**。它的本意是不让已删除条目的文档进 main，但范围过宽：技能文档、命令说明这些不是条目文档的 Markdown 也被跳过，不会进 main。

后果是，这些文件在 main 上要么不存在、要么内容落后。后面再有提交修改它们，就报冲突。

预演 2.0.0（临时克隆里跑，克隆已删除，仓库未改动）停在：

> REQ-20261031-001 f7611d0c：隔离合并冲突（冲突文件：skills/litenvi-refine/SKILL.md）

过程是这样的：

1. 前一个提交 `af9e3d59` 新建了 `skills/litenvi-refine/SKILL.md`，同时改了两个已经由文档合并带进 main 的技能文档。
2. 重放 `af9e3d59` 时，因为这两个文档冲突，走了定向重放。定向重放把**所有** `.md` 都跳过了，连同那个新建的 `skills/litenvi-refine/SKILL.md`。
3. 于是 main 上没有这个文件。
4. 下一个提交 `f7611d0c` 要修改它，main 上找不到，报冲突。

**影响范围**（所选提交里还没进 main 的）：23 个提交、下列文件会被跳过。

| 文件 | main 上现状 | 涉及提交数 |
| --- | --- | --- |
| `skills/litenvi-refine/SKILL.md` | 不存在 | 12 |
| `skills/litenvi-refine/references/node.md` | 不存在 | 4 |
| `skills/litenvi-refine/references/test-entry.md` | 不存在 | 4 |
| `skills/litenvi-refine/references/swift.md`、`plain-language.md` | 不存在 | 各 1 |
| `.codex/skills/atb-test-writing/SKILL.md` | 不存在 | 11 |
| `.trae/skills/atb-test-writing/SKILL.md` | 不存在 | 2 |
| `.zcode/plans/` 下 5 个计划文件 | 不存在 | 各 2 |
| `commands/dev.md` | 存在，但 3 个提交对它的修改不会进 main | 3 |

这些文件在 dev 上都是正常内容（技能文档是插件的功能组成部分），不进 main 意味着发布出去的插件会缺这些文档。

## 复现步骤

1. 准备数据：dev 上提交 A 新建了一个非条目文档的 Markdown 文件 F（例如 `skills/x/SKILL.md`），同时改了一个已由文档合并带进 main 的文档 G。A 之后的提交 B 修改 F。版本计划选了 A 和 B，并且已完成文档合并。
   - 实际对应：A = `af9e3d59`，F = `skills/litenvi-refine/SKILL.md`，G = `skills/agent-team-board/SKILL.md` 等，B = `f7611d0c`。
2. 从实际入口操作：发布页「挑选合并」步点「重试挑选合并」。
3. 记录出现问题的位置及结果：
   - A 重放成功（定向重放，跳过文档），但 main 上没有 F。
   - B 报「隔离合并冲突，冲突文件 F」。

## 期望行为

### EXPECT-01 定向重放只跳过两类文档

前置条件：提交走定向重放。

- 只跳过：条目目录内的文件（`agent-team-board/data/{requirements,bugs}/<条目ID>/` 下，不论扩展名），以及文档合并托管的文件。
- 其他 `.md` 文件（技能文档、命令说明、子目录里的说明文档等）按普通文件重放，照常进 main。
- 本例中 `af9e3d59` 重放后，main 上有 `skills/litenvi-refine/SKILL.md`，`f7611d0c` 能正常重放。

### EXPECT-02 根目录发布文档的行为不变

前置条件：定向重放的提交改了根目录第一层的发布文档（`README.md`、`AGENTS.md` 等）。

- 已由文档合并托管的，跳过（BUG-20261209-007 已实现）。
- 没有被托管的，维持改动前的行为，本单不改变它。

### EXPECT-03 非条目文档的 Markdown 冲突按真实冲突处理

前置条件：无主提交（已删除条目 / 无单号）走定向重放，它的冲突文件里有非条目文档的 `.md`，且不是托管文件。

- 不再因为“冲突都是 .md”就跳过文档继续重放。
- 该文件参与三方核对：核对得上就重放，核对不上报真实冲突。

### EXPECT-04 用 2.0.0 的实际数据预演

前置条件：修复在 dev 上，BUG-20261209-006、007 的修复也在。

- 预演不再停在 `f7611d0c`。
- 预演后 main 上有上表里“不存在”的那 9 类文件（或至少有 `skills/litenvi-refine/` 下的 5 个）。
- 之后停在别处如实记录。

## 关联

- BUG-20261208-004：引入来源（定向重放与“`.md` 不落地”规则）。
- BUG-20261209-007：让混合提交也走定向重放，扩大了这条规则的触发面。
