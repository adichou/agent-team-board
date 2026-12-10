## 概览

- 关联提交：2 条（其中纯报告留痕 0 条不计入本报告）
- 开发变更文件：2 个

## 配置变更

- 本轮无

## 测试用例变更

- 统计口径：文件状态、用例增删改与代码差异均相对本轮 AI 开发开始时的工作区（认领时留存基线）；开发前已有且内容未改的测试文件不计开发变更
- 用例总数：4（test-cases.md 登记引用解析到的现存用例）· AI 开发后变更：新增 0 · 修改 0 · 删除 0
- 本轮无

## 公开接口变更

- 本轮无

## 需求说明文档变更

- 86626be doc: 发送更新说明到 ASC 前，需要判断更新说明是否 markdown 格式，如果是，则转换为普通文本格式再发送。 REQ-20261001-002
  - `agent-team-board/data/requirements/REQ-20261001-002/design.md`（修改文件）：行 +11 −0
    - + 
    - + ## 实施记录（开发阶段补）
    - + 
    - + - **开源选型核验结论（REQ-20260909-015）**：strip-markdown@6.0.0（MIT，npm）按官方 README 逐条对照规则表——会整体删除 `code` 节点及其内容（规则 5 要求保留围栏内文字）、链接默认只留文字丢地址（规则 9 要求 `文字 (地址)`）、按段落渲染会重排换行与空行结构（转换要求行序/空行结构保持），且不提供「判定」能力——不一致，不引入；自研理由与本文件「方案」节预写一致（约十类确定性行级 / 行内替换、无嵌套语义解析需求，引入 remark 解析链依赖面与对齐成本高于自研）。未使用开源库，不创建 licenses.md。
    - + - **实现落点**：`scripts/lib/beta-flow.mjs` 新增 `f_markdownToPlainText(text) → { markdown, text }`（文件私有纯函数：行首六类构造 + 行内四类构造命中任一即整段转换；引用前缀先剥、块级标记随后、行内最后；围栏行删除块内保留；分割线整行删除；连续空行压缩为一个；未命中构造逐字节透传）。`i_syncWhatsNewFromChangelog` 在解析出小节后调用转换、转换后按 4000 上限截断（3999 + `…`）；`f_parseChangelogSection` 不再截断（避免先截断源码再转换出残缺符号）。板内 `v.beta.whatsNew` 与 source 标注落账同一份转换后文本（`CHANGELOG · x.y.z 小节（Markdown 转普通文本）`）。
    - + - **接口级别修正**：方案节原建议导出 `i_markdownToPlainText` 供测试协作；实际用例为黑盒驱动（不经页面不导入 beta-flow），无跨文件消费方，按 `no-unused-exports` 与访问级别口径改为文件私有 `f_` 前缀、不导出。
    - + - **验证记录**（lint + 本单关联用例，litenvi 范围）：
    - +   - `npx eslint scripts/lib/beta-flow.mjs scripts/tests/ui/build/build-beta-req-20261001-002.test.mjs scripts/tests/ui/build/build-beta-boundary.test.mjs --max-warnings 0` → 通过（零诊断）。
    - +   - `node --test scripts/tests/ui/build/build-beta-req-20261001-002.test.mjs` → 6/6 绿（分析阶段 4 红 2 绿全部转绿）。
    - +   - `node --test scripts/tests/ui/build/build-beta-boundary.test.mjs` → 25/25 绿（分析阶段修订的 5 处内容断言全绿）。
    - +   - build 分区 26 个文件全量回归：唯一失败 `build-docs-prompt.test.mjs` SC-BUILD-DOC-PROMPT-03（翻译提示词不带单号）在未含本单改动的主仓 dev 同样失败——dev 既有失败，不属本单范围、不在本单登记用例内（归属在途条目，不由本单处置）。

## 本次合回的文件

- `scripts/lib/beta-flow.mjs`
- `agent-team-board/data/requirements/REQ-20261001-002/design.md`

## 界面数据

```dev-changes-json
{"itemId":"REQ-20261001-002","commits":2,"excluded":0,"unreadable":[],"timeline":[{"short":"86626be","subject":"doc: 发送更新说明到 ASC 前，需要判断更新说明是否 markdown 格式，如果是，则转换为普通文本格式再发送。 REQ-20261001-002","config":[],"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/requirements/REQ-20261001-002/design.md","status":"M","lines":{"added":["","## 实施记录（开发阶段补）","","- **开源选型核验结论（REQ-20260909-015）**：strip-markdown@6.0.0（MIT，npm）按官方 README 逐条对照规则表——会整体删除 \u0060code\u0060 节点及其内容（规则 5 要求保留围栏内文字）、链接默认只留文字丢地址（规则 9 要求 \u0060文字 (地址)\u0060）、按段落渲染会重排换行与空行结构（转换要求行序/空行结构保持），且不提供「判定」能力——不一致，不引入；自研理由与本文件「方案」节预写一致（约十类确定性行级 / 行内替换、无嵌套语义解析需求，引入 remark 解析链依赖面与对齐成本高于自研）。未使用开源库，不创建 licenses.md。","- **实现落点**：\u0060scripts/lib/beta-flow.mjs\u0060 新增 \u0060f_markdownToPlainText(text) → { markdown, text }\u0060（文件私有纯函数：行首六类构造 + 行内四类构造命中任一即整段转换；引用前缀先剥、块级标记随后、行内最后；围栏行删除块内保留；分割线整行删除；连续空行压缩为一个；未命中构造逐字节透传）。\u0060i_syncWhatsNewFromChangelog\u0060 在解析出小节后调用转换、转换后按 4000 上限截断（3999 + \u0060…\u0060）；\u0060f_parseChangelogSection\u0060 不再截断（避免先截断源码再转换出残缺符号）。板内 \u0060v.beta.whatsNew\u0060 与 source 标注落账同一份转换后文本（\u0060CHANGELOG · x.y.z 小节（Markdown 转普通文本）\u0060）。","- **接口级别修正**：方案节原建议导出 \u0060i_markdownToPlainText\u0060 供测试协作；实际用例为黑盒驱动（不经页面不导入 beta-flow），无跨文件消费方，按 \u0060no-unused-exports\u0060 与访问级别口径改为文件私有 \u0060f_\u0060 前缀、不导出。","- **验证记录**（lint + 本单关联用例，litenvi 范围）：","  - \u0060npx eslint scripts/lib/beta-flow.mjs scripts/tests/ui/build/build-beta-req-20261001-002.test.mjs scripts/tests/ui/build/build-beta-boundary.test.mjs --max-warnings 0\u0060 → 通过（零诊断）。","  - \u0060node --test scripts/tests/ui/build/build-beta-req-20261001-002.test.mjs\u0060 → 6/6 绿（分析阶段 4 红 2 绿全部转绿）。","  - \u0060node --test scripts/tests/ui/build/build-beta-boundary.test.mjs\u0060 → 25/25 绿（分析阶段修订的 5 处内容断言全绿）。","  - build 分区 26 个文件全量回归：唯一失败 \u0060build-docs-prompt.test.mjs\u0060 SC-BUILD-DOC-PROMPT-03（翻译提示词不带单号）在未含本单改动的主仓 dev 同样失败——dev 既有失败，不属本单范围、不在本单登记用例内（归属在途条目，不由本单处置）。"],"removed":[],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":29,"rows":[{"k":"ctx","t":"- **下划线强调与蛇形命名的冲突**：\u0060_x_\u0060 形态仅在词边界外侧匹配，\u0060SC_CASE_01\u0060 等标识符不受影响（用例 SC-02 覆盖）。"},{"k":"ctx","t":"- **转换不得改变缺省 / 失败语义**：missing 不写空文本、瞬时重试与手动重试口径不变（用例 SC-05 / SC-06 覆盖）；转换自身异常走既有 failed 链路，不静默改发原文。"},{"k":"ctx","t":"- **边界明确不做**：不解析 setext 标题（\u0060===\u0060 下划线式）、表格、脚注等 CHANGELOG 小节罕见构造（规则表未列出者原样保留）；不修改 \u0060CHANGELOG.md\u0060 源文件；不涉及 App Store 版本描述（releaseNotes）——当前代码无该字段的写入通路。"},{"k":"add","t":""},{"k":"add","t":"## 实施记录（开发阶段补）"},{"k":"add","t":""},{"k":"add","t":"- **开源选型核验结论（REQ-20260909-015）**：strip-markdown@6.0.0（MIT，npm）按官方 README 逐条对照规则表——会整体删除 \u0060code\u0060 节点及其内容（规则 5 要求保留围栏内文字）、链接默认只留文字丢地址（规则 9 要求 \u0060文字 (地址)\u0060）、按段落渲染会重排换行与空行结构（转换要求行序/空行结构保持），且不提供「判定」能力——不一致，不引入；自研理由与本文件「方案」节预写一致（约十类确定性行级 / 行内替换、无嵌套语义解析需求，引入 remark 解析链依赖面与对齐成本高于自研）。未使用开源库，不创建 licenses.md。"},{"k":"add","t":"- **实现落点**：\u0060scripts/lib/beta-flow.mjs\u0060 新增 \u0060f_markdownToPlainText(text) → { markdown, text }\u0060（文件私有纯函数：行首六类构造 + 行内四类构造命中任一即整段转换；引用前缀先剥、块级标记随后、行内最后；围栏行删除块内保留；分割线整行删除；连续空行压缩为一个；未命中构造逐字节透传）。\u0060i_syncWhatsNewFromChangelog\u0060 在解析出小节后调用转换、转换后按 4000 上限截断（3999 + \u0060…\u0060）；\u0060f_parseChangelogSection\u0060 不再截断（避免先截断源码再转换出残缺符号）。板内 \u0060v.beta.whatsNew\u0060 与 source 标注落账同一份转换后文本（\u0060CHANGELOG · x.y.z 小节（Markdown 转普通文本）\u0060）。"},{"k":"add","t":"- **接口级别修正**：方案节原建议导出 \u0060i_markdownToPlainText\u0060 供测试协作；实际用例为黑盒驱动（不经页面不导入 beta-flow），无跨文件消费方，按 \u0060no-unused-exports\u0060 与访问级别口径改为文件私有 \u0060f_\u0060 前缀、不导出。"},{"k":"add","t":"- **验证记录**（lint + 本单关联用例，litenvi 范围）："},{"k":"add","t":"  - \u0060npx eslint scripts/lib/beta-flow.mjs scripts/tests/ui/build/build-beta-req-20261001-002.test.mjs scripts/tests/ui/build/build-beta-boundary.test.mjs --max-warnings 0\u0060 → 通过（零诊断）。"},{"k":"add","t":"  - \u0060node --test scripts/tests/ui/build/build-beta-req-20261001-002.test.mjs\u0060 → 6/6 绿（分析阶段 4 红 2 绿全部转绿）。"},{"k":"add","t":"  - \u0060node --test scripts/tests/ui/build/build-beta-boundary.test.mjs\u0060 → 25/25 绿（分析阶段修订的 5 处内容断言全绿）。"},{"k":"add","t":"  - build 分区 26 个文件全量回归：唯一失败 \u0060build-docs-prompt.test.mjs\u0060 SC-BUILD-DOC-PROMPT-03（翻译提示词不带单号）在未含本单改动的主仓 dev 同样失败——dev 既有失败，不属本单范围、不在本单登记用例内（归属在途条目，不由本单处置）。"}]}]}}],"entryFields":[]},{"short":"14af149","subject":"feat: 发送更新说明到 ASC 前，需要判断更新说明是否 markdown 格式，如果是，则转换为普通文本格式再发送。 REQ-20261001-002","config":[],"tests":[],"api":[],"docs":[],"entryFields":[]}],"config":[],"deps":{"files":[],"added":[],"changed":[],"removed":[]},"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/requirements/REQ-20261001-002/design.md","status":"M"}],"entryFields":[],"testBaseline":{"state":"ok"},"testCases":{"total":4,"invalidRefs":[],"added":0,"modified":0,"removed":0,"unknownFiles":0}}
```
