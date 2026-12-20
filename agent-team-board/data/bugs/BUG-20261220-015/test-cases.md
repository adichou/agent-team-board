# BUG-20261220-015 用例文档

## 用例统计

- 总数：3 个真实行为用例，全部为登记的红灯用例（实现前红灯，断言失败即红，非环境 / 装配失败）。
- 预期行为覆盖：
  - EXPECT-01 说明正文带上清单对比的变更清单 → SC-01（1 例）
  - EXPECT-02 每个变更项都有对应检查要求并留痕 → SC-02（1 例）
  - EXPECT-03 无变更与无法对比时如实表述 → SC-03（1 例）
- 涉及文件 / 方法：`scripts/tests/ui/build/release-check-diff-coverage-bug-20261220-015.test.mjs`（`testCheckReqDescriptionListsDiffItems` / `testCheckReqDescriptionRequiresPerItemChecks` / `testCheckReqDescriptionNoDiffTruthful`）。
- 入口与分区：`ui/build` 分区——经 `i_openBoard` 装配 lite 世界后直接请求生产 HTTP 接口（`POST /api/build/version`、`GET /api/board`、`GET /api/item/<id>/doc/README.md`），不开页面（本单不涉及界面改动，正文内容断言经条目文档读取口观察）；git 基准与变更经 `environment.git` 真实提交进内存卷沙盒，测试数据用真实仓库形状（package.json 带 bin 声明、eslint.config.mjs、bin/cli.js）。
- 用例影响：全部为新增用例，无既有用例受影响。反查说明：本单尚未实现，不改任何生产入口；既有发布检查相关用例（`scripts/tests/ui/build/release-check-auto-accept-req-20261218-013.test.mjs` 等）断言的静态文档清单内容在本单方案里保留（design.md「风险与边界」），不受影响。
- 执行命令：
  - lint：`npx eslint scripts/tests/ui/build/release-check-diff-coverage-bug-20261220-015.test.mjs`（当前 0 错误 0 警告）
  - 用例：`node --test scripts/tests/ui/build/release-check-diff-coverage-bug-20261220-015.test.mjs`（当前 3 例全红——说明正文尚无变更清单内容）

## 具体用例

### EXPECT-01 说明正文带上清单对比的变更清单

前置数据：main 分支提交发布基线（package.json 带 `bin: { demo: 'bin/cli.js' }` 声明与 README.md）；dev 分支提交三类变更——修改 README.md、新增 eslint.config.mjs、新增 bin/cli.js。

操作：创建版本计划 2.0.2（无已接受 / 已计划 / 开发中条目，版本判稳定，自动创建「2.0.2 发布检查第 1 次」），读该需求 README 说明正文。

预期：正文写明变更清单来自清单对比，且三组变更路径全部逐行列出并标注状态（bin/cli.js 新增、eslint.config.mjs 新增、README.md 修改）。

#### 正常流程

##### SC-01 说明正文列出清单对比的全部变更项

对应预期行为：EXPECT-01。经生产 HTTP 入口创建版本计划触发检查需求创建，读条目文档断言「清单对比」表述与三个变更路径及新增 / 修改状态标注全部出现；实现前正文只有静态文档清单，三条路径断言均为红灯。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-check-diff-coverage-bug-20261220-015.test.mjs",
  "method": "testCheckReqDescriptionListsDiffItems"
}
```

### EXPECT-02 每个变更项都有对应检查要求并留痕

前置数据与操作：同 SC-01 夹具与入口。

预期：正文要求核对路径可达性（入口 / 配置变更的检查维度）、核对描述准确性（产品文档变更的检查维度），并要求检查结论写进 test-report.md 留痕。

#### 正常流程

##### SC-02 说明要求逐项核对可达性与准确性并留痕

对应预期行为：EXPECT-02。同一生产入口与观测面，断言说明正文出现「可达」（路径可达性检查要求）、「准确」（描述准确性检查要求）与「test-report」（留痕要求）；实现前三项均缺失，红灯。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-check-diff-coverage-bug-20261220-015.test.mjs",
  "method": "testCheckReqDescriptionRequiresPerItemChecks"
}
```

### EXPECT-03 无变更与无法对比时如实表述

前置数据：dev 与 main 指向同一提交（清单对比三类均无变更）。

操作：同 SC-01 入口创建版本计划并读检查需求说明。

预期：正文如实写明「三类均无变更」并按既有清单复查，不虚构任何「- 新增 / - 修改 / - 删除」形态的变更条目。

#### 正常流程

##### SC-03 无变更时说明如实表述

对应预期行为：EXPECT-03。夹具 dev 无变更，断言正文含「三类均无变更」表述且逐行扫描不存在虚构的变更条目行；实现前两项均不满足，红灯。锚点无法还原分支（已发布版本）按 design.md 沿用 `i_releaseDiffOfVersion` 既有提示口径，不另设专项用例（生产代码已在检查需求创建路径之外处理该口径，本单只消费其返回）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-check-diff-coverage-bug-20261220-015.test.mjs",
  "method": "testCheckReqDescriptionNoDiffTruthful"
}
```

## 未覆盖范围

- 清单对比识别规则本身（技术栈默认规则、手动补充声明、密钥与看板数据目录排除）：REQ-20261216-018 / BUG-20261217-024 / REQ-20261218-017 已有用例覆盖，本单只消费 `i_releaseDiffOfVersion` 返回，不重复覆盖。
- 已发布版本锚点无法还原时创建检查需求的表述：发布检查需求只对未发布版本创建（已发布版本不参与稳定性判定），该分支为防御性口径，SC-03 的「不虚构变更条目」断言已覆盖其可观察面。
