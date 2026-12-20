# 测试用例 — REQ-20261216-014 发布版本中的变更记录要支持 markdown 渲染

> 流程口径（v2，已引入 litenvi）：分析阶段产出并登记本单新行为的红灯用例（实现前跑红）；
> 护栏用例不登记、不写进本条目用例。开发按已确认用例实现，验证只跑 lint 与本单关联用例。

## 用例统计

- 总数：2 个可执行用例，均为本轮登记的红灯用例（SC-01、SC-02）；SPEC-03 为既有行为与降级护栏，按 v2 规则不登记护栏用例（豁免与未覆盖说明见下）。
- 规格维度：SPEC-01 → SC-01（1 例）；SPEC-02 → SC-02（1 例）；SPEC-03 → 豁免专用用例（0 例）。
- 测试文件与方法（页面黑盒用例，经 `i_openBuild` 装配真实页面与生产前后端）：
  - `scripts/tests/ui/build/changelog-md-render-req-20261216-014.test.mjs`
    - SC-01 → `testChangelogQuoteRendersMarkdown`
    - SC-02 → `testChangelogQuoteSanitizesHtml`
- 运行命令：
  - 本单关联用例：`node --test scripts/tests/ui/build/changelog-md-render-req-20261216-014.test.mjs`
  - 静态检查：`npm run lint`
- 实现前红灯形态：引用块当前是纯文本 `<pre class="bld-changelog-quote">`——SC-01 断言不到任何渲染元素（h2/strong/code/a/li 均不存在）、源码记号 `**` 原样可见；SC-02 断言不到 `<b>` 保留展示、且脚本源码文本原样可见。两例均以有效断言失败收场，非加载错误或环境失败。

### 用例影响（本单改动对既有用例的核对）

按被改动入口（基本信息页签变更记录引用块的渲染方式）反查全部调用方，逐文件核对结果：

| 用例编号与名称 | 实际文件/方法 | 对应规格变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| REQ-20261215-004 SC-05 变更记录引用展示与未生成提示 | scripts/tests/ui/build/release-info-tabs-req-20261215-004.test.mjs · testChangelogQuotedAndMissingHint | SPEC-01 改展示形态（纯文本 → markdown 渲染） | 该例断言视图文本包含「本版修复了示例问题」与「变更记录尚未生成」 | 保留不改：渲染为列表/标题后条目文本仍是可见文本（innerText 不变），空态文案不动，断言不受影响 | node --test scripts/tests/ui/build/release-info-tabs-req-20261215-004.test.mjs |
| REQ-20261215-004 SC-02 变更记录按版本号取 CHANGELOG（服务端契约） | scripts/tests/ui/build/release-plan-create-req-20261215-004.test.mjs · testChangelogServiceByVersion | 无（服务端 GET /api/build/changelog 契约不变） | 无 | 保留不改：本单只改页面展示层，服务端仍返回该版本段原文 | node --test scripts/tests/ui/build/release-plan-create-req-20261215-004.test.mjs |

其余 grep「变更记录」命中的文件与本单无关：pending-highlight-req-20261124-005、report-summary-ok-marks-req-20261211-008 为条目文档正文语境；scripts/lib/release-stability.mjs 为发布检查需求的生成文案。均不受展示层改动影响。

### 未覆盖范围

- SPEC-03 的「解析异常回退纯文本」分支：marked.parse 对任意字符串输入不抛错，回退分支只能靠替换页面 markdown 库制造失败；为不以 mock 第三方库换取通过，本轮回退分支不设专门用例，交由开发实现与评审核对（要求与看板既有 f_renderMd 回退口径一致：catch 后转义纯文本展示）。
- SPEC-03 的空态/失败/加载三个既有状态：属 REQ-20261215-004 既有契约（SC-05 已钉住空态文案），本单要求保持不变，护栏用例按 v2 规则不登记。

## 具体用例

### SPEC-01 变更记录按 markdown 渲染展示

> 完整规格文字：适用条件——版本计划存在，CHANGELOG.md（英文界面为 CHANGELOG_en.md）中存在该版本号段落；用户可见结果——引用块内容按 markdown 语义渲染，版本标题显示为标题、`**粗体**` 显示为粗体、条目显示为列表、链接可点击、行内代码显示为代码样式，`##`、`**`、`[]()` 等源码记号不再当正文显示；数据结果——内容仍来自服务端按版本号返回的 CHANGELOG 段原文，渲染只发生在页面展示层，引用块保持只读，容器沿用 `bld-changelog-quote` 类名标识。

#### 正常流程

##### SC-01 引用块按 markdown 语义渲染，不再显示源码记号

- 对应规格：SPEC-01。
- 前置数据：项目根 CHANGELOG.md 含 2.0.2 段（`## 2.0.2 示例版本` 标题、`**重点修复**` 粗体、`` `atb report` `` 行内代码、`[发布说明](https://example.com/release)` 链接、两条 `- ` 列表项）与 2.0.1 旧段；版本计划 BLD-20261008-001（版本号 2.0.2）。
- 真实入口操作：页面发布模块 → 版本页签选中 2.0.2 → 「基本信息」页签 → 读 `.bld-changelog-quote` 引用块。
- 明确预期：
  1. 引用块内出现渲染元素：h2 含「2.0.2 示例版本」、strong 恰为「重点修复」、code 恰为「atb report」、带 `https://example.com/release` 地址的 a 恰一个、两条 li 文本依次为「修复示例问题一」「修复示例问题二」；
  2. 引用块可见文本不含 `**` 与 `## ` 源码记号。
- 独立观测：直接读引用块 DOM 的元素与 innerText（页面黑盒；内容来自内存卷里的 CHANGELOG.md，经生产前后端返回）。
- 实际文件/方法：scripts/tests/ui/build/changelog-md-render-req-20261216-014.test.mjs · testChangelogQuoteRendersMarkdown

```code-ref-js
{
  "path": "scripts/tests/ui/build/changelog-md-render-req-20261216-014.test.mjs",
  "method": "testChangelogQuoteRendersMarkdown"
}
```

### SPEC-02 渲染前按看板既有口径净化

> 完整规格文字：适用条件——CHANGELOG 段内含 HTML（含误写或恶意的脚本、事件属性）；用户可见结果——普通 HTML 标签（如 `<b>`）按语义保留展示，但 on* 事件属性被剥离；`<script>` 元素被整体剥离——不进入页面（不执行），脚本源码也不作为文本显示；数据结果——CHANGELOG.md 文件本身不被修改，净化口径与看板既有 f_sanitizeHtml 一致，不引入新的净化规则。

#### 异常流程

##### SC-02 脚本整体剥离不进入页面，普通 HTML 保留但去事件属性

- 对应规格：SPEC-02。
- 前置数据：CHANGELOG.md 2.0.2 段含 `<script>window.__atbPwned = 1</script>` 与 `<b onmouseover="alert(1)">提醒事项</b>`（另含一条正常列表项）；版本计划 BLD-20261008-001（版本号 2.0.2）。
- 真实入口操作：同 SC-01（发布模块 → 2.0.2 → 基本信息页签 → 引用块）。
- 明确预期：
  1. `<b>` 保留展示（文本恰为「提醒事项」），引用块内带 onmouseover 事件属性的元素为 0；
  2. 引用块内 script 元素为 0，可见文本不含脚本源码 `__atbPwned`（脚本元素不存在即无从执行）。
- 独立观测：读引用块 DOM 元素与 innerText；前置数据落内存卷（environment.fs），可核对 CHANGELOG.md 原文未被修改。
- 实际文件/方法：scripts/tests/ui/build/changelog-md-render-req-20261216-014.test.mjs · testChangelogQuoteSanitizesHtml

```code-ref-js
{
  "path": "scripts/tests/ui/build/changelog-md-render-req-20261216-014.test.mjs",
  "method": "testChangelogQuoteSanitizesHtml"
}
```

### SPEC-03 降级与既有状态保持不变

豁免专用用例：解析异常回退分支无法用真实输入稳定触发（marked.parse 不对字符串抛错），只能替换页面 markdown 库制造失败，违反「不 mock 换取通过」口径，本轮不设用例；空态/失败/加载为 REQ-20261215-004 既有契约（SC-05 已钉住空态文案），护栏用例按 v2 规则不登记、不写进条目用例。
