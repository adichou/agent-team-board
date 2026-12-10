## 概览

- 关联提交：3 条（其中纯报告留痕 0 条不计入本报告）
- 开发变更文件：6 个

## 配置变更

- 8beac9a fix: 删除 hooks 目录下的 claud.josn BUG-20261201-001
  - `hooks/claude.json`（+0 −28）
    - − {
    - −   "hooks": {
    - −     "PreToolUse": [
    - −       {
    - −         "matcher": "Edit|Write",
    - −         "hooks": [
    - −           {
    - −             "type": "command",
    - −             "command": "node \"${CLAUDE_PLUGIN_ROOT}/scripts/state-guard.mjs\" file",
    - −             "timeout": 10,
    - −             "statusMessage": "看板状态守卫：检查 status.json 直写"
    - −           }
    - −         ]
    - −       },
    - −       {
    - −         "matcher": "Bash",
    - −         "hooks": [
    - −           {
    - −             "type": "command",
    - −             "command": "node \"${CLAUDE_PLUGIN_ROOT}/scripts/state-guard.mjs\" bash",
    - −             "timeout": 10,
    - −             "statusMessage": "看板状态守卫：人工专属状态命令与流程外提交"
    - −           }
    - −         ]
    - −       }
    - −     ]
    - −   }
    - − }

## 测试用例变更

- 统计口径：无法准确区分 AI 开发后变更——开发中途退回已计划后重新认领。撤单重排或待人工决策复工后，被退回轮次的改动已混入工作区，无法再区分它们与开发前已有内容。下列差异按 Git 提交逐笔展示，不等于开发新增
- 用例总数：1（test-cases.md 登记引用解析到的现存用例；下列差异为 Git 提交逐笔口径，不等于开发新增）
- 7d06b87 test: 删除 hooks 目录下的 claud.josn BUG-20261201-001
  - `scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs`（修改文件）：新增用例「SC-CLAUDE-01 发行包移除 Claude 专用写入守卫」；未改 11 个；用例外代码有变更；行 +24 −0
    - + 
    - + /**
    - +  * 场景：发布包撤除 Claude 专用写入守卫。
    - +  * 输入：【文件】项目清单与钩子配置；【命令】模拟 npm pack。
    - +  * 预期：保留插件和其他宿主的守卫，移除 Claude 专用配置及其清单接线。
    - +  * 单号：BUG-20261201-001
    - +  */
    - + test('SC-CLAUDE-01 发行包移除 Claude 专用写入守卫', function testClaudePackageOmitsWriteGuard(t) {
    - +   // 输入：打包当前项目。
    - +   f_setup(t);
    - +   const { result, report, read } = i_packAtbSnapshot();
    - + 
    - +   // 预期 1：保留其他宿主的接线与共用脚本。
    - +   assert.equal(result.status, 0, '模拟 npm 应成功生成发行包');
    - +   const files = new Set(report.files.map(file => file.path));
    - +   for (const name of ['hooks/hooks.json', 'hooks/codex.json', 'scripts/state-guard.mjs']) {
    - +     assert.ok(files.has(name), `发行包应保留 ${name}`);
    - +   }
    - +   const manifest = JSON.parse(read('.claude-plugin/plugin.json'));
    - + 
    - +   // 预期 2：撤除 Claude 专用配置和显式接线。
    - +   assert.equal(files.has('hooks/claude.json'), false, '发行包应移除 hooks/claude.json');
    - +   assert.equal(Object.hasOwn(manifest, 'hooks'), false, 'Claude 清单应撤除显式钩子接线');
    - + });
  - `scripts/tests/config/claude.test.mjs`（删除文件）：移除用例「Claude hook 配置声明 command 型守卫并覆盖文件写入与 Bash」；行 +0 −26
    - − // ATB 的 Claude Code 钩子配置守护（hooks/claude.json）。
    - − // 配置读取经 lite-fs 门面并完成 mock 装配（排除仓库根透传真实配置，内存卷不遮蔽）；
    - − // new URL(import.meta.url) 是配置守护的真实读取证据形态（lite-fs mock 分派对 file: URL
    - − // 归一为真实路径后按排除目录透传）。
    - − import assert from 'node:assert/strict';
    - − import { test } from 'node:test';
    - − import { fileURLToPath } from 'node:url';
    - − import liteFs from 'litenvi-node/lite-fs.mjs';
    - − 
    - − const REAL_ROOT = fileURLToPath(new URL('../../../', import.meta.url));
    - − 
    - − /** 场景：读取 Claude 发布配置，核对钩子覆盖的工具名与守卫命令声明。
    - −  * 输入：【文件】真实 hooks/claude.json。
    - −  * 预期：配置含 command 型 Node 守卫并覆盖 Edit|Write 与 Bash。
    - −  * 单号：REQ-20261126-001 */
    - − test('Claude hook 配置声明 command 型守卫并覆盖文件写入与 Bash', function test_Claude_hook配置声明command型守卫并覆盖文件写入与Bash() {
    - −   liteFs.t_mock({ exclude: [REAL_ROOT] });
    - −   try {
    - −     const config = JSON.parse(liteFs.readFileSync(new URL('../../../hooks/claude.json', import.meta.url), 'utf8'));
    - −     assert.ok(Array.isArray(config.hooks.PreToolUse), 'hooks.PreToolUse 应声明 Claude 工具调用前的钩子列表');
    - −     assert.deepEqual(config.hooks.PreToolUse.map(entry => entry.matcher), ['Edit|Write', 'Bash'], '应按宿主内置工具名覆盖文件写入与 Bash');
    - −     const handler = config.hooks.PreToolUse[0].hooks[0];
    - −     assert.equal(handler.type, 'command', 'Claude 应使用 command 型 hook');
    - −     assert.match(handler.command, /^node "\$\{CLAUDE_PLUGIN_ROOT\}\/scripts\/state-guard\.mjs" file$/, 'command 应声明插件根变量下的 Node 守卫与 file 模式');
    - −   } finally { liteFs.t_unmock(); }
    - − });

## 公开接口变更

- 本轮无

## 需求说明文档变更

- 7cbf064 doc: 删除 hooks 目录下的 claud.josn BUG-20261201-001
  - `agent-team-board/data/bugs/BUG-20261201-001/README.md`（修改文件）：行 +52 −4
    - + - 标题里的 `claud.josn` 是笔误，实际指 `hooks/claude.json`（人工在 2026-11-30 第 1 轮分析已确认）
    - + ## 问题现象
    - + **用户报告**：Claude 插件清单里仍挂接着一份 Claude 专用的写入守卫配置（`.claude-plugin/plugin.json` 的 `hooks` 字段指向 `hooks/claude.json`），用户不需要它，希望删掉。
    - + **已核实的事实（分析时对照代码）**：
    - + 
    - + - `hooks/claude.json` 由 REQ-20261126-001 引入，内容是两条 Claude Code 的 PreToolUse 钩子：文件写入（`Edit|Write`）和 Bash 命令各启动一次 `scripts/state-guard.mjs`。
    - + - 这份配置和 Codex 的 `hooks/codex.json`、ZCode 的 `hooks/hooks.json` 作用相同，都是让宿主在 Agent 改文件、跑命令之前先过一遍看板守卫。区别只在宿主格式不同。
    - + - 人工确认（第 1 轮作答）：删除后 Claude 不需要再执行这份守卫。
    - + 
    - + **后果**：用户在 Claude Code 里加载 ATB 插件时，会被这份多余的钩子配置要求信任和执行守卫；仓库里也要为一份不再需要的配置维护测试。
    - + 
    - + 环境：本仓库 dev 分支，已安装依赖（`npm install`）。
    - + 1. 打开仓库根的 `hooks/` 目录，看到 `claude.json`、`codex.json`、`hooks.json` 三份配置。
    - + 2. 打开 `.claude-plugin/plugin.json`，看到 `"hooks": "./hooks/claude.json"`。
    - + 3. 在仓库根执行 `npm pack --json`，查看产出的文件清单，里面有 `hooks/claude.json`。
    - + 
    - + 以上是修复前的状态。开发已在本条目分支上删除这两处（提交 104b4ff7），所以现在在条目工作区里照做会看到：`hooks/` 下只剩 `codex.json`、`hooks.json`，Claude 清单没有 `hooks` 字段，包内也没有 `hooks/claude.json`。
    - + 
    - + ## 预期行为
    - + 
    - + ### EXPECT-01 移除 Claude 专用配置
    - + 
    - + **正常流程**
    - + 
    - + - 操作：仓库删除 `hooks/claude.json`；`.claude-plugin/plugin.json` 删除 `hooks` 字段。
    - + - 结果：`npm pack` 打出的发行包里不再有 `hooks/claude.json`，包内 Claude 清单没有 `hooks` 字段。
    - + - 不改变的部分：
    - +   - `.claude-plugin/plugin.json` 本身保留（Claude 插件仍然发布，技能和命令仍可用），`name`、`version` 不变。
    - +   - `hooks/hooks.json`（ZCode）、`hooks/codex.json`（Codex）和共用脚本 `scripts/state-guard.mjs` 原样保留并在包内。
    - +   - `package.json` 的 `files` 白名单不变（`hooks/`、`.claude-plugin` 仍在白名单内）。
    - + - 验收条件：
    - +   1. 打包成功（退出码 0）。
    - +   2. 包内文件清单不含 `hooks/claude.json`。
    - +   3. 包内 `.claude-plugin/plugin.json` 解析后没有 `hooks` 属性。
    - +   4. 包内仍有 `hooks/hooks.json`、`hooks/codex.json`、`scripts/state-guard.mjs`。
    - +   5. 全仓 lint（`npx eslint . --max-warnings 0`）0 错 0 警告；全量测试 `npm test` 通过。
    - + 
    - + **异常流程**
    - + 
    - + 本单只删除一份静态配置和一处清单字段，没有运行时输入、网络请求、等待或重试路径，不涉及取消、超时、竞态和错误反馈。打包失败属于 REQ-20261126-001 的范围，这里只要求打包成功。
    - + 
    - + **待确认（不影响本单验收）**
    - + 
    - + Claude Code 会自动发现插件根下默认位置的 `hooks/hooks.json`。包内仍保留这份 ZCode 格式的配置（字段是 `type: "process"` 和 `${ZCODE_PLUGIN_ROOT}`），Claude Code 加载时是否会把它当钩子读、读到不认识的格式会不会报错，本次没有在 Claude Code 真机验证，查不到可靠依据。若真机上出现钩子加载报错，再另行登记。
    - + 
    - + ### 界面设计
    - + 
    - + 本单不涉及界面改动：删除的是插件配置文件和清单字段，看板网页和命令行输出均无变化，没有需要设计的控件、布局或状态反馈。
    - + 
    - + #### 界面展示
    - + 
    - + 不涉及界面改动，不提供 ui-demo.html。
    - − ## 现象
    - − （待补充）
    - − 1.
    - − ## 期望行为
  - `agent-team-board/data/bugs/BUG-20261201-001/design.md`（修改文件）：行 +3 −3
    - + - 引入来源：REQ-20261126-001（统一 npm 包交付时新增 `.claude-plugin/plugin.json` 与 `hooks/claude.json`，并在清单里接线；已用 `git log -- hooks/claude.json` 核验该文件的引入提交属于此单）
    - + 不是代码缺陷。REQ-20261126-001 按「三宿主都提供守卫」的目标加了 Claude 专用配置，人工随后确认 Claude 不需要这份守卫，于是整体撤除。处理方式只有两步：删除 `hooks/claude.json`，删除 `.claude-plugin/plugin.json` 的 `hooks` 字段；同时淘汰只为这份配置服务的守护用例（见 test-cases.md「用例影响」）。不涉及开源选型。
    - + 
    - − - 引入来源：REQ-… / BUG-…（编号需经 `atb list` 核验真实存在）
    - − - 引入来源：未定位（排查过程：…）
    - − - （登记时暂空：尚未排查）

## 本次合回的文件

- `.claude-plugin/plugin.json`
- `hooks/claude.json`
- `scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs`
- `scripts/tests/config/claude.test.mjs`
- `agent-team-board/data/bugs/BUG-20261201-001/README.md`
- `agent-team-board/data/bugs/BUG-20261201-001/design.md`

## 界面数据

```dev-changes-json
{"itemId":"BUG-20261201-001","commits":3,"excluded":0,"unreadable":[],"timeline":[{"short":"7cbf064","subject":"doc: 删除 hooks 目录下的 claud.josn BUG-20261201-001","config":[],"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261201-001/README.md","status":"M","lines":{"added":["- 标题里的 \u0060claud.josn\u0060 是笔误，实际指 \u0060hooks/claude.json\u0060（人工在 2026-11-30 第 1 轮分析已确认）","## 问题现象","**用户报告**：Claude 插件清单里仍挂接着一份 Claude 专用的写入守卫配置（\u0060.claude-plugin/plugin.json\u0060 的 \u0060hooks\u0060 字段指向 \u0060hooks/claude.json\u0060），用户不需要它，希望删掉。","**已核实的事实（分析时对照代码）**：","","- \u0060hooks/claude.json\u0060 由 REQ-20261126-001 引入，内容是两条 Claude Code 的 PreToolUse 钩子：文件写入（\u0060Edit|Write\u0060）和 Bash 命令各启动一次 \u0060scripts/state-guard.mjs\u0060。","- 这份配置和 Codex 的 \u0060hooks/codex.json\u0060、ZCode 的 \u0060hooks/hooks.json\u0060 作用相同，都是让宿主在 Agent 改文件、跑命令之前先过一遍看板守卫。区别只在宿主格式不同。","- 人工确认（第 1 轮作答）：删除后 Claude 不需要再执行这份守卫。","","**后果**：用户在 Claude Code 里加载 ATB 插件时，会被这份多余的钩子配置要求信任和执行守卫；仓库里也要为一份不再需要的配置维护测试。","","环境：本仓库 dev 分支，已安装依赖（\u0060npm install\u0060）。","1. 打开仓库根的 \u0060hooks/\u0060 目录，看到 \u0060claude.json\u0060、\u0060codex.json\u0060、\u0060hooks.json\u0060 三份配置。","2. 打开 \u0060.claude-plugin/plugin.json\u0060，看到 \u0060\"hooks\": \"./hooks/claude.json\"\u0060。","3. 在仓库根执行 \u0060npm pack --json\u0060，查看产出的文件清单，里面有 \u0060hooks/claude.json\u0060。","","以上是修复前的状态。开发已在本条目分支上删除这两处（提交 104b4ff7），所以现在在条目工作区里照做会看到：\u0060hooks/\u0060 下只剩 \u0060codex.json\u0060、\u0060hooks.json\u0060，Claude 清单没有 \u0060hooks\u0060 字段，包内也没有 \u0060hooks/claude.json\u0060。","","## 预期行为","","### EXPECT-01 移除 Claude 专用配置","","**正常流程**","","- 操作：仓库删除 \u0060hooks/claude.json\u0060；\u0060.claude-plugin/plugin.json\u0060 删除 \u0060hooks\u0060 字段。","- 结果：\u0060npm pack\u0060 打出的发行包里不再有 \u0060hooks/claude.json\u0060，包内 Claude 清单没有 \u0060hooks\u0060 字段。","- 不改变的部分：","  - \u0060.claude-plugin/plugin.json\u0060 本身保留（Claude 插件仍然发布，技能和命令仍可用），\u0060name\u0060、\u0060version\u0060 不变。","  - \u0060hooks/hooks.json\u0060（ZCode）、\u0060hooks/codex.json\u0060（Codex）和共用脚本 \u0060scripts/state-guard.mjs\u0060 原样保留并在包内。","  - \u0060package.json\u0060 的 \u0060files\u0060 白名单不变（\u0060hooks/\u0060、\u0060.claude-plugin\u0060 仍在白名单内）。","- 验收条件：","  1. 打包成功（退出码 0）。","  2. 包内文件清单不含 \u0060hooks/claude.json\u0060。","  3. 包内 \u0060.claude-plugin/plugin.json\u0060 解析后没有 \u0060hooks\u0060 属性。","  4. 包内仍有 \u0060hooks/hooks.json\u0060、\u0060hooks/codex.json\u0060、\u0060scripts/state-guard.mjs\u0060。","  5. 全仓 lint（\u0060npx eslint . --max-warnings 0\u0060）0 错 0 警告；全量测试 \u0060npm test\u0060 通过。","","**异常流程**","","本单只删除一份静态配置和一处清单字段，没有运行时输入、网络请求、等待或重试路径，不涉及取消、超时、竞态和错误反馈。打包失败属于 REQ-20261126-001 的范围，这里只要求打包成功。","","**待确认（不影响本单验收）**","","Claude Code 会自动发现插件根下默认位置的 \u0060hooks/hooks.json\u0060。包内仍保留这份 ZCode 格式的配置（字段是 \u0060type: \"process\"\u0060 和 \u0060${ZCODE_PLUGIN_ROOT}\u0060），Claude Code 加载时是否会把它当钩子读、读到不认识的格式会不会报错，本次没有在 Claude Code 真机验证，查不到可靠依据。若真机上出现钩子加载报错，再另行登记。","","### 界面设计","","本单不涉及界面改动：删除的是插件配置文件和清单字段，看板网页和命令行输出均无变化，没有需要设计的控件、布局或状态反馈。","","#### 界面展示","","不涉及界面改动，不提供 ui-demo.html。"],"removed":["## 现象","（待补充）","1.","## 期望行为"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":3,"rows":[{"k":"ctx","t":"- 状态：submitted（待人工接受）"},{"k":"ctx","t":"- 归属：独立 Bug（引入来源见 design.md）"},{"k":"ctx","t":"- 创建：2026-11-30T17:52:21.700Z"},{"k":"add","t":"- 标题里的 \u0060claud.josn\u0060 是笔误，实际指 \u0060hooks/claude.json\u0060（人工在 2026-11-30 第 1 轮分析已确认）"},{"k":"ctx","t":""},{"k":"del","t":"## 现象"},{"k":"add","t":"## 问题现象"},{"k":"ctx","t":""},{"k":"del","t":"（待补充）"},{"k":"add","t":"**用户报告**：Claude 插件清单里仍挂接着一份 Claude 专用的写入守卫配置（\u0060.claude-plugin/plugin.json\u0060 的 \u0060hooks\u0060 字段指向 \u0060hooks/claude.json\u0060），用户不需要它，希望删掉。"},{"k":"ctx","t":""},{"k":"add","t":"**已核实的事实（分析时对照代码）**："},{"k":"add","t":""},{"k":"add","t":"- \u0060hooks/claude.json\u0060 由 REQ-20261126-001 引入，内容是两条 Claude Code 的 PreToolUse 钩子：文件写入（\u0060Edit|Write\u0060）和 Bash 命令各启动一次 \u0060scripts/state-guard.mjs\u0060。"},{"k":"add","t":"- 这份配置和 Codex 的 \u0060hooks/codex.json\u0060、ZCode 的 \u0060hooks/hooks.json\u0060 作用相同，都是让宿主在 Agent 改文件、跑命令之前先过一遍看板守卫。区别只在宿主格式不同。"},{"k":"add","t":"- 人工确认（第 1 轮作答）：删除后 Claude 不需要再执行这份守卫。"},{"k":"add","t":""},{"k":"add","t":"**后果**：用户在 Claude Code 里加载 ATB 插件时，会被这份多余的钩子配置要求信任和执行守卫；仓库里也要为一份不再需要的配置维护测试。"},{"k":"add","t":""},{"k":"ctx","t":"## 复现步骤"},{"k":"ctx","t":""},{"k":"del","t":"1."},{"k":"add","t":"环境：本仓库 dev 分支，已安装依赖（\u0060npm install\u0060）。"},{"k":"ctx","t":""},{"k":"del","t":"## 期望行为"},{"k":"add","t":"1. 打开仓库根的 \u0060hooks/\u0060 目录，看到 \u0060claude.json\u0060、\u0060codex.json\u0060、\u0060hooks.json\u0060 三份配置。"},{"k":"add","t":"2. 打开 \u0060.claude-plugin/plugin.json\u0060，看到 \u0060\"hooks\": \"./hooks/claude.json\"\u0060。"},{"k":"add","t":"3. 在仓库根执行 \u0060npm pack --json\u0060，查看产出的文件清单，里面有 \u0060hooks/claude.json\u0060。"},{"k":"add","t":""},{"k":"add","t":"以上是修复前的状态。开发已在本条目分支上删除这两处（提交 104b4ff7），所以现在在条目工作区里照做会看到：\u0060hooks/\u0060 下只剩 \u0060codex.json\u0060、\u0060hooks.json\u0060，Claude 清单没有 \u0060hooks\u0060 字段，包内也没有 \u0060hooks/claude.json\u0060。"},{"k":"add","t":""},{"k":"add","t":"## 预期行为"},{"k":"add","t":""},{"k":"add","t":"### EXPECT-01 移除 Claude 专用配置"},{"k":"add","t":""},{"k":"add","t":"**正常流程**"},{"k":"add","t":""},{"k":"add","t":"- 操作：仓库删除 \u0060hooks/claude.json\u0060；\u0060.claude-plugin/plugin.json\u0060 删除 \u0060hooks\u0060 字段。"},{"k":"add","t":"- 结果：\u0060npm pack\u0060 打出的发行包里不再有 \u0060hooks/claude.json\u0060，包内 Claude 清单没有 \u0060hooks\u0060 字段。"},{"k":"add","t":"- 不改变的部分："},{"k":"add","t":"  - \u0060.claude-plugin/plugin.json\u0060 本身保留（Claude 插件仍然发布，技能和命令仍可用），\u0060name\u0060、\u0060version\u0060 不变。"},{"k":"add","t":"  - \u0060hooks/hooks.json\u0060（ZCode）、\u0060hooks/codex.json\u0060（Codex）和共用脚本 \u0060scripts/state-guard.mjs\u0060 原样保留并在包内。"},{"k":"add","t":"  - \u0060package.json\u0060 的 \u0060files\u0060 白名单不变（\u0060hooks/\u0060、\u0060.claude-plugin\u0060 仍在白名单内）。"},{"k":"add","t":"- 验收条件："},{"k":"add","t":"  1. 打包成功（退出码 0）。"},{"k":"add","t":"  2. 包内文件清单不含 \u0060hooks/claude.json\u0060。"},{"k":"add","t":"  3. 包内 \u0060.claude-plugin/plugin.json\u0060 解析后没有 \u0060hooks\u0060 属性。"},{"k":"add","t":"  4. 包内仍有 \u0060hooks/hooks.json\u0060、\u0060hooks/codex.json\u0060、\u0060scripts/state-guard.mjs\u0060。"},{"k":"add","t":"  5. 全仓 lint（\u0060npx eslint . --max-warnings 0\u0060）0 错 0 警告；全量测试 \u0060npm test\u0060 通过。"},{"k":"add","t":""},{"k":"add","t":"**异常流程**"},{"k":"add","t":""},{"k":"add","t":"本单只删除一份静态配置和一处清单字段，没有运行时输入、网络请求、等待或重试路径，不涉及取消、超时、竞态和错误反馈。打包失败属于 REQ-20261126-001 的范围，这里只要求打包成功。"},{"k":"add","t":""},{"k":"add","t":"**待确认（不影响本单验收）**"},{"k":"add","t":""},{"k":"add","t":"Claude Code 会自动发现插件根下默认位置的 \u0060hooks/hooks.json\u0060。包内仍保留这份 ZCode 格式的配置（字段是 \u0060type: \"process\"\u0060 和 \u0060${ZCODE_PLUGIN_ROOT}\u0060），Claude Code 加载时是否会把它当钩子读、读到不认识的格式会不会报错，本次没有在 Claude Code 真机验证，查不到可靠依据。若真机上出现钩子加载报错，再另行登记。"},{"k":"add","t":""},{"k":"add","t":"### 界面设计"},{"k":"add","t":""},{"k":"add","t":"本单不涉及界面改动：删除的是插件配置文件和清单字段，看板网页和命令行输出均无变化，没有需要设计的控件、布局或状态反馈。"},{"k":"add","t":""},{"k":"add","t":"#### 界面展示"},{"k":"add","t":""},{"k":"add","t":"不涉及界面改动，不提供 ui-demo.html。"}]}]}},{"path":"agent-team-board/data/bugs/BUG-20261201-001/design.md","status":"M","lines":{"added":["- 引入来源：REQ-20261126-001（统一 npm 包交付时新增 \u0060.claude-plugin/plugin.json\u0060 与 \u0060hooks/claude.json\u0060，并在清单里接线；已用 \u0060git log -- hooks/claude.json\u0060 核验该文件的引入提交属于此单）","不是代码缺陷。REQ-20261126-001 按「三宿主都提供守卫」的目标加了 Claude 专用配置，人工随后确认 Claude 不需要这份守卫，于是整体撤除。处理方式只有两步：删除 \u0060hooks/claude.json\u0060，删除 \u0060.claude-plugin/plugin.json\u0060 的 \u0060hooks\u0060 字段；同时淘汰只为这份配置服务的守护用例（见 test-cases.md「用例影响」）。不涉及开源选型。",""],"removed":["- 引入来源：REQ-… / BUG-…（编号需经 \u0060atb list\u0060 核验真实存在）","- 引入来源：未定位（排查过程：…）","- （登记时暂空：尚未排查）"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":6,"rows":[{"k":"ctx","t":""},{"k":"ctx","t":"本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）："},{"k":"ctx","t":""},{"k":"del","t":"- 引入来源：REQ-… / BUG-…（编号需经 \u0060atb list\u0060 核验真实存在）"},{"k":"del","t":"- 引入来源：未定位（排查过程：…）"},{"k":"del","t":"- （登记时暂空：尚未排查）"},{"k":"add","t":"- 引入来源：REQ-20261126-001（统一 npm 包交付时新增 \u0060.claude-plugin/plugin.json\u0060 与 \u0060hooks/claude.json\u0060，并在清单里接线；已用 \u0060git log -- hooks/claude.json\u0060 核验该文件的引入提交属于此单）"},{"k":"ctx","t":""},{"k":"ctx","t":"## 根因分析"},{"k":"ctx","t":""},{"k":"add","t":"不是代码缺陷。REQ-20261126-001 按「三宿主都提供守卫」的目标加了 Claude 专用配置，人工随后确认 Claude 不需要这份守卫，于是整体撤除。处理方式只有两步：删除 \u0060hooks/claude.json\u0060，删除 \u0060.claude-plugin/plugin.json\u0060 的 \u0060hooks\u0060 字段；同时淘汰只为这份配置服务的守护用例（见 test-cases.md「用例影响」）。不涉及开源选型。"},{"k":"add","t":""},{"k":"ctx","t":"## 方案"},{"k":"ctx","t":""},{"k":"ctx","t":"**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入"}]}]}}],"entryFields":[]},{"short":"7d06b87","subject":"test: 删除 hooks 目录下的 claud.josn BUG-20261201-001","config":[],"tests":[{"path":"scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs","status":"M","added":["SC-CLAUDE-01 发行包移除 Claude 专用写入守卫"],"removed":[],"modified":[],"unchanged":["SC-NPM-01 单包收录用户文件并排除开发文件","SC-NPM-02 包入口存在且各清单版本一致","SC-NPM-03 发行包依赖不引用本机路径","SC-NPM-04 旧目录导出从 CLI 删除","SC-NPM-05 旧安装器三个入口从 CLI 删除","S1 强信号完整保留","S2 泛化触发词已移除","S3 仍说明用途（一句话定位 + 长度合理）","S4 正文与命令入口未受影响","SC-SKILL-04-01 分析技能的边界表不再指导用异步命令执行 ESLint","SC-SKILL-04-02 开发技能的 Node 节不再要求 ESLint 使用异步命令"],"harness":true,"unknown":false,"lines":{"added":["","/**"," * 场景：发布包撤除 Claude 专用写入守卫。"," * 输入：【文件】项目清单与钩子配置；【命令】模拟 npm pack。"," * 预期：保留插件和其他宿主的守卫，移除 Claude 专用配置及其清单接线。"," * 单号：BUG-20261201-001"," */","test('SC-CLAUDE-01 发行包移除 Claude 专用写入守卫', function testClaudePackageOmitsWriteGuard(t) {","  // 输入：打包当前项目。","  f_setup(t);","  const { result, report, read } = i_packAtbSnapshot();","","  // 预期 1：保留其他宿主的接线与共用脚本。","  assert.equal(result.status, 0, '模拟 npm 应成功生成发行包');","  const files = new Set(report.files.map(file => file.path));","  for (const name of ['hooks/hooks.json', 'hooks/codex.json', 'scripts/state-guard.mjs']) {","    assert.ok(files.has(name), \u0060发行包应保留 ${name}\u0060);","  }","  const manifest = JSON.parse(read('.claude-plugin/plugin.json'));","","  // 预期 2：撤除 Claude 专用配置和显式接线。","  assert.equal(files.has('hooks/claude.json'), false, '发行包应移除 hooks/claude.json');","  assert.equal(Object.hasOwn(manifest, 'hooks'), false, 'Claude 清单应撤除显式钩子接线');","});"],"removed":[],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":251,"rows":[{"k":"ctx","t":"  assert.match(text, /配置工厂|createConfig/, '开发技能应说明检查使用项目配置工厂产出的配置');"},{"k":"ctx","t":"  assert.match(text, /不能伪造结果或退出码/, '开发技能应保留不能伪造结果或退出码的约束');"},{"k":"ctx","t":"});"},{"k":"add","t":""},{"k":"add","t":"/**"},{"k":"add","t":" * 场景：发布包撤除 Claude 专用写入守卫。"},{"k":"add","t":" * 输入：【文件】项目清单与钩子配置；【命令】模拟 npm pack。"},{"k":"add","t":" * 预期：保留插件和其他宿主的守卫，移除 Claude 专用配置及其清单接线。"},{"k":"add","t":" * 单号：BUG-20261201-001"},{"k":"add","t":" */"},{"k":"add","t":"test('SC-CLAUDE-01 发行包移除 Claude 专用写入守卫', function testClaudePackageOmitsWriteGuard(t) {"},{"k":"add","t":"  // 输入：打包当前项目。"},{"k":"add","t":"  f_setup(t);"},{"k":"add","t":"  const { result, report, read } = i_packAtbSnapshot();"},{"k":"add","t":""},{"k":"add","t":"  // 预期 1：保留其他宿主的接线与共用脚本。"},{"k":"add","t":"  assert.equal(result.status, 0, '模拟 npm 应成功生成发行包');"},{"k":"add","t":"  const files = new Set(report.files.map(file => file.path));"},{"k":"add","t":"  for (const name of ['hooks/hooks.json', 'hooks/codex.json', 'scripts/state-guard.mjs']) {"},{"k":"add","t":"    assert.ok(files.has(name), \u0060发行包应保留 ${name}\u0060);"},{"k":"add","t":"  }"},{"k":"add","t":"  const manifest = JSON.parse(read('.claude-plugin/plugin.json'));"},{"k":"add","t":""},{"k":"add","t":"  // 预期 2：撤除 Claude 专用配置和显式接线。"},{"k":"add","t":"  assert.equal(files.has('hooks/claude.json'), false, '发行包应移除 hooks/claude.json');"},{"k":"add","t":"  assert.equal(Object.hasOwn(manifest, 'hooks'), false, 'Claude 清单应撤除显式钩子接线');"},{"k":"add","t":"});"}]}]}},{"path":"scripts/tests/config/claude.test.mjs","status":"D","added":[],"removed":["Claude hook 配置声明 command 型守卫并覆盖文件写入与 Bash"],"modified":[],"unchanged":[],"harness":false,"unknown":false,"lines":{"added":[],"removed":["// ATB 的 Claude Code 钩子配置守护（hooks/claude.json）。","// 配置读取经 lite-fs 门面并完成 mock 装配（排除仓库根透传真实配置，内存卷不遮蔽）；","// new URL(import.meta.url) 是配置守护的真实读取证据形态（lite-fs mock 分派对 file: URL","// 归一为真实路径后按排除目录透传）。","import assert from 'node:assert/strict';","import { test } from 'node:test';","import { fileURLToPath } from 'node:url';","import liteFs from 'litenvi-node/lite-fs.mjs';","","const REAL_ROOT = fileURLToPath(new URL('../../../', import.meta.url));","","/** 场景：读取 Claude 发布配置，核对钩子覆盖的工具名与守卫命令声明。"," * 输入：【文件】真实 hooks/claude.json。"," * 预期：配置含 command 型 Node 守卫并覆盖 Edit|Write 与 Bash。"," * 单号：REQ-20261126-001 */","test('Claude hook 配置声明 command 型守卫并覆盖文件写入与 Bash', function test_Claude_hook配置声明command型守卫并覆盖文件写入与Bash() {","  liteFs.t_mock({ exclude: [REAL_ROOT] });","  try {","    const config = JSON.parse(liteFs.readFileSync(new URL('../../../hooks/claude.json', import.meta.url), 'utf8'));","    assert.ok(Array.isArray(config.hooks.PreToolUse), 'hooks.PreToolUse 应声明 Claude 工具调用前的钩子列表');","    assert.deepEqual(config.hooks.PreToolUse.map(entry => entry.matcher), ['Edit|Write', 'Bash'], '应按宿主内置工具名覆盖文件写入与 Bash');","    const handler = config.hooks.PreToolUse[0].hooks[0];","    assert.equal(handler.type, 'command', 'Claude 应使用 command 型 hook');","    assert.match(handler.command, /^node \"\\$\\{CLAUDE_PLUGIN_ROOT\\}\\/scripts\\/state-guard\\.mjs\" file$/, 'command 应声明插件根变量下的 Node 守卫与 file 模式');","  } finally { liteFs.t_unmock(); }","});"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"del","t":"// ATB 的 Claude Code 钩子配置守护（hooks/claude.json）。"},{"k":"del","t":"// 配置读取经 lite-fs 门面并完成 mock 装配（排除仓库根透传真实配置，内存卷不遮蔽）；"},{"k":"del","t":"// new URL(import.meta.url) 是配置守护的真实读取证据形态（lite-fs mock 分派对 file: URL"},{"k":"del","t":"// 归一为真实路径后按排除目录透传）。"},{"k":"del","t":"import assert from 'node:assert/strict';"},{"k":"del","t":"import { test } from 'node:test';"},{"k":"del","t":"import { fileURLToPath } from 'node:url';"},{"k":"del","t":"import liteFs from 'litenvi-node/lite-fs.mjs';"},{"k":"del","t":""},{"k":"del","t":"const REAL_ROOT = fileURLToPath(new URL('../../../', import.meta.url));"},{"k":"del","t":""},{"k":"del","t":"/** 场景：读取 Claude 发布配置，核对钩子覆盖的工具名与守卫命令声明。"},{"k":"del","t":" * 输入：【文件】真实 hooks/claude.json。"},{"k":"del","t":" * 预期：配置含 command 型 Node 守卫并覆盖 Edit|Write 与 Bash。"},{"k":"del","t":" * 单号：REQ-20261126-001 */"},{"k":"del","t":"test('Claude hook 配置声明 command 型守卫并覆盖文件写入与 Bash', function test_Claude_hook配置声明command型守卫并覆盖文件写入与Bash() {"},{"k":"del","t":"  liteFs.t_mock({ exclude: [REAL_ROOT] });"},{"k":"del","t":"  try {"},{"k":"del","t":"    const config = JSON.parse(liteFs.readFileSync(new URL('../../../hooks/claude.json', import.meta.url), 'utf8'));"},{"k":"del","t":"    assert.ok(Array.isArray(config.hooks.PreToolUse), 'hooks.PreToolUse 应声明 Claude 工具调用前的钩子列表');"},{"k":"del","t":"    assert.deepEqual(config.hooks.PreToolUse.map(entry => entry.matcher), ['Edit|Write', 'Bash'], '应按宿主内置工具名覆盖文件写入与 Bash');"},{"k":"del","t":"    const handler = config.hooks.PreToolUse[0].hooks[0];"},{"k":"del","t":"    assert.equal(handler.type, 'command', 'Claude 应使用 command 型 hook');"},{"k":"del","t":"    assert.match(handler.command, /^node \"\\$\\{CLAUDE_PLUGIN_ROOT\\}\\/scripts\\/state-guard\\.mjs\" file$/, 'command 应声明插件根变量下的 Node 守卫与 file 模式');"},{"k":"del","t":"  } finally { liteFs.t_unmock(); }"},{"k":"del","t":"});"}]}]}}],"api":[],"docs":[],"entryFields":[]},{"short":"8beac9a","subject":"fix: 删除 hooks 目录下的 claud.josn BUG-20261201-001","config":[{"path":"hooks/claude.json","status":"D","lines":{"added":[],"removed":["{","  \"hooks\": {","    \"PreToolUse\": [","      {","        \"matcher\": \"Edit|Write\",","        \"hooks\": [","          {","            \"type\": \"command\",","            \"command\": \"node \\\"${CLAUDE_PLUGIN_ROOT}/scripts/state-guard.mjs\\\" file\",","            \"timeout\": 10,","            \"statusMessage\": \"看板状态守卫：检查 status.json 直写\"","          }","        ]","      },","      {","        \"matcher\": \"Bash\",","        \"hooks\": [","          {","            \"type\": \"command\",","            \"command\": \"node \\\"${CLAUDE_PLUGIN_ROOT}/scripts/state-guard.mjs\\\" bash\",","            \"timeout\": 10,","            \"statusMessage\": \"看板状态守卫：人工专属状态命令与流程外提交\"","          }","        ]","      }","    ]","  }","}"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"del","t":"{"},{"k":"del","t":"  \"hooks\": {"},{"k":"del","t":"    \"PreToolUse\": ["},{"k":"del","t":"      {"},{"k":"del","t":"        \"matcher\": \"Edit|Write\","},{"k":"del","t":"        \"hooks\": ["},{"k":"del","t":"          {"},{"k":"del","t":"            \"type\": \"command\","},{"k":"del","t":"            \"command\": \"node \\\"${CLAUDE_PLUGIN_ROOT}/scripts/state-guard.mjs\\\" file\","},{"k":"del","t":"            \"timeout\": 10,"},{"k":"del","t":"            \"statusMessage\": \"看板状态守卫：检查 status.json 直写\""},{"k":"del","t":"          }"},{"k":"del","t":"        ]"},{"k":"del","t":"      },"},{"k":"del","t":"      {"},{"k":"del","t":"        \"matcher\": \"Bash\","},{"k":"del","t":"        \"hooks\": ["},{"k":"del","t":"          {"},{"k":"del","t":"            \"type\": \"command\","},{"k":"del","t":"            \"command\": \"node \\\"${CLAUDE_PLUGIN_ROOT}/scripts/state-guard.mjs\\\" bash\","},{"k":"del","t":"            \"timeout\": 10,"},{"k":"del","t":"            \"statusMessage\": \"看板状态守卫：人工专属状态命令与流程外提交\""},{"k":"del","t":"          }"},{"k":"del","t":"        ]"},{"k":"del","t":"      }"},{"k":"del","t":"    ]"},{"k":"del","t":"  }"},{"k":"del","t":"}"}]}]}}],"tests":[],"api":[],"docs":[],"entryFields":[]}],"config":[{"path":"hooks/claude.json","status":"D","added":[],"removed":["{","  \"hooks\": {","    \"PreToolUse\": [","      {","        \"matcher\": \"Edit|Write\",","        \"hooks\": [","          {","            \"type\": \"command\",","            \"command\": \"node \\\"${CLAUDE_PLUGIN_ROOT}/scripts/state-guard.mjs\\\" file\",","            \"timeout\": 10,","            \"statusMessage\": \"看板状态守卫：检查 status.json 直写\"","          }","        ]","      },","      {","        \"matcher\": \"Bash\",","        \"hooks\": [","          {","            \"type\": \"command\",","            \"command\": \"node \\\"${CLAUDE_PLUGIN_ROOT}/scripts/state-guard.mjs\\\" bash\",","            \"timeout\": 10,","            \"statusMessage\": \"看板状态守卫：人工专属状态命令与流程外提交\"","          }","        ]","      }","    ]","  }","}"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"del","t":"{"},{"k":"del","t":"  \"hooks\": {"},{"k":"del","t":"    \"PreToolUse\": ["},{"k":"del","t":"      {"},{"k":"del","t":"        \"matcher\": \"Edit|Write\","},{"k":"del","t":"        \"hooks\": ["},{"k":"del","t":"          {"},{"k":"del","t":"            \"type\": \"command\","},{"k":"del","t":"            \"command\": \"node \\\"${CLAUDE_PLUGIN_ROOT}/scripts/state-guard.mjs\\\" file\","},{"k":"del","t":"            \"timeout\": 10,"},{"k":"del","t":"            \"statusMessage\": \"看板状态守卫：检查 status.json 直写\""},{"k":"del","t":"          }"},{"k":"del","t":"        ]"},{"k":"del","t":"      },"},{"k":"del","t":"      {"},{"k":"del","t":"        \"matcher\": \"Bash\","},{"k":"del","t":"        \"hooks\": ["},{"k":"del","t":"          {"},{"k":"del","t":"            \"type\": \"command\","},{"k":"del","t":"            \"command\": \"node \\\"${CLAUDE_PLUGIN_ROOT}/scripts/state-guard.mjs\\\" bash\","},{"k":"del","t":"            \"timeout\": 10,"},{"k":"del","t":"            \"statusMessage\": \"看板状态守卫：人工专属状态命令与流程外提交\""},{"k":"del","t":"          }"},{"k":"del","t":"        ]"},{"k":"del","t":"      }"},{"k":"del","t":"    ]"},{"k":"del","t":"  }"},{"k":"del","t":"}"}]}]}],"deps":{"files":[],"added":[],"changed":[],"removed":[]},"tests":[{"path":"scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs","status":"M","added":["SC-CLAUDE-01 发行包移除 Claude 专用写入守卫"],"removed":[],"lines":{"added":["","/**"," * 场景：发布包撤除 Claude 专用写入守卫。"," * 输入：【文件】项目清单与钩子配置；【命令】模拟 npm pack。"," * 预期：保留插件和其他宿主的守卫，移除 Claude 专用配置及其清单接线。"," * 单号：BUG-20261201-001"," */","test('SC-CLAUDE-01 发行包移除 Claude 专用写入守卫', function testClaudePackageOmitsWriteGuard(t) {","  // 输入：打包当前项目。","  f_setup(t);","  const { result, report, read } = i_packAtbSnapshot();","","  // 预期 1：保留其他宿主的接线与共用脚本。","  assert.equal(result.status, 0, '模拟 npm 应成功生成发行包');","  const files = new Set(report.files.map(file => file.path));","  for (const name of ['hooks/hooks.json', 'hooks/codex.json', 'scripts/state-guard.mjs']) {","    assert.ok(files.has(name), \u0060发行包应保留 ${name}\u0060);","  }","  const manifest = JSON.parse(read('.claude-plugin/plugin.json'));","","  // 预期 2：撤除 Claude 专用配置和显式接线。","  assert.equal(files.has('hooks/claude.json'), false, '发行包应移除 hooks/claude.json');","  assert.equal(Object.hasOwn(manifest, 'hooks'), false, 'Claude 清单应撤除显式钩子接线');","});"],"removed":[],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":251,"rows":[{"k":"ctx","t":"  assert.match(text, /配置工厂|createConfig/, '开发技能应说明检查使用项目配置工厂产出的配置');"},{"k":"ctx","t":"  assert.match(text, /不能伪造结果或退出码/, '开发技能应保留不能伪造结果或退出码的约束');"},{"k":"ctx","t":"});"},{"k":"add","t":""},{"k":"add","t":"/**"},{"k":"add","t":" * 场景：发布包撤除 Claude 专用写入守卫。"},{"k":"add","t":" * 输入：【文件】项目清单与钩子配置；【命令】模拟 npm pack。"},{"k":"add","t":" * 预期：保留插件和其他宿主的守卫，移除 Claude 专用配置及其清单接线。"},{"k":"add","t":" * 单号：BUG-20261201-001"},{"k":"add","t":" */"},{"k":"add","t":"test('SC-CLAUDE-01 发行包移除 Claude 专用写入守卫', function testClaudePackageOmitsWriteGuard(t) {"},{"k":"add","t":"  // 输入：打包当前项目。"},{"k":"add","t":"  f_setup(t);"},{"k":"add","t":"  const { result, report, read } = i_packAtbSnapshot();"},{"k":"add","t":""},{"k":"add","t":"  // 预期 1：保留其他宿主的接线与共用脚本。"},{"k":"add","t":"  assert.equal(result.status, 0, '模拟 npm 应成功生成发行包');"},{"k":"add","t":"  const files = new Set(report.files.map(file => file.path));"},{"k":"add","t":"  for (const name of ['hooks/hooks.json', 'hooks/codex.json', 'scripts/state-guard.mjs']) {"},{"k":"add","t":"    assert.ok(files.has(name), \u0060发行包应保留 ${name}\u0060);"},{"k":"add","t":"  }"},{"k":"add","t":"  const manifest = JSON.parse(read('.claude-plugin/plugin.json'));"},{"k":"add","t":""},{"k":"add","t":"  // 预期 2：撤除 Claude 专用配置和显式接线。"},{"k":"add","t":"  assert.equal(files.has('hooks/claude.json'), false, '发行包应移除 hooks/claude.json');"},{"k":"add","t":"  assert.equal(Object.hasOwn(manifest, 'hooks'), false, 'Claude 清单应撤除显式钩子接线');"},{"k":"add","t":"});"}]}]}},{"path":"scripts/tests/config/claude.test.mjs","status":"D","added":[],"removed":["Claude hook 配置声明 command 型守卫并覆盖文件写入与 Bash"],"lines":{"added":[],"removed":["// ATB 的 Claude Code 钩子配置守护（hooks/claude.json）。","// 配置读取经 lite-fs 门面并完成 mock 装配（排除仓库根透传真实配置，内存卷不遮蔽）；","// new URL(import.meta.url) 是配置守护的真实读取证据形态（lite-fs mock 分派对 file: URL","// 归一为真实路径后按排除目录透传）。","import assert from 'node:assert/strict';","import { test } from 'node:test';","import { fileURLToPath } from 'node:url';","import liteFs from 'litenvi-node/lite-fs.mjs';","","const REAL_ROOT = fileURLToPath(new URL('../../../', import.meta.url));","","/** 场景：读取 Claude 发布配置，核对钩子覆盖的工具名与守卫命令声明。"," * 输入：【文件】真实 hooks/claude.json。"," * 预期：配置含 command 型 Node 守卫并覆盖 Edit|Write 与 Bash。"," * 单号：REQ-20261126-001 */","test('Claude hook 配置声明 command 型守卫并覆盖文件写入与 Bash', function test_Claude_hook配置声明command型守卫并覆盖文件写入与Bash() {","  liteFs.t_mock({ exclude: [REAL_ROOT] });","  try {","    const config = JSON.parse(liteFs.readFileSync(new URL('../../../hooks/claude.json', import.meta.url), 'utf8'));","    assert.ok(Array.isArray(config.hooks.PreToolUse), 'hooks.PreToolUse 应声明 Claude 工具调用前的钩子列表');","    assert.deepEqual(config.hooks.PreToolUse.map(entry => entry.matcher), ['Edit|Write', 'Bash'], '应按宿主内置工具名覆盖文件写入与 Bash');","    const handler = config.hooks.PreToolUse[0].hooks[0];","    assert.equal(handler.type, 'command', 'Claude 应使用 command 型 hook');","    assert.match(handler.command, /^node \"\\$\\{CLAUDE_PLUGIN_ROOT\\}\\/scripts\\/state-guard\\.mjs\" file$/, 'command 应声明插件根变量下的 Node 守卫与 file 模式');","  } finally { liteFs.t_unmock(); }","});"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"del","t":"// ATB 的 Claude Code 钩子配置守护（hooks/claude.json）。"},{"k":"del","t":"// 配置读取经 lite-fs 门面并完成 mock 装配（排除仓库根透传真实配置，内存卷不遮蔽）；"},{"k":"del","t":"// new URL(import.meta.url) 是配置守护的真实读取证据形态（lite-fs mock 分派对 file: URL"},{"k":"del","t":"// 归一为真实路径后按排除目录透传）。"},{"k":"del","t":"import assert from 'node:assert/strict';"},{"k":"del","t":"import { test } from 'node:test';"},{"k":"del","t":"import { fileURLToPath } from 'node:url';"},{"k":"del","t":"import liteFs from 'litenvi-node/lite-fs.mjs';"},{"k":"del","t":""},{"k":"del","t":"const REAL_ROOT = fileURLToPath(new URL('../../../', import.meta.url));"},{"k":"del","t":""},{"k":"del","t":"/** 场景：读取 Claude 发布配置，核对钩子覆盖的工具名与守卫命令声明。"},{"k":"del","t":" * 输入：【文件】真实 hooks/claude.json。"},{"k":"del","t":" * 预期：配置含 command 型 Node 守卫并覆盖 Edit|Write 与 Bash。"},{"k":"del","t":" * 单号：REQ-20261126-001 */"},{"k":"del","t":"test('Claude hook 配置声明 command 型守卫并覆盖文件写入与 Bash', function test_Claude_hook配置声明command型守卫并覆盖文件写入与Bash() {"},{"k":"del","t":"  liteFs.t_mock({ exclude: [REAL_ROOT] });"},{"k":"del","t":"  try {"},{"k":"del","t":"    const config = JSON.parse(liteFs.readFileSync(new URL('../../../hooks/claude.json', import.meta.url), 'utf8'));"},{"k":"del","t":"    assert.ok(Array.isArray(config.hooks.PreToolUse), 'hooks.PreToolUse 应声明 Claude 工具调用前的钩子列表');"},{"k":"del","t":"    assert.deepEqual(config.hooks.PreToolUse.map(entry => entry.matcher), ['Edit|Write', 'Bash'], '应按宿主内置工具名覆盖文件写入与 Bash');"},{"k":"del","t":"    const handler = config.hooks.PreToolUse[0].hooks[0];"},{"k":"del","t":"    assert.equal(handler.type, 'command', 'Claude 应使用 command 型 hook');"},{"k":"del","t":"    assert.match(handler.command, /^node \"\\$\\{CLAUDE_PLUGIN_ROOT\\}\\/scripts\\/state-guard\\.mjs\" file$/, 'command 应声明插件根变量下的 Node 守卫与 file 模式');"},{"k":"del","t":"  } finally { liteFs.t_unmock(); }"},{"k":"del","t":"});"}]}]}}],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261201-001/README.md","status":"M"},{"path":"agent-team-board/data/bugs/BUG-20261201-001/design.md","status":"M"}],"entryFields":[],"testBaseline":{"state":"missing","reason":"开发中途退回已计划后重新认领","detail":"撤单重排或待人工决策复工后，被退回轮次的改动已混入工作区，无法再区分它们与开发前已有内容。"},"testCases":{"total":1,"invalidRefs":[],"added":null,"modified":null,"removed":null,"unknownFiles":0}}
```
