# BUG-20261212-009 打包进插件的 skills 文档、AI 提示词、退回提示与界面文案不应出现需求/Bug 单号

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：未定位（登记时未排查：是多次开发逐步积累的写法，不是某一张单单独引入）
- 创建：2026-12-12T14:41:22.613Z

## 现象

产品里有多处面向使用者和 AI 子代理的文字，句中夹着看板单号（形如 `REQ-20260914-001`、`BUG-20260911-007`）。这些单号记录的是「这段规则或行为是哪张单做的」，属于开发时的变更出处。

问题在于它们写错了位置：

- **对执行任务的 AI 子代理**：提示词里的单号不提供任何操作信息，子代理照着规则做就行。单号只会诱导它去翻别的条目，白耗时间。
- **对使用者**：看板界面、命令行帮助、报错提示里的单号，使用者没法据此做任何事。例如设置页提示「请参照 REQ-20261127-003 口径配置 package.json」，使用者不知道去哪查这张单。
- **会带出项目**：随插件打包发布的 skills 文档会装到其他项目的插件缓存里，那些项目的使用者和 Agent 看到的单号，在自己的看板里根本查不到。

代码注释里写单号是对的（方便回查变更依据），本单不动注释，只清面向人和 Agent 的可见文字。

## 单号的分界规则

| 文字所在位置 | 是否允许带单号 |
| ---- | ---- |
| 随插件打包发布的 skills 文档 | 不允许 |
| 属于项目自身的 skills 文档（三个 `-ext` 目录） | 允许 |
| 产品源码里的提示词、退回提示、界面文案、命令行帮助 | 不允许 |
| 源码注释、条目文档、提交主题 | 允许 |

哪些 skills 目录会打包，由 `package.json` 的发布清单 `files` 决定：整体带上 `skills/`，但排除 `skills/atb-req-ext`、`skills/atb-refine-ext`、`skills/atb-dev-ext`。

## 复现步骤

在仓库根目录（分支 dev，统计时间为 2026-12-12）执行：

1. 核对哪些 skills 文件会打包：`npm pack --dry-run --json`，输出里 `skills/` 下的 22 个文件全部来自 `atb-req`、`atb-refine`、`atb-dev`、`references`，没有一个来自 `-ext` 目录。
2. 统计这些目录里的单号：

   ```bash
   grep -rnE "(REQ|BUG)-20[0-9]{6}-[0-9]{3}" skills/atb-req skills/atb-refine skills/atb-dev skills/references
   ```

   共 66 处（见下方清单）。
3. 统计产品源码里引号内的单号（排除纯注释）：

   ```bash
   grep -rnE "(REQ|BUG)-20[0-9]{6}-[0-9]{3}" scripts --include="*.mjs" --include="*.js" --exclude-dir=tests
   ```

   在结果里去掉注释，逐条核对，确认提示词、退回提示、界面与命令行文案中带单号的位置（见下方清单）。

## 带单号的位置清单

### 一、随插件打包的 skills 文档（66 处）

| 文件 | 处数 | 所在行 |
| ---- | ---- | ---- |
| `skills/atb-req/SKILL.md` | 43 | 10、38、42、44、45、46、62、64、66、68、69、70、71、72、78、79、80、96、109、112、117、126、131、134、135、136、140、151、157、166、169、170 |
| `skills/atb-req/batch.md` | 10 | 27、31、56、65、86、101、109、131、138 |
| `skills/atb-req/closeout.md` | 7 | 8、10、11、12 |
| `skills/atb-dev/core.md` | 2 | 12、56 |
| `skills/atb-dev/SKILL.md` | 1 | 28 |
| `skills/atb-dev/v2.md` | 1 | 24 |
| `skills/atb-refine/SKILL.md` | 1 | 28 |
| `skills/references/test-comments.md` | 4 | 19、32、58 |

### 二、AI 子代理提示词（2 处）

| 文件与行 | 内容 |
| ---- | ---- |
| `scripts/lib/refine-store.mjs:443` | AI 分析提示词：「……该条目优先续跑、答案随续跑回传（REQ-20260914-001、REQ-20261129-001）」 |
| `scripts/lib/scheduler.mjs:65` | AI 开发提示词：「开源选型牵引（REQ-20260909-015）：方案优先复用成熟开源库……」 |

AI 总结（`scripts/lib/docs-summary-store.mjs`）、AI 翻译（`scripts/lib/docs-translate-store.mjs`）、开发派发（`scripts/lib/dispatch.mjs`）的提示词已核对，单号只在注释里，不在本单范围。

### 三、核验退回与拦截提示（4 处）

| 文件与行 | 出现位置 |
| ---- | ---- |
| `scripts/lib/refine-store.mjs:991` | 「规格映射核验未通过（REQ-20261201-001 SPEC-03……）」 |
| `scripts/lib/refine-store.mjs:1106` | 「完成核验未通过（REQ-20261211-006 悬空待确认项……）」 |
| `scripts/lib/report-spec-mapping.mjs:60` | 「规格映射核验未通过（REQ-20261201-003……）」 |
| `scripts/state-guard.mjs:1240-1242` | Git 提交被守卫拦截时的说明，带 3 个单号 |

### 四、看板界面与设置页（3 处）

| 文件与行 | 出现位置 |
| ---- | ---- |
| `scripts/web/app.js:4736`（词条在 `scripts/web/i18n.js:610`） | Codex 后台自动派发的说明「（REQ-20260906-003）」 |
| `scripts/web/app.js:4357`（词条在 `scripts/web/i18n.js:3087`） | 简报类型出错提示「请按 BUG-20260911-007 反馈」 |
| `scripts/web/actions/settings.mjs:310` | 「请参照 REQ-20261127-003 口径配置 package.json……」 |

### 五、命令行帮助与报错信息

- `scripts/atb.mjs` 帮助文字约 17 处：274、660、691、865、870、875、876、878、887、1037、1058、1158、1279、1381、1578、1579、1586、1587、1876。
- 报错或结果提示带单号：`scripts/server.mjs:3494`、`3590`，`scripts/lib/core.mjs:862`，`scripts/lib/batch.mjs:937`，`scripts/lib/git-flow.mjs:1221`、`1329`。
- 账本文件头部说明：`scripts/lib/hold-states.mjs:161`、`scripts/lib/confirm-states.mjs:392`（人工打开待决策、待确认的账本文件时会看到）。

## 不在本单范围

- `skills/atb-refine-ext/test-writing.md` 的 9 处：属于项目自身，按分界规则允许。
- `scripts/lib/cron-tasks.mjs:1267`、`1465`：这两个单号是定时任务与发布前全量测试自动登记 Bug 时的去重标记，属于程序判定用的字符串，不是给人看的文案，改了会导致重复登记。
- `scripts/lib/cli-registry.mjs` 里作为输入示例的单号（如 `REQ-20260920-004`）：是参数占位示例，不是出处标注。
- 源码注释、`agent-team-board/data/` 下的条目文档、Git 提交主题里的单号。

## 期望行为

1. **打包的 skills 文档**：`skills/atb-req`、`skills/atb-refine`、`skills/atb-dev`、`skills/references` 四个目录下不再出现带日期数字的单号。原来靠单号标出处的句子，改成直接陈述规则，不丢失原规则含义。
2. **AI 提示词**：AI 分析、AI 开发发给子代理的提示词正文不含单号，行为说明保持完整。
3. **退回与拦截提示**：核验退回原因、提交拦截说明不含单号，仍能让人看懂哪里不合格、怎么改。
4. **界面、设置页、命令行帮助与报错**：不含单号，原来「参照某单」的说法改成把要求直接写出来。
5. **中英文同步**：改到的界面词条，中文原文键与英文译文同步更新。
6. **行为不变**：以上都只改文字，不改变任何判定逻辑、命令行为和退出码。
7. **防再长出来（待人工确认是否纳入）**：登记时建议增加一条自动检查，阻止带日期数字的单号进入打包的 skills 目录。这条属于新增约束，是否纳入本单由人工在接受时决定；不纳入则本单只做清理。
