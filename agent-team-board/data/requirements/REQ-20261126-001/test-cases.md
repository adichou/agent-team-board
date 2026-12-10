# 测试用例 — REQ-20261126-001 单一 npm 包交付

## 用例统计

第一阶段登记 3 项打包验证和 2 项旧命令删除验证，五项新版验收均在现有实现上复现断言红灯。已有 5 个红灯用例针对上一版 `atb plugin publish`，后续分析按新版规格修订或替换。

| 用例 | 对应规格 | 验证方式 |
| --- | --- | --- |
| SC-NPM-01 必需文件 | SPEC-01、SPEC-04 | 执行模拟打包，核对 CLI 入口、看板运行文件、三个宿主插件所需文件和用户文档已收录，开发看板数据、测试和本机配置已排除。 |
| SC-NPM-02 版本和入口 | SPEC-02、SPEC-04 | 读取包内的 npm 清单和三个宿主清单，核对版本一致，并确认 `bin.atb` 指向包内文件。 |
| SC-NPM-03 运行依赖声明 | SPEC-04 | 检查包内的运行依赖声明，确保发布包没有指向开发机的本地路径。 |
| SC-NPM-04 删除旧目录导出 | SPEC-05 | CLI 帮助不再列出 `atb pack`。调用旧命令按未知命令退出，输出目录不存在或内容保持原样。核对当前安装和打包文档已改用 npm。该项独立于模拟打包能力。 |
| SC-NPM-05 删除旧安装器入口 | SPEC-05 | 分别执行 `atb cli install`、`atb cli uninstall`、`atb cli status`，均走普通未知命令分支，原有链接和目录保持原样。核对现有 `bin.atb` 的验收用例仍通过。以此替换 `cli-bin-req-20261116-001.test.mjs` 中专门检查退役提示的断言。 |

SC-NPM-01 至 SC-NPM-03 依赖 `litenvi-node` REQ-20261127-001。安装并启动 CLI 和看板、新增宿主随版本升级交付、插件依赖的实际解析与宿主加载，留待后续独立自动化验证。旧目录导出的成功用例随该行为退役；其中仍然适用的入包及排除条件迁入 SC-NPM-01。


### 既有用例影响

- 旧版发布命令的 5 例（`plugin-publish-req-20261126-001.test.mjs`）整体替换为单包内容与命令移除用例。
- `cli-bin-req-20261116-001.test.mjs` 的 SC-CLIBIN-03、04 迁入 SC-NPM-05，保留零文件副作用，预期改为通用未知命令。真实目录安装及 npm 命令提示保持原预期。
- `plugin-pack.test.mjs`、`plugin-pack-req-20261104-001.test.mjs` 及 `plugin-pack-bug-20261019-001.test.mjs` 的旧目录导出操作随命令取消。用户包中的可迁移文件选取断言由 SC-NPM-01 承接。旧缓存问题和真实安装仍另行验证。
- `skill-desc.test.mjs`、`skill-eslint-wording-req-20261116-002.test.mjs` 的技能和命令内容检查继续使用真实分发内容，输入由旧目录导出改为模拟 npm 包快照；六条既有护栏迁入同一 npm 包交付测试文件，保持原业务断言。
- `case-registration-req-20261125-004.test.mjs` 的 SC-09、SC-11 保留真实调度/领取及技能内容断言，改读取真实交付技能文本，分发收录由 SC-NPM-01 验证。

实际验证命令为 `node --test scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs`。当前 npm 模拟能成功生成快照，三个包用例分别因 Claude Code 清单缺失、现有清单版本不同及 litenvi-node 使用本地路径而失败；两个 CLI 用例因旧分支仍可执行而失败。

## 具体用例

### SPEC-01 和 SPEC-04 包内容

#### SC-NPM-01 单包收录用户文件并排除开发文件

```code-ref-js
{
  "path": "scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs",
  "method": "testNpmPackageFiles"
}
```

### SPEC-02 和 SPEC-04 入口与版本

#### SC-NPM-02 包入口存在且各清单版本一致

```code-ref-js
{
  "path": "scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs",
  "method": "testNpmPackageVersions"
}
```

### SPEC-04 运行依赖

#### SC-NPM-03 发行包依赖不引用本机路径

```code-ref-js
{
  "path": "scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs",
  "method": "testNpmPackageDependencies"
}
```

### SPEC-05 移除旧命令

#### SC-NPM-04 旧目录导出从 CLI 删除

```code-ref-js
{
  "path": "scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs",
  "method": "testRemovedPackCommand"
}
```

#### SC-NPM-05 旧安装器三个入口从 CLI 删除

```code-ref-js
{
  "path": "scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs",
  "method": "testRemovedCliInstaller"
}
```
