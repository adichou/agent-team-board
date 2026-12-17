# REQ-20261218-008 lint 规则指引按技术栈通用化，不再写死 JS

- 状态：submitted（待人工接受）
- 创建：2026-12-17T17:26:28.167Z

## 描述

eslint-policy 改为根据 getLanguage 取当前栈的 lint 配置文件，再给 Agent 任务提示词加上对应的两句话；没有 lint 配置的栈不加提示。

## 验收标准

- [ ] （待补充）
