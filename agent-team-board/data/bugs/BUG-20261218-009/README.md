# BUG-20261218-009 发布清单误归类与随包技能文档残留编号

## 问题现象

历史 fix-timer 合回后的测试记录有四处失败。共享配置扩展名规则把未声明 atb-lintest 项目的 .atb-lintest.yml 和 .swiftlint.yml 列入「配置变更」。旧路径白名单用例仍把两个 JSON 配置文件当作未归类。发布技能文档守护还发现文档中留有完整条目编号。历史失败对应的具体提交待确认。

当前基线已有 BUG-20261218-007 的相关实现、测试和文档提交，复跑没有再出现上述失败。

## 复现步骤

1. 在发生问题的历史 fix-timer 合回版本的独立检出目录执行 `npm ci`。
2. 用含变更的 JS 与 Swift 项目夹具运行 `scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs` 中 SC-07 与 SC-13。用例启动真实看板服务，打开发布计划的「清单对比」页签。历史记录显示两个 lint 文件被误归类，两个 JSON 文件的旧断言与已确认规则冲突。
3. 运行 `scripts/tests/bin/commands/stack-support-doc-packaging-bug-20261217-006.test.mjs` 的 SC-01 和 `scripts/tests/config/package.test.mjs` 的 SC-PACK-01。历史报告显示有技能文件残留完整单号；子用例的原始诊断待确认。

## 预期行为

- 配置扩展名规则应将 hooks/hooks.json 和 .claude-plugin/plugin.json 归入「配置变更」，其他不匹配任何规则的旧白名单路径仍保留为未归类。
- Swift 项目声明 atb-lintest 时，两个 lint 配置仍按精确文件规则归类。未声明时，这两个文件均不可因通用 YAML 扩展名被归入配置变更。
- 随包技能文档保留原操作规则，使用通用描述替换完整条目编号。
- 验收时复跑四条关联用例，确保全绿且 lint 零错误零警告。沿用现有 lint 规则和 ESLint 配置；受影响的旧预期为 SC-13。

### 界面展示

[打开清单对比交互演示](./ui-demo.html)

「清单对比」页签左侧继续显示配置变更和未归类候选，右侧点击文件行查看差异。演示可切换历史分类与修复后的分类，也可切换项目是否声明 atb-lintest。加载中显示进度提示，空列表显示空态，失败时提供重试。
