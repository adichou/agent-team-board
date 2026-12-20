# BUG-20261217-016 浏览器页签标题去掉 ATB 和 beta，仅保留当前项目

- 状态：已接受（AI 分析中）
- 归属：独立 Bug（引入来源见 design.md，修复阶段归因）
- 创建：2026-12-17T00:57:44.753Z

## 问题现象

看板的浏览器页签标题目前是「品牌前缀 + 项目名 + 模式字样」的组合格式（REQ-20261216-010 引入）：

- 正常模式：`ATB · <项目名>`（如「ATB · my-ios-app」）。
- beta 模式（源码启动的开发看板）：末尾再追加「 beta」（如「ATB · my-ios-app beta」）。
- 未选中项目时只有品牌段：正常模式「ATB」，beta 模式「ATB beta」；首页 HTML 静态 `<title>` 同为「ATB」。

问题在于页签宽度有限，品牌前缀「ATB · 」和模式字样「 beta」把用户真正要看的「当前项目」挤到中间，项目名稍长就会被浏览器截断；同一窗口为多个项目各开一个看板页签时，所有页签都以「ATB」开头，扫视页签栏时不易直接认出每个页签对应哪个项目。beta 字样在页签里也是重复信息——页内顶栏的 beta 徽标已经标明模式。

以上现象为已复现事实：打开任一看板页签即可看到当前格式（复现步骤见下）。

## 复现步骤

1. 准备环境：beta 模式在源码检出目录执行 `node scripts/atb.mjs serve`（或安装版直接 `atb serve`），浏览器打开看板首页并选中一个项目（如深链 `http://127.0.0.1:<端口>/?project=/path/to/my-ios-app`）。
2. 观察浏览器页签标题：显示「ATB · my-ios-app」；若以源码启动（beta 模式），标题为「ATB · my-ios-app beta」——品牌前缀与模式字样出现在标题里（问题所在）。
3. 顶栏「管理项目」面板移出唯一项目落入「暂无项目」空态，页签标题变为「ATB beta」（beta 模式）或「ATB」（默认模式）——无项目时页签只剩品牌字样，不指明产品归属。
4. 另开一个项目（如 `/path/to/another-app`）的看板页签：两个页签分别显示「ATB · my-ios-app beta」「ATB · another-app beta」——都以「ATB」开头，项目名被格式包裹。
5. 记录出现问题的位置：以上标题均来自页面 `document.title`（绘制路径 `scripts/web/i18n.js` 的 `f_paintTitle`，静态首帧为 `scripts/web/index.html` 的 `<title>ATB</title>`）。

## 统一约定（范围与口径）

- 本单只改**浏览器页签标题**（`document.title` 与首页静态 `<title>`）。页内顶栏品牌「智能体团队看板」、beta 徽标、项目切换器、CLI 用法文案均不在本单范围，保持不变。
- 「项目名」沿用 REQ-20261216-010 既有口径：当前选中项目路径的末段，与顶栏项目切换器选项显示的短名一致（如 `/Users/me/src/foo` → `foo`），不随界面语言翻译。
- 「Agent Team Board」为产品正式全名，固定文案、不带 beta 字样、不随界面语言翻译。
- beta 模式判定沿用健康接口结论（`health.mode=beta`）；本单之后健康结论**不再影响页签标题**（beta 字样整体退出标题，详见 EXPECT-05）。

## 预期行为

预期行为清单（逐项详述见下）：

- **EXPECT-01 已选中项目：标题只显示项目名（语言与模式无关）**：页签标题恰为当前项目名（路径末段短名），无「ATB · 」前缀、无「 beta」后缀、无旧品牌字样，beta/默认模式同形态；顶栏 beta 徽标不受影响。
- **EXPECT-02 切换项目后标题即时跟随**：切换器或管理项目面板切换后标题同步更新为新项目名，无需刷新；深链、上次选择、默认项目落定同样反映在标题。
- **EXPECT-03 语言切换标题不变**：中/英文切换后标题保持当前形态，项目名与固定标题均语言无关。
- **EXPECT-04 未选中项目：固定标题「Agent Team Board」**：首次加载未落定、「暂无项目」空态、项目读取失败三种路径下标题为固定「Agent Team Board」（产品正式全名，不带 beta、不留空）；首页静态 `<title>` 同步。
- **EXPECT-05 健康结论不再影响标题**：健康读取失败与恢复均不改变标题，「失败回退无 beta、恢复还原」机制整体取消，标题只跟随当前项目。

### EXPECT-01 已选中项目：标题只显示项目名（语言与模式无关）

已选中项目时，页签标题恰为当前项目名（路径末段短名），不带「ATB · 」前缀、不带「 beta」后缀、也不含旧品牌「智能体团队看板 / Agent Team Board」字样；beta 模式与默认模式同形态。页内顶栏 beta 徽标照常渲染（不受标题改动影响）。

验收条件：beta 看板打开 `/mock/beta-board` 项目后 `document.title === 'beta-board'`；默认模式看板打开 `/mock/plain-project` 后 `document.title === 'plain-project'`；beta 徽标数量仍为 1。

### EXPECT-02 切换项目后标题即时跟随

经顶栏项目切换器或「管理项目」面板切换项目后，页签标题同步更新为新选项目的项目名，无需刷新页面；启动时经 URL 深链、上次选择记忆或服务端默认项目落定的当前项目，同样反映在标题里。

验收条件：打开时标题为「proj-alpha」，面板切到 proj-beta 后变为「proj-beta」，切回后恢复「proj-alpha」（均为轮询收敛后的稳定值）。

### EXPECT-03 语言切换标题不变

界面语言在中文 / 英文间切换后，页签标题保持当前形态不变——项目名与固定标题「Agent Team Board」都是语言无关文案，不进翻译层。

验收条件：中文界面标题「beta-board」，切英文后仍为「beta-board」，切回中文后不变。

### EXPECT-04 未选中项目：固定标题「Agent Team Board」

尚未确定当前项目时，页签标题为固定文案「Agent Team Board」——覆盖三种到达路径：① 首次加载项目尚未落定；② 「暂无项目」空态（没有项目，典型路径是「管理项目」移出唯一项目）；③ 项目读取失败、无法确定当前项目。不带「ATB」前缀、不带「 beta」字样、不留空（空标题会让浏览器页签显示页面地址，难以辨认页面归属——人工作答确认不留空）。首页 HTML 的静态 `<title>` 同步改为「Agent Team Board」（首帧即未选中形态）。

验收条件：beta 看板首页静态 `<title>` 为「Agent Team Board」；「管理项目」移出唯一项目、空态落定后 `document.title === 'Agent Team Board'`。

### EXPECT-05 健康结论不再影响标题

页签标题只跟随当前项目：健康接口读取失败（模式未知）时标题不变，故障恢复后标题也不变——REQ-20261210-007 引入的「失败回退无 beta 形态、恢复后还原 beta 字样」机制随 beta 字样退出标题而整体取消，不存在任何由健康结论驱动的标题变化。选中项目时标题始终保持当前项目名。

验收条件：健康读取以 500 失败期间切换项目，标题变为新项目名（如「beta-board-2」）；故障移除、健康恢复后切回原项目，标题为「beta-board」——全程无「ATB」前缀与「 beta」字样。

### 界面设计（标签页标题文案）

页签标题是纯文本，没有布局与控件；本单的界面设计即标题文案格式：

| 状态 | 标题（改动前 → 改动后） |
| ---- | ---- |
| 已选项目 + beta 模式 | `ATB · <项目名> beta` → `<项目名>` |
| 已选项目 + 默认模式 | `ATB · <项目名>` → `<项目名>` |
| 未选项目 + beta 模式 | `ATB beta` → `Agent Team Board` |
| 未选项目 + 默认模式 | `ATB` → `Agent Team Board` |
| 首页静态 `<title>` | `ATB` → `Agent Team Board` |

- 「ATB」「· 」分隔符、「 beta」字样整体从标题退出；标题各形态均语言无关。
- 项目名超长时由浏览器自行截断，前端不做省略处理（沿用 REQ-20261216-010 口径）。
- 页内顶栏（品牌「智能体团队看板」、beta 徽标、项目切换器）不在本单范围，形态不变。

#### 界面展示

可交互演示见 [ui-demo.html](./ui-demo.html)（浏览器直接打开）：演示页模拟浏览器标签栏与看板顶栏，可切换项目、开关 beta、切换健康状态与界面语言，实时看到页签标题（模拟标签与本浏览器真实页签 `document.title` 双展示）按上述格式变化；页内品牌与 beta 徽标保持不变。

## 验收条件

- [ ] 已选项目：beta 看板标题恰为项目名（如「beta-board」），默认模式看板同形态（如「plain-project」），两种模式标题均为纯项目名形态——不含「ATB · 」前缀、「 beta」模式后缀与旧品牌「智能体团队看板 / Agent Team Board」字样（项目名自身含「beta」字符不受影响，如「beta-board」）；顶栏 beta 徽标不受影响（EXPECT-01）
- [ ] 切换项目后页签标题即时更新为新项目名，无需刷新页面（EXPECT-02）
- [ ] 中文 / 英文界面切换后标题不变（EXPECT-03）
- [ ] 未选中项目（首次加载未落定、「暂无项目」空态、项目读取失败）时标题为固定「Agent Team Board」；首页静态 `<title>` 为「Agent Team Board」（EXPECT-04）
- [ ] 健康读取失败与恢复期间标题只跟当前项目走，无任何健康驱动的标题变化（EXPECT-05）
- [ ] 受影响既有用例（REQ-20261216-010、REQ-20261210-007 标签页标题用例共 7 例）按新格式修订，修订清单与依据见 [test-cases.md](./test-cases.md) 影响说明

## 备注（给开发的交接锚点）

- 标题绘制唯一路径：`scripts/web/i18n.js` 的 `f_paintTitle`（现为 `ATB[ · 项目名][ beta]` 组装），改为 `项目名 || 'Agent Team Board'` 单值形态；beta 开关 `f_applyTitleBeta`、项目段同步 `f_applyTitleProject` 与 `atb:beta-mode` 事件的去留由开发按实现定（事件另一消费方不存在，徽标渲染走 `f_renderBetaBadge` 直读健康结论，不经该事件）。
- 事件源：`scripts/web/app.js` 的 `f_renderBetaTitle`（健康重拉回调点）与 `f_renderProjectTitle`（boot 项目落定、移出最后一项两条补绘链路）。
- 项目落定时机：boot（`scripts/web/actions/app.mjs` 的 `boot`）先 `await refreshHealth()` 再 `resolveInitialProject` 落 `state.project`（URL 深链 > 上次选择 > 服务端默认项目；注册表读取失败时回退深链 / 上次选择，仍落不到即 null）——项目落定后的标题补绘沿用现链路，形态按本单新格式收敛。
- 项目名显示与顶栏切换器同源：`scripts/web/app.js` 的 `f_shortProject`（路径末段）。
- 静态标题：`scripts/web/index.html` 第 8 行 `<title>ATB</title>` 改为「Agent Team Board」。
- 「Agent Team Board」与项目名均无需翻译，不进 i18n 词典（语言切换不重绘标题内容）。
- 影响通道清单、场景登记与未覆盖范围见 [test-cases.md](./test-cases.md)；用例与预期行为逐项映射同文档。
