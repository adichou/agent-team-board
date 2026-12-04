## 概览

- 关联提交：2 条（其中纯报告留痕 0 条不计入本报告）
- 开发变更文件：1 个

## 配置变更

- 本轮无

## 测试用例变更

- 统计口径：无法准确区分 AI 开发后变更——开发中途退回已计划后重新认领。撤单重排或待人工决策复工后，被退回轮次的改动已混入工作区，无法再区分它们与开发前已有内容。下列差异按 Git 提交逐笔展示，不等于开发新增
- 用例总数：18（test-cases.md 登记引用解析到的现存用例；下列差异为 Git 提交逐笔口径，不等于开发新增）
- 本轮无

## 公开接口变更

- 本轮无

## 需求说明文档变更

- 本轮无

## 本次合回的文件

- `scripts/lib/cron-tasks.mjs`

## 界面数据

```dev-changes-json
{"itemId":"REQ-20261203-003","commits":2,"excluded":0,"unreadable":[],"timeline":[{"short":"ba334e2","subject":"doc: 定时任务去掉变异测试部分，全量测试加上分支覆盖率统计和用例执行耗时统计。分支覆盖率如果比前一次要低需要告警显示。用例执行耗时统计如果有用例超过 2s 执行也要告警显示 REQ-20261203-003","config":[],"tests":[],"api":[],"docs":[],"entryFields":[]},{"short":"f897fd2","subject":"feat: 定时任务去掉变异测试部分，全量测试加上分支覆盖率统计和用例执行耗时统计。分支覆盖率如果比前一次要低需要告警显示。用例执行耗时统计如果有用例超过 2s 执行也要告警显示 REQ-20261203-003","config":[],"tests":[],"api":[],"docs":[],"entryFields":[]}],"config":[],"deps":{"files":[],"added":[],"changed":[],"removed":[]},"tests":[],"api":[],"docs":[],"entryFields":[],"testBaseline":{"state":"missing","reason":"开发中途退回已计划后重新认领","detail":"撤单重排或待人工决策复工后，被退回轮次的改动已混入工作区，无法再区分它们与开发前已有内容。"},"testCases":{"total":18,"invalidRefs":[],"added":null,"modified":null,"removed":null,"unknownFiles":0}}
```
