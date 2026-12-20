# 测试报告 — REQ-20261215-008 技能统一从 runtime/skills 读取并复制到项目，参考文档的要求进技能主干、检查文案和守护用例

- 时间：2026-12-15T23:52:17.460Z
- 执行者：dev-s1
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261215-008
- 上报时工作区 HEAD：1ccf1216e1dfbc690230d32e625d183212094830

复工复测通过：技能统一从 agent-team-board/runtime/skills 读取与复制机制落地（init/serve/refine next/loop next/loop prompt 先刷新后执行，atb 项目全量复制、非 atb 两步复制同名不覆盖列跳过清单、失败警告不阻断）；提示词/回执/AGENTS 中英/commands 模板/扩展指引统一 runtime 相对路径并修复悬空 atb-test-writing 引用；plugin/skills 三份壳与插件清单指向就位；参考文档 21 章节经「文档名 › 章节」标记进三个技能主干，closeout 新增上报前自查清单。npm run lint 0 错 0 警；本单守护用例 12 例 + 修订用例全绿（18/18）；既有影响面反查 70 例仅 SC-NPM-02 失败（dev 同样报红，与本单无关，已归因 BUG-20261216-001）。上轮 dev-25 上报后人工退回，本轮复用原工作区复测确认后重新上报。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T00:21:30.068Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261215-008 · d851d6f326e890be05140ae361a9c2172f4197ea · `npm run lint` · 通过（退出码 0）
- 2026-12-16T00:23:10.373Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261215-008 · d851d6f326e890be05140ae361a9c2172f4197ea · `node --test --test-name-pattern ^(?:SC-06 提示词与领取回执指向项目runtime技能路径|SC-08 根AGENTS技能指针指向runtime并修复悬空引用|SC-09 命令模板技能链接改指runtime路径|SC-07 宿主插件技能改壳且清单指向壳目录|SC-10 扩展指引改查runtime同名目录|SC-11 章节引用守护覆盖参考文档每个章节|SC-12 收尾规则含非lint要求的回执前自查清单)$ scripts/tests/bin/agent/skills-runtime-prompts-req-20261215-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-06 提示词与领取回执指向项目runtime技能路径
ok 2 - SC-07 宿主插件技能改壳且清单指向壳目录
ok 3 - SC-08 根AGENTS技能指针指向runtime并修复悬空引用
ok 4 - SC-09 命令模板技能链接改指runtime路径
ok 5 - SC-10 扩展指引改查runtime同名目录
ok 6 - SC-11 章节引用守护覆盖参考文档每个章节
ok 7 - SC-12 收尾规则含非lint要求的回执前自查清单
````

- 2026-12-16T00:23:10.640Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261215-008 · d851d6f326e890be05140ae361a9c2172f4197ea · `node --test --test-name-pattern ^(?:SC-01 非atb项目领取时从安装目录刷新runtime技能|SC-03 atb项目init全量复制根skills含扩展目录|SC-02 非atb项目同名文件不覆盖并列出跳过清单|SC-04 atb项目重复执行替换旧文件|SC-05 复制失败输出警告且命令继续)$ scripts/tests/bin/agent/skills-runtime-sync-req-20261215-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 非atb项目领取时从安装目录刷新runtime技能
ok 2 - SC-02 非atb项目同名文件不覆盖并列出跳过清单
ok 3 - SC-03 atb项目init全量复制根skills含扩展目录
ok 4 - SC-04 atb项目重复执行替换旧文件
ok 5 - SC-05 复制失败输出警告且命令继续
````


## 合回后复验

- 2026-12-16T00:23:11.308Z · /Users/adichou/Documents/src/agent-team-board · a75665052a16b569f1d68e8f7a6a13453d09622d · `npm install` · 通过（退出码 0）

- 2026-12-16T01:26:17.057Z · /Users/adichou/Documents/src/agent-team-board · df752ea8ee2af61710c1e63e55ce8ba1fb5e4874 · `npm run lint` · 通过（退出码 0）
- 2026-12-16T01:28:06.854Z · /Users/adichou/Documents/src/agent-team-board · df752ea8ee2af61710c1e63e55ce8ba1fb5e4874 · `node --test --test-name-pattern ^(?:SC-06 提示词与领取回执指向项目runtime技能路径|SC-08 根AGENTS技能指针指向runtime并修复悬空引用|SC-09 命令模板技能链接改指runtime路径|SC-07 宿主插件技能改壳且清单指向壳目录|SC-10 扩展指引改查runtime同名目录|SC-11 章节引用守护覆盖参考文档每个章节|SC-12 收尾规则含非lint要求的回执前自查清单)$ scripts/tests/bin/agent/skills-runtime-prompts-req-20261215-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-06 提示词与领取回执指向项目runtime技能路径
ok 2 - SC-07 宿主插件技能改壳且清单指向壳目录
ok 3 - SC-08 根AGENTS技能指针指向runtime并修复悬空引用
ok 4 - SC-09 命令模板技能链接改指runtime路径
ok 5 - SC-10 扩展指引改查runtime同名目录
ok 6 - SC-11 章节引用守护覆盖参考文档每个章节
ok 7 - SC-12 收尾规则含非lint要求的回执前自查清单
````

- 2026-12-16T01:28:07.148Z · /Users/adichou/Documents/src/agent-team-board · df752ea8ee2af61710c1e63e55ce8ba1fb5e4874 · `node --test --test-name-pattern ^(?:SC-01 非atb项目领取时从安装目录刷新runtime技能|SC-03 atb项目init全量复制根skills含扩展目录|SC-02 非atb项目同名文件不覆盖并列出跳过清单|SC-04 atb项目重复执行替换旧文件|SC-05 复制失败输出警告且命令继续)$ scripts/tests/bin/agent/skills-runtime-sync-req-20261215-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 非atb项目领取时从安装目录刷新runtime技能
ok 2 - SC-02 非atb项目同名文件不覆盖并列出跳过清单
ok 3 - SC-03 atb项目init全量复制根skills含扩展目录
ok 4 - SC-04 atb项目重复执行替换旧文件
ok 5 - SC-05 复制失败输出警告且命令继续
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261215-008/1797380489863-488fb45d`。
