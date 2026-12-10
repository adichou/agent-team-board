## 概览

- 关联提交：2 条（其中纯报告留痕 1 条不计入本报告）
- 开发变更文件：3 个

## 配置变更

- 本轮无

## 测试用例变更

- 统计口径：无法准确区分 AI 开发后变更——开发中途退回已计划后重新认领。撤单重排或待人工决策复工后，被退回轮次的改动已混入工作区，无法再区分它们与开发前已有内容。下列差异按 Git 提交逐笔展示，不等于开发新增
- 用例总数：28（test-cases.md 登记引用解析到的现存用例；下列差异为 Git 提交逐笔口径，不等于开发新增）
- 本轮无

## 公开接口变更

- 本轮无

## 需求说明文档变更

- 本轮无

## 本次合回的文件

- `scripts/lib/worktree.mjs`
- `scripts/web/actions/app.mjs`
- `scripts/web/app.js`

## 界面数据

```dev-changes-json
{"itemId":"BUG-20261204-004","commits":1,"excluded":1,"unreadable":[],"timeline":[{"short":"1e7d396","subject":"fix: 已合回条目的修复进不了 dev 时无法再认领：残留清理记录没有清除入口（自举死锁），BUG-20261203-006 被卡住 BUG-20261204-004","config":[],"tests":[],"api":[],"docs":[],"entryFields":[]}],"config":[],"deps":{"files":[],"added":[],"changed":[],"removed":[]},"tests":[],"api":[],"docs":[],"entryFields":[],"testBaseline":{"state":"missing","reason":"开发中途退回已计划后重新认领","detail":"撤单重排或待人工决策复工后，被退回轮次的改动已混入工作区，无法再区分它们与开发前已有内容。"},"testCases":{"total":28,"invalidRefs":[],"added":null,"modified":null,"removed":null,"unknownFiles":0}}
```
