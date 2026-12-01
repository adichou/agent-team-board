# REQ-20261201-005 删除已隐藏的讨论（含条目讨论纪要）、文件、营销、发布、增长数据各模块的代码、文档和测试用例

- 状态：submitted（待人工接受）
- 创建：2026-12-01T01:12:42.443Z

## 描述

### 背景

看板顶栏的模块列表里，「讨论」「文件」「营销」「发布」四个早已隐藏：`scripts/web/app.js` 的 `HIDDEN_VIEWS` 把它们从导航里去掉了，相关页面代码不渲染，详情抽屉里跳转到「讨论」的页签和「文件」的入口也一并收起。

隐藏只是不显示。四个模块的前端脚本、服务端接口、数据读写逻辑、命令行子命令、使用文档和测试用例都还在仓库里。

### 痛点

- **维护负担**：改公共代码时仍要顾及相关用例，相关用例共 10 多个测试文件；这次定时测试暴露的红灯里也有它们的影子。
- **留着不必要的接口**：界面点不到的接口仍然可以请求，比如 `/api/release/run/start` 和 `/api/product-release/run/:id/start`，会真的执行 `git push`。
- **文档和实现不一致**：技能文档、README 里还写着这些模块的用法，照着做会发现界面上没有。
- **分发体积**：`npm pack` 的 `files` 白名单收了 `scripts/lib` 和 `scripts/web` 整个目录，这些隐藏模块的代码会进发布包。

### 规格

**下线后的行为**

1. 四个模块的界面代码删除后，顶栏、详情抽屉、全局面板不再有任何指向它们的跳转；通过 `?view=oncall`、`?view=files`、`?view=marketing`、`?view=release` 访问时回落到需求看板，不报错。`HIDDEN_VIEWS` 及其相关判断随之删除。
2. 四个模块的服务端接口删除，请求按未知接口返回 404。会推送远端的接口（`/api/release/run/start`、`/api/product-release/run/:id/start`）一并删除。
3. 只为这四个模块服务的命令行子命令、数据读写模块、样式和第三方前端库删除。
4. 使用文档（`skills/agent-team-board/` 下各文档、根 README 等）中这四个模块的说明删除。发布文档（README、FEATURES 等）按「已回退或入口隐藏的能力按实际状态描述」的规则改写，不把已删除的能力继续写成可用。
5. 只验证这四个模块的测试用例删除，并在本条目的 `test-cases.md` 逐条列明被删用例和依据。只把它们当作准备数据的用例改写准备数据后保留，原有断言不得放宽。
6. 各项目 `agent-team-board/runtime/` 下这四个模块遗留的本地数据（营销资料、工单、讨论、发布运行记录等）不在本单范围：不读、不删，原地保留。
7. 删除后 `npm run lint` 和本单涉及的测试通过，发布包里不再包含这四个模块的文件。

**不能跟着删的部分（被别处复用，先理清再动）**

以下是按 `import` 关系检索到的依赖，分析阶段需逐一核对补全：

| 被谁用 | 用了隐藏模块的什么 | 处理方向 |
| --- | --- | --- |
| 内测流程 `scripts/lib/beta-flow.mjs` | `release-store.mjs` 的凭据脱敏函数、`release-apple.mjs` 的 App Store Connect 请求与工程查找工具 | 这些函数留在内测流程能用的位置（迁到独立模块或并入内测），发布模块其余部分删除 |
| ~~增长数据 `scripts/lib/growth-store.mjs`~~ | ~~从 `oncall-store.mjs` 导入渠道、活动、实验相关函数~~ | 已确认随本单一并删除，不迁移函数；分析阶段核对它的接口、界面和用例 |
| ~~条目详情「讨论纪要」~~ | ~~`scripts/web/req-disc.js`、`actions/reqDiscussion.mjs`、`actions/discussion.mjs`~~ | 已确认随讨论模块删除 |
| 待人工确认（`hold`） | `hold-store.mjs` 独立，但相关用例里有讨论模块的准备数据 | 保留待人工确认，只改用例的准备数据 |
| 附件读取 `/api/fs/raw`、文件高亮库 | 条目附件读取和「文件」模块共用同一套读文件的代码 | 保留附件读取所需部分 |

**涉及位置（按关键词检索，分析阶段核对补全）**

| 模块 | 前端 | 接口与数据 | 其他 |
| --- | --- | --- | --- |
| 发布 | `scripts/web/release.js`、`scripts/web/actions/release.mjs`、`app.js` 中发布视图 | `scripts/server.mjs` 的 `/api/release/*`、`/api/product-release/*`；`scripts/lib/release-git.mjs`、`release-apple.mjs`、`release-store.mjs`、`product-release-git.mjs`、`product-release-pipeline.mjs`、`product-release-store.mjs` | 构建模块挑选合并用到的「条目是否在 main 上」核验函数目前放在 `product-release-git.mjs`，需迁出 |
| 讨论 | `scripts/web/oncall.js`、`scripts/web/req-disc.js`、`actions/reqDiscussion.mjs`、`actions/discussion.mjs` | `/api/oncall/*`；`scripts/lib/oncall-store.mjs` | `atb.mjs` 的工单与讨论子命令；`core.mjs` 复用的附件校验 |
| 营销 | `scripts/web/marketing.js`、`actions/marketing.mjs`、`actions/homepageRepo.mjs`（待核对） | 营销相关接口；`scripts/lib/marketing-store.mjs` | 文档中营销相关章节 |
| 文件 | `app.js` 的文件视图、`scripts/web/wunderbaum.*`、`highlight*`、`diff-view.js`（待核对） | `/api/fs/*` 中只服务文件浏览的部分 | 文档中「文件」视图说明 |

说明：按 `/api/release`、`product-release`、文件浏览等关键词检索，测试目录里没有直接命中的文件；引用 `oncall` 的测试文件 7 个、`marketing` 2 个、`holds` 8 个。实际受影响的用例要等分析阶段逐个核对。

**不在本单范围（保持不变）**

- 构建模块的五步发布流程（版本计划、挑选合并、文档编写、合并入 main、正式发布），以及 REQ-20261127-003 正在做的「发布到 npm」。它们在 `build-publish` 一侧，不属于「发布」模块。
- 内测流程（App Store Connect 内测推送）。
- 待人工确认（`hold`）机制。
- 各项目的本地运行数据。
- REQ-20261127-003（构建模块「正式发布」步发布到 npm）。它先于本单完成；本单开始时以它完成后的代码为基准。

### 界面展示

本次只做删除，没有新增控件、交互和提示。

```text
改动前（代码里）                              改动后
顶栏模块：需求 发布 任务 命令 设置            不变
HIDDEN_VIEWS = 讨论、文件、营销、发布          删除
?view=release → 渲染隐藏的发布页              回落到需求看板
/api/release/run/start → 执行 git push        404
```

### 已确认

- 2026-12-01 需求提出人要求把讨论、文件、营销、发布四个模块的代码、文档和测试用例全部删掉。
- 2026-12-01 需求提出人对登记时列的四个待确认项逐条答复：
  1. **条目详情的「讨论纪要」：删。** 随讨论模块一起删除，详情抽屉不再有「讨论纪要」页签。
  2. **增长数据：删。** `growth-store.mjs` 及其接口、界面代码、文案、文档和测试一并删除，不迁移函数。
  3. **存量数据：不动。** 各项目 `runtime/` 下这些模块的本地数据原地保留。
  4. **先后：先做 REQ-20261127-003，再做本单。**

### 验收

- 全局搜索不再有四个模块的实现代码、接口路由和文案（中英文同步删除）；`HIDDEN_VIEWS` 删除。
- 用 `?view=release` 等四个参数打开看板，回落到需求看板，页面无报错。
- `/api/release/*`、`/api/product-release/*`、`/api/oncall/*` 及营销、文件浏览接口返回 404。
- 条目详情抽屉不再有「讨论纪要」页签，跳转代码删除，页面无报错。
- 增长数据的接口、界面代码、文案、文档和测试已删除。
- 内测流程、待人工确认、条目附件读取、构建模块挑选合并照常工作。
- `npm pack` 的产物里不含四个模块的文件。
- 使用文档已删除四个模块的说明；发布文档按实际状态改写。
- `test-cases.md` 已列明被删和被改写的用例及依据；lint 通过，本单涉及的测试通过。
