# BUG-20261227-005 serve 类测试夹具以仓库根常量拼接 node_modules 链接进假世界，条目工作区内运行时悬空致 serve 用例环境性失败

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-27T05:32:44.846Z

## 现象

问题现象：BUG-20261227-004 实施期间复核发现，5 个 serve 类测试文件（scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002 / serve-beta-title-req-20261210-007 / serve-command-module-mode-bug-20261209-003 / serve-project-scope-bug-20261211-002 / serve-project-scope-bug-20261212-004）在文件顶部用 liteFs.symlinkSync(path.join(f_REPO, 'node_modules'), …) 把仓库根 node_modules 链进模拟 npm 安装产物；f_REPO 由 new URL('../../../../', import.meta.url) 取得（仓库根常量，另一写法变体）。条目工作区布局（BUG-20261212-011）工作区根没有 node_modules，该软链悬空，安装形态的 atb 启动解析不到依赖，用例环境性失败。复现：在干净条目工作区（工作区根无 node_modules）运行 node --test scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs → 9 例 5 失败；同一文件在主仓检出与补链后的工作区均 9/9 通过（2026-12-27 BUG-20261227-004 实施轮实测）。范围备注：BUG-20261227-004 已修 34 个确认文件（含 new URL 相对段与两个 ui 变体写法，统一经 i_dependencyRoot()），其结构守护 SC-02 的模式清单是已确认变体的封闭集合，不覆盖本单这种「仓库根常量 + path.join 拼接 node_modules 再软链」的写法，故漏网。scripts/tests/lib/source-fixture.mjs 已是布局感知共享口径（逐级向上找 node_modules，仓库根仅兜底），不在本单范围。

## 复现步骤

1.

## 期望行为
