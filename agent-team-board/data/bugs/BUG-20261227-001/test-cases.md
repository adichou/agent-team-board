# BUG-20261227-001 用例 — dev 根目录残留误提交的 Swift 探测夹具 tmp-probe-pkg/

## 用例统计

- **总数：1 例登记用例**（本单新行为红灯 1 例；另含 1 项护栏口径的不变量并入同一用例，不单独登记），分布在 1 个测试文件的 1 个具名方法：
  - EXPECT-01（仓库源码树不再携带探测夹具）：SC-01，1 例——`scripts/tests/config/package-bug-20261227-001.test.mjs` 的 `testRepoRootLeavesNoSwiftProbeFixture`（分析阶段登记红灯，2026-12-27 在工作区基线 62dfe6e6f 实测红灯有效）。
  - EXPECT-02（npm 发布行为保持不变）：豁免专用用例（见下），其不变量断言并入 SC-01 的预期 1。
- **用例影响**：本单不修改任何既有用例——新增 1 例（SC-01，登记）、无修改 / 无删除。核查范围：`scripts/tests/` 全目录与 `tmp-probe-pkg` 无关联（全仓检索 `tmp-probe-pkg` 仅命中夹具自身与条目文档，零测试或脚本引用），无受影响用例。
- **分区与入口记录**（`atb/no-undeclared-entry-in-test` config 分区）：文件在 `scripts/tests/config/`，按 `package.json` 守护名族命名（`package-bug-20261227-001.test.mjs`）；每例真实读取仓库 `package.json` 并对读取结果断言（预期 1），仓库根目录树按磁盘口径观测（lite-fs `t_mock({ exclude: [REAL_ROOT] })` 透传真实读取，写法与同目录 `package.test.mjs` 一致）；无 helper 链、无页面 / CLI 入口。
- **验证范围与命令**（v2：lint + 本单关联用例）：
  - 单跑本单用例：`node --test --test-name-pattern "SC-01 检出仓库根不再残留 Swift 探测夹具 tmp-probe-pkg/" scripts/tests/config/package-bug-20261227-001.test.mjs`
  - 静态检查：`npm run lint`
  - npm 包不带出复核（人工核验用，非常规入口）：`npm pack --dry-run`（包内应无 `tmp-probe-pkg`）
- **当前红绿结果**（2026-12-27，工作区 `atb/BUG-20261227-001` 基线 62dfe6e6f 实测）：SC-01 红灯有效（`not ok`，`ERR_ASSERTION`，红在预期 2「仓库根不应残留 tmp-probe-pkg/」；预期 1 清单断言通过）；`npm run lint` 通过（0 错误 0 警告）。修复（删除 tmp-probe-pkg/）后 SC-01 应整体转绿。

## 具体用例

### EXPECT-01 仓库源码树不再携带探测夹具（本单新行为）

从源码树删除 `tmp-probe-pkg/`（删除 3 个被跟踪文件与目录，随本单收口提交进 dev，删除以提交留痕）；此后 dev 及任何新检出中该目录不存在，2.0.3 及之后版本的源码树、标签与源码归档不再包含它。验收：本单新登记红灯用例 `scripts/tests/config/package-bug-20261227-001.test.mjs` 的 SC-01（testRepoRootLeavesNoSwiftProbeFixture）由红转绿——当前 dev 上断言「检出仓库根不存在 tmp-probe-pkg/」真实红灯，修复（删除目录）后转绿。

#### 正常流程

##### SC-01 检出仓库根不再残留 Swift 探测夹具 tmp-probe-pkg/

- **对应预期行为**：EXPECT-01（主）；同时覆盖 EXPECT-02 的不变量断言（预期 1）。
- **前置数据**：无种子数据——守护用例直接观测真实检出仓库（lite-fs 排除仓库根透传真实读取）。
- **真实入口操作**：读取仓库真实 `package.json` 的 `files` 白名单；探测真实检出仓库根的 `tmp-probe-pkg/` 目录存在性。
- **预期（红灯落在预期 2）**：
  - 预期 1（不变量，当前绿）：`files` 白名单（含 `!` 否定项归一）不声明 `tmp-probe-pkg`——npm 发布清单不携带夹具（EXPECT-02 的事实）。
  - 预期 2（本单新行为，当前红）：`fs.existsSync(<检出仓库根>/tmp-probe-pkg)` 为 `false`——夹具目录退出源码树；当前 dev 红灯（目录存在），开发删除后转绿。
- **独立观测与诊断**：两条断言均在用例体内、带中文诊断消息；红灯实测诊断「仓库根不应残留 Swift 探测夹具 tmp-probe-pkg/ 目录（BUG-20261222-012 收口提交 d4fe8a391 误提交，BUG-20261227-001 修复应删除）」，`code: 'ERR_ASSERTION'`。
- **判定口径说明**：按检出树磁盘口径断言（config 分区读真实仓库的既有形态）；若有人在检出里本地重建同名目录（未提交）用例同样红——探测夹具应放仓库外的临时目录，这是有意的卫生语义。

```code-ref-js
{
  "path": "scripts/tests/config/package-bug-20261227-001.test.mjs",
  "method": "testRepoRootLeavesNoSwiftProbeFixture"
}
```

### EXPECT-02 npm 发布行为保持不变（不变量，护栏口径）

修复不得通过把 `tmp-probe-pkg` 加入 `package.json` 的 `files` 白名单等方式「转正」夹具：`files` 白名单及其否定项均不声明 `tmp-probe-pkg`，npm 包继续不带出该目录（当前已成立，修复前后都不得改变）。验收：`npm pack --dry-run` 包内无 `tmp-probe-pkg`；该事实由 SC-01 内的清单读取断言一并守护（并入同一用例，不单独登记护栏用例）。

豁免专用用例：本预期是不变量护栏（当前已成立、修复中不得改变），非本单新行为，无可产出有效断言红灯的用例——按「护栏用例不登记」口径不单独登记；其事实断言已并入 SC-01 预期 1（真实读取 `files` 白名单断言不声明 `tmp-probe-pkg`），随 SC-01 由红转绿一并回归；npm 包不带出另可人工复核 `npm pack --dry-run`（2026-12-27 实测包内 200 文件 0 处 `tmp-probe-pkg`）。
