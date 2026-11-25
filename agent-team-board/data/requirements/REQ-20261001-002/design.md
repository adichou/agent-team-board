# 设计 — REQ-20261001-002 发送更新说明到 ASC 前，需要判断更新说明是否 markdown 格式，如果是，则转换为普通文本格式再发送。

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

更新说明（What's New / TestFlight What to Test）的文本来源唯一：`i_syncWhatsNewFromChangelog`（scripts/lib/beta-flow.mjs）读取应用项目根 `CHANGELOG.md`、经 `f_parseChangelogSection` 解析当前版本小节正文后，沿 `f_syncBetaInfo` → 真实适配器 `updateBetaInfo` 写入 ASC `betaBuildLocalizations`（既有 zh-Hans 本地化 PATCH、无则 POST）。服务端路由已不再接收外部 whatsNew（自动同步与「重试同步」共用该链路），ASC 该字段按纯文本展示、不渲染 Markdown——现状是把 Markdown 源码逐字发出。规格（判定构造与转换规则表、截断与缺省语义）见条目 README。

## 方案

（技术选型、接口设计、影响面）

1. **转换收口位置**：在 `i_syncWhatsNewFromChangelog` 解析出小节文本之后、调用 `f_syncBetaInfo` 之前做「判定 → 转换」。理由：
   - whatsNew 文本来源唯一（CHANGELOG 小节），在单一入口转换可同时覆盖自动同步与手动重试，保证两条写入通路（PATCH / POST）同口径；
   - 板内 `v.beta.whatsNew` 落账的就是实际发送文本，账面与 ASC 实收一致；
   - 适配器保持纯透传，模拟 / 真实适配器不产生口径分叉。
   - 备选（不采用）：在真实适配器 `updateBetaInfo` 内转换——也能覆盖全部发送路径，但板内账与 ASC 实收不一致，且模拟适配器不转换会造成两套口径。
2. **接口形态**：转换为无副作用纯函数（建议从 beta-flow 导出，命名与既有 `i_` 测试协作导出口径一致，如 `i_markdownToPlainText(text)` → `{ markdown: boolean, text: string }` 或等价形态），判定与转换同源（判定清单即转换规则表），避免两处规则漂移。
3. **截断顺序调整**：现行 `f_parseChangelogSection` 在解析时按 4000 上限截断原始 Markdown；本需求把截断挪到转换之后（解析去截断或由调用方在转换后截断），避免「先截断源码再转换出残缺符号」。截断口径（3999 字符 + `…`）不变。
4. **影响面**：
   - 改动集中在 `scripts/lib/beta-flow.mjs`（新增纯函数 + `i_syncWhatsNewFromChangelog` 接线 + 截断顺序）；服务端路由、适配器接口、界面与 i18n 均不变（界面自 BUG-20260930-008 起不展示更新说明内容）。
   - 既有用例影响：`scripts/tests/ui/build/build-beta-boundary.test.mjs` 中 4 处 whatsNew 内容断言随「列表标记去除」口径修订（清单与修订依据见条目 test-cases.md 影响表）。

**开源选型（REQ-20260909-015）**：动手自研前先评估成熟开源库——首选 `strip-markdown`（remark 生态，npm 分发，MIT，在 License 白名单内）。实施阶段先以本条目用例的最小样本核验其输出与 README 规格规则表是否一致（重点：列表标记是否去除、链接是否保留 `文字 (地址)`、蛇形命名下划线是否误伤）；一致则按依赖方式引入并在条目目录 licenses.md 登记（库名 / 版本 / 引入方式 / License / 仓库地址），不一致或行为不可控时的自研理由：所需规则面仅约十类确定性行级 / 行内替换、无嵌套语义解析需求，引入 remark 解析链的依赖面与对齐成本高于自研。禁止复制库源码进仓库。本轮分析未安装该依赖（黑盒用例经页面与模拟 ASC 驱动行为，不依赖库本体）；库的实际引入与版本锁定在开发阶段完成。

## 风险与边界

- **规则表两处待确认口径**（README SPEC-02）：列表标记是否保留为可见项目符号、链接地址是否保留——已按建议默认（去标记、保留地址）写入用例断言，人工调整口径时须同步修订新用例与 build-beta-boundary 的 4 处受影响断言。
- **下划线强调与蛇形命名的冲突**：`_x_` 形态仅在词边界外侧匹配，`SC_CASE_01` 等标识符不受影响（用例 SC-02 覆盖）。
- **转换不得改变缺省 / 失败语义**：missing 不写空文本、瞬时重试与手动重试口径不变（用例 SC-05 / SC-06 覆盖）；转换自身异常走既有 failed 链路，不静默改发原文。
- **边界明确不做**：不解析 setext 标题（`===` 下划线式）、表格、脚注等 CHANGELOG 小节罕见构造（规则表未列出者原样保留）；不修改 `CHANGELOG.md` 源文件；不涉及 App Store 版本描述（releaseNotes）——当前代码无该字段的写入通路。
