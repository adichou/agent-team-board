## 概览

- 关联提交：2 条（其中纯报告留痕 0 条不计入本报告）
- 开发变更文件：6 个
- 变更行数：无变更

## 配置变更

- 6c8a322 feat: 2.0.2 发布检查第 1 次 REQ-20261220-005
  - `.claude-plugin/plugin.json`（+1 −1）
    - +   "version": "2.0.2",
    - −   "version": "2.0.1",
  - `.codex-plugin/plugin.json`（+1 −1）
    - +   "version": "2.0.2",
    - −   "version": "2.0.1",
  - `.zcode-plugin/plugin.json`（+1 −1）
    - +   "version": "2.0.2",
    - −   "version": "2.0.1",
  - `package-lock.json`（+2 −2）
    - +   "version": "2.0.2",
    - +       "version": "2.0.2",
    - −   "version": "2.0.1",
    - −       "version": "2.0.1",

## 测试用例变更

- 用例总数：无法统计——test-cases.md（或 testcase.md）无登记引用（code-ref-js），无法确定本条目登记用例
- 本轮无

## 公开接口变更

- 本轮无

## 需求说明文档变更

- 9b52091 doc: 2.0.2 发布检查第 1 次 REQ-20261220-005
  - `agent-team-board/data/requirements/REQ-20261220-005/README.md`（修改文件）：行 +8 −1
    - + 本单是发布流程的检查记录单，以人工检查为验收方式：AI 开发按上面「发布检查」的动作清单执行后，人工逐项核对留下的事实与结论（版本号、发布文档、test-report.md），不涉及代码行为验收。
    - + 
    - + - [ ] 版本号写回完成：package.json 顶层 version 字段为 2.0.2；package-lock.json 与项目内实际存在的插件清单等带版本字段的位置同步为 2.0.2；package.json 的写回按栈目录 package-info 的 setVersion 口径执行（只替换 version 字符串值，保留文件原格式与其余内容）；版本改动已提交到 dev 分支。
    - + - [ ] 写回失败即停：清单读不到或没有可写回的 version 字段时，停在第一步如实说明原因，不跳过、不伪造结果，后面的发布动作不再执行。
    - + - [ ] 发布文档逐份核对：README.md、GUIDE.md、CHANGELOG.md、FEATURES.md、AGENTS.md、DESIGN.md 及其语言变体每份都有明确的处理结论——需要优化的已随本单 AI 开发完成修改并完成各语言翻译（翻译沿用「文档与翻译」页签的翻译流程），无需优化的写明理由；不存在的文档按需自动创建。
    - + - [ ] 变更记录齐全：CHANGELOG.md 含版本 2.0.2 对应的变更记录段落。
    - + - [ ] 许可证正文唯一：项目根只保留一份许可证正文。已有合法许可证时沿用其原许可与版权信息，不因文件扩展名差异（如已有 LICENSE 而缺 LICENSE.md）再生成一份；存在多份重复许可证正文时保留有效主文件、删除多余副本，并同步更新发布文档清单与引用；候选文件许可条款有实质差异时，先经人工确认有效许可再清理；完全没有许可证文件时才按项目清单声明的许可协议准备一份，项目未声明时默认 MIT。
    - + - [ ] 处理结论留痕：本需求 test-report.md 写明本次是第几次发布检查、依据了哪些条目或 Bug（以版本计划 BLD-20261219-001 关联的已合入条目为准）、每份发布文档的处理结论，供人工核对验收。
    - − - [ ] （待补充）
## 产品文档变更

- 本轮无

## 本次合回的文件

- `.claude-plugin/plugin.json`
- `.codex-plugin/plugin.json`
- `.zcode-plugin/plugin.json`
- `package-lock.json`
- `package.json`
- `agent-team-board/data/requirements/REQ-20261220-005/README.md`

## 界面数据

```dev-changes-json
{"itemId":"REQ-20261220-005","commits":2,"excluded":0,"unreadable":[],"lineStats":{"added":0,"modified":0,"deleted":0},"timeline":[{"short":"9b52091","subject":"doc: 2.0.2 发布检查第 1 次 REQ-20261220-005","config":[],"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/requirements/REQ-20261220-005/README.md","status":"M","lines":{"added":["本单是发布流程的检查记录单，以人工检查为验收方式：AI 开发按上面「发布检查」的动作清单执行后，人工逐项核对留下的事实与结论（版本号、发布文档、test-report.md），不涉及代码行为验收。","","- [ ] 版本号写回完成：package.json 顶层 version 字段为 2.0.2；package-lock.json 与项目内实际存在的插件清单等带版本字段的位置同步为 2.0.2；package.json 的写回按栈目录 package-info 的 setVersion 口径执行（只替换 version 字符串值，保留文件原格式与其余内容）；版本改动已提交到 dev 分支。","- [ ] 写回失败即停：清单读不到或没有可写回的 version 字段时，停在第一步如实说明原因，不跳过、不伪造结果，后面的发布动作不再执行。","- [ ] 发布文档逐份核对：README.md、GUIDE.md、CHANGELOG.md、FEATURES.md、AGENTS.md、DESIGN.md 及其语言变体每份都有明确的处理结论——需要优化的已随本单 AI 开发完成修改并完成各语言翻译（翻译沿用「文档与翻译」页签的翻译流程），无需优化的写明理由；不存在的文档按需自动创建。","- [ ] 变更记录齐全：CHANGELOG.md 含版本 2.0.2 对应的变更记录段落。","- [ ] 许可证正文唯一：项目根只保留一份许可证正文。已有合法许可证时沿用其原许可与版权信息，不因文件扩展名差异（如已有 LICENSE 而缺 LICENSE.md）再生成一份；存在多份重复许可证正文时保留有效主文件、删除多余副本，并同步更新发布文档清单与引用；候选文件许可条款有实质差异时，先经人工确认有效许可再清理；完全没有许可证文件时才按项目清单声明的许可协议准备一份，项目未声明时默认 MIT。","- [ ] 处理结论留痕：本需求 test-report.md 写明本次是第几次发布检查、依据了哪些条目或 Bug（以版本计划 BLD-20261219-001 关联的已合入条目为准）、每份发布文档的处理结论，供人工核对验收。"],"removed":["- [ ] （待补充）"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":32,"rows":[{"k":"ctx","t":""},{"k":"ctx","t":"## 验收标准"},{"k":"ctx","t":""},{"k":"del","t":"- [ ] （待补充）"},{"k":"add","t":"本单是发布流程的检查记录单，以人工检查为验收方式：AI 开发按上面「发布检查」的动作清单执行后，人工逐项核对留下的事实与结论（版本号、发布文档、test-report.md），不涉及代码行为验收。"},{"k":"add","t":""},{"k":"add","t":"- [ ] 版本号写回完成：package.json 顶层 version 字段为 2.0.2；package-lock.json 与项目内实际存在的插件清单等带版本字段的位置同步为 2.0.2；package.json 的写回按栈目录 package-info 的 setVersion 口径执行（只替换 version 字符串值，保留文件原格式与其余内容）；版本改动已提交到 dev 分支。"},{"k":"add","t":"- [ ] 写回失败即停：清单读不到或没有可写回的 version 字段时，停在第一步如实说明原因，不跳过、不伪造结果，后面的发布动作不再执行。"},{"k":"add","t":"- [ ] 发布文档逐份核对：README.md、GUIDE.md、CHANGELOG.md、FEATURES.md、AGENTS.md、DESIGN.md 及其语言变体每份都有明确的处理结论——需要优化的已随本单 AI 开发完成修改并完成各语言翻译（翻译沿用「文档与翻译」页签的翻译流程），无需优化的写明理由；不存在的文档按需自动创建。"},{"k":"add","t":"- [ ] 变更记录齐全：CHANGELOG.md 含版本 2.0.2 对应的变更记录段落。"},{"k":"add","t":"- [ ] 许可证正文唯一：项目根只保留一份许可证正文。已有合法许可证时沿用其原许可与版权信息，不因文件扩展名差异（如已有 LICENSE 而缺 LICENSE.md）再生成一份；存在多份重复许可证正文时保留有效主文件、删除多余副本，并同步更新发布文档清单与引用；候选文件许可条款有实质差异时，先经人工确认有效许可再清理；完全没有许可证文件时才按项目清单声明的许可协议准备一份，项目未声明时默认 MIT。"},{"k":"add","t":"- [ ] 处理结论留痕：本需求 test-report.md 写明本次是第几次发布检查、依据了哪些条目或 Bug（以版本计划 BLD-20261219-001 关联的已合入条目为准）、每份发布文档的处理结论，供人工核对验收。"}]}]}}],"productDocs":[],"entryFields":[]},{"short":"6c8a322","subject":"feat: 2.0.2 发布检查第 1 次 REQ-20261220-005","config":[{"path":".claude-plugin/plugin.json","status":"M","lines":{"added":["  \"version\": \"2.0.2\","],"removed":["  \"version\": \"2.0.1\","],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"ctx","t":"{"},{"k":"ctx","t":"  \"name\": \"agent-team-board\","},{"k":"del","t":"  \"version\": \"2.0.1\","},{"k":"add","t":"  \"version\": \"2.0.2\","},{"k":"ctx","t":"  \"description\": \"智能体团队看板：需求与 Bug 的文件化管理、TDD 开发流程调度、人工确认守卫与本地 Status Board 网页看板。\","},{"k":"ctx","t":"  \"author\": {"},{"k":"ctx","t":"    \"name\": \"adichou\""}]}]}},{"path":".codex-plugin/plugin.json","status":"M","lines":{"added":["  \"version\": \"2.0.2\","],"removed":["  \"version\": \"2.0.1\","],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"ctx","t":"{"},{"k":"ctx","t":"  \"name\": \"agent-team-board\","},{"k":"del","t":"  \"version\": \"2.0.1\","},{"k":"add","t":"  \"version\": \"2.0.2\","},{"k":"ctx","t":"  \"description\": \"智能体团队看板：需求与 Bug 的文件化管理、TDD 开发流程调度与本地 Status Board 网页看板。\","},{"k":"ctx","t":"  \"author\": {"},{"k":"ctx","t":"    \"name\": \"adichou\""}]}]}},{"path":".zcode-plugin/plugin.json","status":"M","lines":{"added":["  \"version\": \"2.0.2\","],"removed":["  \"version\": \"2.0.1\","],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"ctx","t":"{"},{"k":"ctx","t":"  \"name\": \"agent-team-board\","},{"k":"del","t":"  \"version\": \"2.0.1\","},{"k":"add","t":"  \"version\": \"2.0.2\","},{"k":"ctx","t":"  \"description\": \"智能体团队看板：需求与 Bug 的文件化 管理、TDD 开发流程调度、人工确认守卫与本地 Status Board 网页看板。\","},{"k":"ctx","t":"  \"author\": {"},{"k":"ctx","t":"    \"name\": \"adichou\""}]}]}},{"path":"package-lock.json","status":"M","lines":{"added":["  \"version\": \"2.0.2\",","      \"version\": \"2.0.2\","],"removed":["  \"version\": \"2.0.1\",","      \"version\": \"2.0.1\","],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"ctx","t":"{"},{"k":"ctx","t":"  \"name\": \"agent-team-board\","},{"k":"del","t":"  \"version\": \"2.0.1\","},{"k":"add","t":"  \"version\": \"2.0.2\","},{"k":"ctx","t":"  \"lockfileVersion\": 3,"},{"k":"ctx","t":"  \"requires\": true,"},{"k":"ctx","t":"  \"packages\": {"},{"k":"ctx","t":"    \"\": {"},{"k":"ctx","t":"      \"name\": \"agent-team-board\","},{"k":"del","t":"      \"version\": \"2.0.1\","},{"k":"add","t":"      \"version\": \"2.0.2\","},{"k":"ctx","t":"      \"dependencies\": {"},{"k":"ctx","t":"        \"cron-parser\": \"^5.10.6\","},{"k":"ctx","t":"        \"diff\": \"9.0.0\","}]}]}},{"path":"package.json","status":"M","lines":{"added":["  \"version\": \"2.0.2\","],"removed":["  \"version\": \"2.0.1\","],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"ctx","t":"{"},{"k":"ctx","t":"  \"name\": \"agent-team-board\","},{"k":"ctx","t":"  \"productName\": \"Agent Team Board\","},{"k":"del","t":"  \"version\": \"2.0.1\","},{"k":"add","t":"  \"version\": \"2.0.2\","},{"k":"ctx","t":"  \"atb\": {"},{"k":"ctx","t":"    \"language\": \"js\""},{"k":"ctx","t":"  },"}]}]},"deps":{"added":[],"changed":[],"removed":[]}}],"tests":[],"api":[],"docs":[],"productDocs":[],"entryFields":[]}],"config":[{"path":".claude-plugin/plugin.json","status":"M","added":["  \"version\": \"2.0.2\","],"removed":["  \"version\": \"2.0.1\","],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"ctx","t":"{"},{"k":"ctx","t":"  \"name\": \"agent-team-board\","},{"k":"del","t":"  \"version\": \"2.0.1\","},{"k":"add","t":"  \"version\": \"2.0.2\","},{"k":"ctx","t":"  \"description\": \"智能体团队看板：需求与 Bug 的文件化管理、TDD 开发流程调度、人工确认守卫与本地 Status Board 网页看板。\","},{"k":"ctx","t":"  \"author\": {"},{"k":"ctx","t":"    \"name\": \"adichou\""}]}]},{"path":".codex-plugin/plugin.json","status":"M","added":["  \"version\": \"2.0.2\","],"removed":["  \"version\": \"2.0.1\","],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"ctx","t":"{"},{"k":"ctx","t":"  \"name\": \"agent-team-board\","},{"k":"del","t":"  \"version\": \"2.0.1\","},{"k":"add","t":"  \"version\": \"2.0.2\","},{"k":"ctx","t":"  \"description\": \"智能体团队看板：需求与 Bug 的文件化管理、TDD 开发流程调度与本地 Status Board 网页看板。\","},{"k":"ctx","t":"  \"author\": {"},{"k":"ctx","t":"    \"name\": \"adichou\""}]}]},{"path":".zcode-plugin/plugin.json","status":"M","added":["  \"version\": \"2.0.2\","],"removed":["  \"version\": \"2.0.1\","],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"ctx","t":"{"},{"k":"ctx","t":"  \"name\": \"agent-team-board\","},{"k":"del","t":"  \"version\": \"2.0.1\","},{"k":"add","t":"  \"version\": \"2.0.2\","},{"k":"ctx","t":"  \"description\": \"智能体团队看板：需求与 Bug 的文件化 管理、TDD 开发流程调度、人工确认守卫与本地 Status Board 网页看板。\","},{"k":"ctx","t":"  \"author\": {"},{"k":"ctx","t":"    \"name\": \"adichou\""}]}]}],"deps":{"files":["package-lock.json","package.json"],"added":[],"changed":[],"removed":[]},"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/requirements/REQ-20261220-005/README.md","status":"M"}],"productDocs":[],"entryFields":[],"testCases":{"total":null,"invalidRefs":[]}}
```
