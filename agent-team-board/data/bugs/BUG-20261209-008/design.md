# 设计 — BUG-20261209-008 重放时一律跳过 .md 文件，把不是条目文档的 Markdown 也丢下了，后续提交改这些文件时冲突

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：BUG-20261208-004（定向重放 `f_replaySkippingDocs` 与「`.md` 不落地」规则）。BUG-20261209-007 让“冲突只落在托管文档上”的混合提交也走定向重放，这条过宽的规则才开始稳定触发。

## 根因分析

（2026-12-09 读 dev 上的代码确认）

- **跳过条件按扩展名**：`scripts/lib/build-git.mjs` 的 `f_replaySkippingDocs` 里，`if (String(file).toLowerCase().endsWith('.md') || f_isItemDocPath(file) || (skipExtra && skipExtra(file))) continue;`。第一项“是 `.md` 就跳过”覆盖了所有 Markdown，不只是条目文档。
- **两条调用路径都受影响**：
  1. BUG-20261209-007 的托管文档分支：`f_replaySkippingDocs(cwd, commit, (f) => !!f_managedBasisOf(f))`。本意只跳过托管文件，但函数内还有“`.md` 一律跳过”，把 `af9e3d59` 新建的 `skills/litenvi-refine/SKILL.md`（不是托管文件）也丢了。
  2. BUG-20261208-004 的无主提交分支：进入条件是“冲突文件都是 `.md` 或条目目录内文件”，重放时同样跳过所有 `.md`。
- **为什么以前没暴露**：定向重放只在这两种冲突形态下触发，2.0.0 之前的版本没有走到。

现场对照（预演克隆的 main 树）：

| 文件 | `af9e3d59` 里是新建 | 定向重放后 main 上 |
| --- | --- | --- |
| `skills/agent-team-board/SKILL.md` | 修改 | 保留文档合并带入的版本（正确，托管文件） |
| `skills/litenvi-dev/SKILL.md` | 新增段落 | 保留文档合并带入的版本（正确，托管文件） |
| `skills/litenvi-refine/SKILL.md` | **新建** | **不存在**（被“`.md` 一律跳过”丢下） |
| `skills/litenvi-refine/agents/openai.yaml` | 新建 | 存在（非 `.md`，正常重放） |

## 方案

待开发轮落实，排查时确认的方向：

- `f_replaySkippingDocs` 的跳过条件去掉“`.md` 一律跳过”，只保留“条目目录内文件”和“`skipExtra` 判定为真的托管文件”。根目录第一层发布文档如果既不是条目文档也没被托管，就按普通文件参与三方核对（EXPECT-02：与改动前的行为相比这是一处变化，见下）。
- **需要开发轮核对的一点**：去掉“`.md` 一律跳过”后，根目录未被托管的发布文档在定向重放里会从“跳过”变成“参与核对”。文档合并已完成时它们都是托管文件，不受影响；文档合并未完成时，它们可能核对不上而报真实冲突。这比悄悄丢掉更如实，但要在用例里固定下来，并在 design 里写明。
- 无主提交分支的进入条件同步收紧：只有冲突文件全是“条目目录内文件”才进入（不再把任意 `.md` 算进去）；`skipExtra` 继续由托管集合提供。
## 方案

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界
