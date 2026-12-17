# BUG-20261217-023 业务项目中 Agent 无法提交根目录需求相关文档与 SKILL 文档，收口后留在工作区

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-17T11:20:30.904Z

## 现象

在 litenvi-node 这类使用 ATB 的业务项目里，Agent 按需求同步了根目录产品文档（`FEATURE.md`、`README.md`、`GUIDE.md`、`AGENTS.md`、`API-export.md` 及各自的语言变体），上报收口后这些文档全部以未提交状态留在主仓，没有随本单进入 dev。SKILL 文档（`skills/**/SKILL.md`）也没有任何 Agent 可用的提交通道。

真实案例：litenvi-node 的 REQ-20261217-002（lite-timer 增加 `t_pendingCount`）。代码、测试、条目文档、`skills/litenvi-node-use/SKILL.md` 都进了 dev，而 9 个根目录文档（`FEATURE.md`、`README*.md`、`GUIDE*.md`、`AGENTS*.md`、`API-export*.md`）至今留在主仓未提交。

## 复现步骤

不需要真实提交，直接调用守卫进程即可复现（守卫读 stdin JSON，退出码 0 放行、2 拦截）。

准备一个夹具仓库：根目录放 `README.md`、`README_en.md`、`FEATURE.md`、`API-export.md`、`skills/litenvi-node-use/SKILL.md`、`scripts/a.mjs`、`package.json`；`agent-team-board/runtime/.locks/` 下放一个新鲜的认领锁；在仓库外的 `<仓库名>-worktrees/<条目编号>/` 建一个条目工作区。

1. `package.json` 写 `{"name":"litenvi-node"}`，在条目工作区内探测（认领锁在效）：

   ```bash
   echo '{"tool_input":{"command":"git commit -m '"'"'doc: 测试 REQ-20261217-002'"'"' -- README.md"}}' \
     | node scripts/state-guard.mjs bash ; echo "exit=$?"
   ```

   实际：`exit=2`，报「流程外 git commit 已拦截」。换成 `README_en.md`、`FEATURE.md`、`API-export.md`、`skills/litenvi-node-use/SKILL.md` 结果相同，全部拦截。
2. 只把 `package.json` 改成 `{"name":"agent-team-board"}`，其余不动，重跑第 1 步。

   实际：`README.md`、`README_en.md` 放行（`exit=0`）；`FEATURE.md`、`API-export.md`、`skills/litenvi-node-use/SKILL.md` 仍拦截。
3. 在主仓（非工作区）无锁探测同样的提交命令。

   实际：无论 `package.json` 叫什么，`README.md`、`API-export.md`、`skills/**` 全部拦截。
4. 不提交，直接上报（`atb report`）。

   实际：根目录文档被带回主仓，保持未提交。

## 期望行为

- 在业务项目的条目工作区内，Agent 持本单认领锁时，能用合规的提交命令提交与本单相关的根目录文档和 SKILL 文档，不因仓库不叫 `agent-team-board` 而被拦截。
- 上报收口时，这些已提交的文档改动随 doc 组进入 dev，主仓不再留下未提交的文档。
- 文档范围跟得上实际项目：非标准命名（如 `FEATURE.md`）、版本记录 customDocs 里的自定义文档（如 `API-export`）、`skills/**` 下的 SKILL 文档都在范围内。
- skill 文档（`skills/atb-req/closeout.md`、`skills/atb-dev/core.md` 等）写明这条路径，Agent 照着文档做就能把文档带进 dev。

## 排查结论（卡点清单）

排查对象：atb 仓源码（`fix-timer` 分支，含 REQ-20261216-001）的 `scripts/state-guard.mjs`、`scripts/lib/worktree.mjs`、`skills/` 下文档；实测用源码守卫和已安装的 2.0.1 守卫各跑一遍。

litenvi-node 的看板由源码启动的 beta 实例提供服务（端口 7777），但 ZCode 的钩子与 skill 文档来自插件缓存里的 2.0.1。REQ-20261217-002 上报时具体是哪份代码执行了收口，登记时没有查到（该开发会话的记录不在本次排查可读范围内）；无论哪份执行，未提交又未登记的根文档都会被带回主仓，结果相同。

| 编号 | 卡点 | 位置 | 依据 | 影响 |
|---|---|---|---|---|
| 1 | 工作区识别只认 `agent-team-board` 仓：仓库 `package.json` 的 `name` 不是 `agent-team-board` 就返回 null，后续的工作区写入保护与文档提交通道③全部不生效 | `scripts/state-guard.mjs` `f_worktreeHitOf`（`manifest.name !== 'agent-team-board'` 一行） | 复现步骤 1、2 | REQ-20261216-001 新增的工作区文档提交通道只在 atb 本仓可用，所有业务项目都走不通 |
| 2 | 主仓提交通道②按「插件根第一层」判定，业务项目的仓库根不是插件根 | `scripts/state-guard.mjs` `f_pathspecIsExemptRootDoc` → `f_pluginRootRelPosixOf` | 复现步骤 3 | 业务项目主仓里 Agent 永远无法提交根目录文档 |
| 3 | 工作区通道③只认七类标准键及其语言变体，不含 customDocs 自定义文档 | `scripts/state-guard.mjs` `PRODUCT_ROOT_DOC_RE`、`f_pathspecIsWorktreeProductDoc` | 复现步骤 2（`API-export.md` 拦截） | 版本计划登记的自定义文档在工作区提交不了 |
| 4 | customDocs 豁免名单从插件根下的版本记录读取，业务项目的版本记录在项目自己的 `agent-team-board/runtime/builds/versions/` 下 | `scripts/state-guard.mjs` `f_exemptRootDocNames`（`PLUGIN_ROOT` 起算） | 代码阅读，未单独实测 | 业务项目里 customDocs 文档的豁免可能整体落空，需在分析阶段确认 |
| 5 | 非标准命名的文档不在任何名单里（litenvi-node 用 `FEATURE.md`，名单里是 `FEATURES`） | `scripts/state-guard.mjs` `PRODUCT_ROOT_DOC_RE`；`scripts/lib/worktree.mjs` `f_isProductRootDocName` | 复现步骤 2（`FEATURE.md` 拦截） | 即使通道打通，这类文档仍提交不了；收口时已提交的非标准命名根文档也进不了 doc 组 |
| 6 | SKILL 文档（`skills/**`）不在任何提交通道里 | `scripts/state-guard.mjs` `f_pathspecIsExemptRootDoc`、`f_pathspecIsWorktreeProductDoc` | 复现步骤 1–3 | Agent 改完 SKILL 文档只能等系统收口；按代码阅读，收口时它会被归到业务组而不是 doc 组 |
| 7 | skill 文档没有同步新口径：`closeout.md` 第 4 条仍写「根第一层文档不随收口提交…由人工/发布文档流程处理」，`core.md` 写「依仓库规则处理」，`atb-dev`、`atb-req` 全部文件里搜不到通道③或「产品文档」 | `skills/atb-req/closeout.md`、`skills/atb-dev/core.md` | 文件检索 | Agent 照文档办事只会选「保留在工作区」 |
| 8 | beta 模式下代码来源不一致：看板服务是源码启动的实例（含 REQ-20261216-001 的通道③与收口逻辑），而 ZCode 的提交守卫钩子与 skill 文档从插件缓存加载，缓存里的 2.0.1 没有通道③ | 源码 `scripts/state-guard.mjs` 有 `worktreeDocOk`；`~/.zcode/cli/plugins/cache/personal/agent-team-board/2.0.0/scripts/state-guard.mjs` 没有（`installed_plugins.json` 指向该缓存目录） | 两份守卫文件检索 | litenvi-node REQ-20261217-002 的开发会话里，Agent 即使想在条目工作区提交文档，钩子也一律拦截；skill 文档教的也是旧口径。REQ-20261216-001 的代码还只在 dev / fix-timer，未进 main、未发布 |
| 9 | 登记 `<!-- atb:root-docs … -->` 是开发前手写，要改的文档清单是开发中得出的，容易对不上（REQ-20261216-001 的痛点里已写明） | `scripts/lib/worktree.mjs` `f_registeredRootDocsOf`、`f_groupChangedPaths` | 代码阅读 | 未提交又未登记的根文档照旧带回主仓 |

另有一项顺带发现，与本 Bug 目标相关但范围不同，请分析阶段决定是否单独立单：

- **业务项目工作区的源码写入保护同样因卡点 1 失效**。夹具 `package.json` 为 `litenvi-node` 时，删掉认领锁后向工作区写 `scripts/a.mjs` 被放行；改成 `agent-team-board` 后同一操作被拦截。

## 范围说明（已确认）

- 「需求相关文档与配置」按 design.md「方案」的「按位置」口径理解：项目里任意位置的 Markdown 与常见配置文件，唯一排除 `agent-team-board/` 目录；疑似密钥文件按文件名强制排除（见 SPEC-03）。
- 「SKILL 文档」指业务项目自己的技能文档（如 litenvi-node 的 `skills/litenvi-node-use/SKILL.md`）；ATB 自身仓库的 `skills/`、`scripts/` 仍按受保护源码处理，不随本单放开。
- 业务项目工作区源码写入防护失效、beta 模式守卫版本不一致两项均经人工确认移出本单（见 design.md 人工确认记录）。

## 规格清单

- **SPEC-01 仓库识别改用看板凭据**：项目根下存在 `agent-team-board/data` 或 `agent-team-board/runtime`，且工作区登记记录了该工作区路径与本条目编号时，工作区逻辑（写入判定与工作区文档提交通道）生效；不再要求 `package.json` 的 `name` 等于 `agent-team-board`。atb 自身仓库行为不变。
- **SPEC-02 文档与配置按位置判定**：放行范围为仓库内任意位置的 `.md` 文件与常见配置文件（扩展名 `.json`、`.yaml`/`.yml`、`.toml`、`.ini`/`.cfg`/`.conf`、`.xml`/`.plist`、`.properties`、`.editorconfig`），唯一排除 `agent-team-board/` 目录全部内容；工作区内这些文件写入无需认领锁（业务项目工作区写入按现行 fail-open 已放行，本单无行为变化；源码写入防护失效人工已确认本单不处理）；atb 本仓的 `skills/`、`scripts/` 仍按受保护源码处理。
- **SPEC-03 疑似密钥文件强制排除**：文件名（basename，按文件名判定、不做目录逐级匹配）命中 `.env*`、`*.pem`、`*.key` 或含 `credential` 子串的文件，即使扩展名在配置白名单内也排除——提交不放行、收口不进 doc 组；排除优先于扩展名白名单（人工确认 2026-12-18）。
- **SPEC-05 工作区合规提交**：持本单未过期认领锁、主题符合「类型: 描述 单号」、命令带 pathspec 且 pathspec 全为 SPEC-02/03 范围内的文档与配置时放行，提交落工作分支；无锁、过期锁、别的条目的锁、pathspec 混入源码或 `agent-team-board/` 路径、无 pathspec、glob 元字符、magic 前缀、主题缺单号均拦截。
- **SPEC-06 主仓合规提交**：业务项目主仓内主题合规、pathspec 全为 SPEC-02/03 范围内文档与配置的提交放行，不要求认领锁；不可放行形态与 SPEC-05 同口径拦截。
- **SPEC-07 收口归组**：工作分支上已提交并符合 SPEC-02/03 范围的文档与配置随收口 doc 组进 dev，主仓不再留下未提交遗留；疑似密钥文件不进 doc 组；README 里 `<!-- atb:root-docs … -->` 显式登记但上报时仍未提交的根文档按现行口径随收口提交（登记通道保留，人工确认 2026-12-18）；未提交未登记的根文档照旧带回主仓。
- **SPEC-08 提示与技能文档同步**：守卫拦截提示写明按位置的文档提交通道做法，Agent 照提示即可提交文档；`closeout.md`、`atb-dev/core.md`、`atb-req/SKILL.md` 与实际行为一致。本单只改命令行提示与收口/守卫行为，无看板界面改动（人工确认 2026-12-18）。

## 界面展示

不涉及界面改动：本单只调整命令行提示文案（守卫拦截输出）与收口/守卫行为，不改动看板网页界面（人工确认 2026-12-18，问题 q3）。

## 验收标准

- [ ] 业务项目（`package.json` name 不是 `agent-team-board`）的条目工作区内，持本单认领锁、主题合规、pathspec 限定为本单相关文档时，提交放行且提交落在工作分支上
- [ ] 主仓内主题合规、pathspec 全为本单相关文档的提交在业务项目里也放行
- [ ] `FEATURE.md` 这类非标准命名文档、customDocs 自定义文档（如 `API-export.md`）、`skills/**/SKILL.md` 都能提交
- [ ] 上报收口后，已提交的上述文档出现在 dev 的 doc 组提交里，主仓无未提交遗留
- [ ] skill 文档（closeout.md、core.md、atb-dev）与实际行为一致，写明文档提交的做法
- [ ] 移出本单（2026-12-17 人工确认）：beta 模式下，Agent 会话里实际生效的提交守卫与 skill 文档和源码是同一版本——这一点靠发布解决，本单代码改动不覆盖
- [ ] 源码、看板数据、`runtime/` 应用数据、与本单无关路径的既有拦截不放松

### 验收范围补记

方案中的人工确认记录扩大了业务项目的文档范围：根目录与子目录的 Markdown、项目自有技能文档和已列出的配置类型适用同一范围。单据工作区提交须校验本单认领锁、提交主题和显式路径。主仓文档提交须校验主题和显式路径。工作分支中已提交并符合范围的文档在收口时归入文档组。业务项目源码写入门槛维持现状，ATB 本仓的保护条款继续有效。

配置文件中疑似密钥文件的排除规则与未提交已登记文档的收口口径，均已于 2026-12-18 看板确认（见规格 SPEC-03 / SPEC-07 与 design.md 人工确认记录）。当前排查定位到命令行提交守卫和上报分组。本单不涉及看板界面改动，界面展示节已按确认写明。
