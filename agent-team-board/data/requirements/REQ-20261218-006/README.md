# REQ-20261218-006 技术栈单文件接入：覆盖率运行与覆盖率表提取走栈目录

- 状态：submitted（待人工接受）
- 创建：2026-12-17T17:26:27.439Z

## 背景

条目覆盖率报告和定时覆盖率任务要带覆盖率跑一遍测试，再从输出里取出覆盖率表，计算本次新增代码有多少行被覆盖。

这部分现在有两套各写一半的实现：Node 一套（`case-coverage.mjs` 读 `code-ref-js`、运行 `node --test --experimental-test-coverage`、按 node:test 的标记截取覆盖率表），Swift 另一套；定时覆盖率任务则只读 `package.json` 的 `lint` 与 `test:coverage` 脚本，其他项目每轮失败。

## 痛点

1. 覆盖率运行命令和“覆盖率表在输出的哪一段”没有统一来源，每接一个栈都要在 `case-coverage.mjs` 里再加一个分支。
2. 定时覆盖率对没有 npm 脚本的项目必然失败并自动提 Bug。
3. “新增行”的计算是语言无关的，却和语言相关的部分混在同一个模块里。

## 规格

### 正常流程

- **SPEC-01 覆盖率表提取方法**：`stack-support/<lang>/lintest-info.mjs` 增加可选的 `extractCoverageTable(output)`，返回输出里覆盖率表的文字；本栈不支持覆盖率时不提供。
- **SPEC-02 运行范围取全部语言**：条目覆盖率按 `test-cases.md` 里全部语言的引用块确定运行文件，不再只读 `code-ref-js`。
- **SPEC-03 运行命令取自栈目录**：条目覆盖率使用 `lintestAllWithCoverage`；定时覆盖率任务同样使用它，不再读 `package.json` 的脚本名。
- **SPEC-04 壳与栈分离**：`case-coverage.mjs` 只保留语言无关的部分（确定范围、调用模板、计算新增行、组织报告）；运行命令与覆盖率表提取由栈目录提供。
- **SPEC-05 三个内置栈**：JS、TS 提供 `extractCoverageTable`（按 node:test 的起止标记截取）；Swift 沿用现有 Swift 覆盖率实现。

### 异常流程

- **SPEC-06 不支持要明示**：栈目录没有 `extractCoverageTable` 时，条目覆盖率与定时覆盖率明确返回“本栈不支持覆盖率”，不伪造数字、不空转通过。
- **SPEC-07 定时覆盖率不再因缺 npm 脚本而失败**：没有 npm 脚本的项目按 SPEC-03 走栈目录命令；栈不支持时记为“不适用”并说明，不自动提 Bug。

### 界面设计

#### 界面展示

本单不新增控件。条目覆盖率报告页签与定时任务结果里的“本栈不支持覆盖率”“不适用”提示文案中英文同步。不提供 ui-demo.html。

## 验收标准

- [ ] JS 条目：覆盖率报告结果与实现前一致（回归）
- [ ] 只登记 `code-ref-ts` 引用块的条目可以生成覆盖率报告（SPEC-02）
- [ ] Swift 条目可以生成覆盖率报告，结果与现有 Swift 覆盖率一致（SPEC-05）
- [ ] 没有 `package.json` 脚本的项目，定时覆盖率任务不再每轮失败提 Bug（SPEC-07）
- [ ] 栈不提供 `extractCoverageTable` 时，两个入口都返回“本栈不支持覆盖率”（SPEC-06）

## 边界与分工

- 依赖 [REQ-20261218-005](../REQ-20261218-005/README.md)（lintest-info 命令模板）。
- “新增行”的计算逻辑不变，本单不改口径。
- Java、Go 等语言的覆盖率数据来源不在本单。
