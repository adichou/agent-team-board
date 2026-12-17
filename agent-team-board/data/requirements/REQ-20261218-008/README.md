# REQ-20261218-008 lint 规则指引按技术栈通用化，不再写死 JS

- 状态：submitted（待人工接受）
- 创建：2026-12-17T17:26:28.167Z

## 背景

ATB 给 Agent 的任务提示词里有两句话，提醒 Agent 遵守项目的代码规范：检测规则以项目自己的 lint 配置文件为准；执行前先跑真实 lint，不得改规则或忽略项来消除报错。

这两句话由 `scripts/lib/eslint-policy.mjs` 提供，现在写死了 JS：判断有没有 `package.json`，文案里写死 `eslint.config.mjs`。其他技术栈拿不到对应的提示。

## 痛点

1. 提示词只对 JS 项目生效，TS 项目的 lint 配置文件名可能不同，Swift 等栈完全没有 lint 指引。
2. 配置文件名写死，项目用 `eslint.config.js` 时提示词指向不存在的文件。

## 规格

### 正常流程

- **SPEC-01 按栈取配置文件**：lint 规则指引改为先调用 `getLanguage` 取当前技术栈，再调用该栈 `package-info` 的 `getLintConfigFile` 取项目实际使用的 lint 配置文件。
- **SPEC-02 提示词内容**：取到配置文件时，提示词加入两句话——「<语言显示名> 项目规范（任务创建时快照）：检测规则以项目 <配置文件名> 为准；执行前先运行实际 lint，不得修改规则、配置或忽略项来消除诊断。」措辞沿用现有文案，只把写死部分换成按栈取值。
- **SPEC-03 调用方**：`litenvi-policy.mjs` 拼装提示词处改用通用方法，方法名不再带 `js` 字样。

### 异常流程

- **SPEC-04 没有 lint 配置**：栈不提供 lint 配置文件，或项目里找不到配置文件时，不加这两句话，不报错。
- **SPEC-05 未识别技术栈**：不加这两句话。

### 界面设计

#### 界面展示

本单不涉及界面改动，只改提示词文字，不提供 ui-demo.html。

## 验收标准

- [ ] JS 项目（配置文件为 `eslint.config.mjs`）提示词文字与实现前完全一致（回归）
- [ ] 配置文件为 `eslint.config.js` 的项目，提示词指向该文件（SPEC-02）
- [ ] TS 项目提示词包含语言名 TypeScript 与其 lint 配置文件（SPEC-01 / SPEC-02）
- [ ] 没有 lint 配置文件的项目、Swift 项目、未识别项目：提示词不含这两句（SPEC-04 / SPEC-05）

## 边界与分工

- 依赖 [REQ-20261218-002](../REQ-20261218-002/README.md)（`getLanguage`）与 [REQ-20261218-003](../REQ-20261218-003/README.md)（`getLintConfigFile`）。
- 本单只改提示词文字，不执行 lint；lint 命令由 [REQ-20261218-005](../REQ-20261218-005/README.md) 承担。
- 把这两句话移入技能文档 `tech/<lang>.md` 的改进不在本单。
