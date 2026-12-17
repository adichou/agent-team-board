# REQ-20261218-004 技术栈单文件接入：code-parser 统一用例源码解析，围栏名由 ATB 按语言拼接

- 状态：submitted（待人工接受）
- 创建：2026-12-17T17:26:26.609Z

## 背景

条目的 `test-cases.md` 用一种引用块登记测试用例：围栏名是 `code-ref-<语言>`，块内写明测试文件路径和方法名。ATB 靠它知道“这条规格由哪个用例验证”，并要到源码里找到这个方法，用于看板卡片展示、用例登记检查、已确认用例保护。

“到源码里找测试方法”和语言强相关，但现在有两类问题：围栏名的正则抄了六遍，前端又有一份不一致的白名单；源码解析只认 JS 和 Swift，且已确认用例保护、测试基线留存只对 JS 生效，其他语言静默不保护。

## 痛点

1. 围栏白名单六处各写一遍（`case-registration`、`refine-verification`、`refine-spec-mapping`、`refine-store`、`cron-tasks`、`worktree-verification`），前端 `case-ref.js` 是另一份。增栈漏改不报错。
2. TS 项目的已确认用例被改动不会被拦，也没有任何提示。

## 规格

### 正常流程

- **SPEC-01 文件与方法**：`stack-support/<lang>/code-parser.mjs` 导出 `version` 与：
  - `locate(source, method)`：在测试文件源码里找到指定测试方法，返回其所在行与原文；找不到或不唯一时返回原因。
  - `listMethods(source)`：列出源码里全部测试方法名。
  - `extensions`：本栈测试文件的扩展名列表（JS：`.js` `.mjs` `.cjs`；TS：`.ts` `.mts` `.cts`；Swift：`.swift`）。
- **SPEC-02 围栏名由 ATB 拼接**：围栏名固定为 `code-ref-<语言名>`，语言名取自栈目录。六处围栏正则与前端白名单改为向栈目录取语言清单，不再各写一份。
- **SPEC-03 扩展名不重复**：加载时检查不同栈的 `extensions` 不能重复声明同一扩展名，重复即报错并指出冲突的两个栈。
- **SPEC-04 TS 使用自己的围栏**：`.ts` 等文件登记在 `code-ref-ts` 下。
- **SPEC-05 现有调用方改为调用 code-parser**：`case-source.mjs` 的方法解析、`case-protection.mjs` 的已确认用例保护、`test-baseline.mjs` 的基线目录改为调用 `locate` / `listMethods` / `extensions`。JS 与 Swift 的行为与现状一致；TS 的已确认用例从此受保护。

### 异常流程

- **SPEC-06 兼容已有登记**：现有条目里指向 `.ts` 文件的 `code-ref-js` 引用块继续有效，按 TS 解析，不要求迁移。
- **SPEC-07 方法找不到或不唯一**：`locate` 返回原因，看板显示块级错误卡片，不影响同页其他用例卡。

### 界面设计

#### 界面展示

本单不新增控件。看板「测试用例」页签的用例卡片新增支持 `code-ref-ts`，外观与现有 `code-ref-js` 卡片一致；错误卡片的提示文案中英文同步。改动不改变布局，创建阶段先以文字说明，完善阶段视需要补 ui-demo.html。

## 验收标准

- [ ] JS、TS、Swift 三种测试文件的 `locate` 与 `listMethods` 结果正确（SPEC-01）
- [ ] `code-ref-ts` 引用块在看板上渲染为用例卡片并可查看源码（SPEC-02 / SPEC-04）
- [ ] 两个栈声明同一扩展名时启动报错并指出冲突的两个栈（SPEC-03）
- [ ] 指向 `.ts` 文件的旧 `code-ref-js` 引用块仍能解析并展示（SPEC-06）
- [ ] TS 条目的已确认用例被改动后上报被拦（SPEC-05）
- [ ] 六处围栏相关与前端卡片渲染的现有用例全部通过（回归）

## 边界与分工

- 依赖 [REQ-20261218-002](../REQ-20261218-002/README.md)（骨架）与 [REQ-20261218-003](../REQ-20261218-003/README.md)（package-info）。
- 运行测试命令由 [REQ-20261218-005](../REQ-20261218-005/README.md) 承担；本单只管“找到用例”，不管“运行用例”。
- Java 的源码解析不在本单。
