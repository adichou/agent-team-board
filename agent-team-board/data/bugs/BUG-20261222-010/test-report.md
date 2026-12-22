# 测试报告 — BUG-20261222-010 Xcode 工程仅在 project.pbxproj 声明 litenvi-swift 时可能被判为 v1

- 时间：2026-12-22T14:07:05.910Z
- 执行者：dev-atb-3
- 测试框架：Node.js（litenvi-node v2）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-010
- 上报时工作区 HEAD：02bea834b38c56b699b6ee039a495f355b43a817

修复 litenvi v1/v2 判定不读 project.pbxproj 的问题：litenvi-policy.mjs 新增私有函数 f_xcodeprojDeclaresLitenvi，剥注释后扫 XCLocal/XCRemoteSwiftPackageReference 块的 relativePath/repositoryURL（末段名精确等于 litenvi-swift），与 package.json/Package.swift 三路并列互不屏蔽；原清单判定体原样搬为 f_declaredInPackageManifests，损坏 package.json 短路口径（REQ-20261218-002 SC-02-04）不变。验证：本单 4 例红灯复核后转绿（单跑 3 遍全 4/4、与护栏并行 14/14），护栏 stack-aware-prompts 与 lang-router 10/10 全绿，改动文件 eslint --max-warnings 0 退出码 0。未引入开源库；引入来源 REQ-20261031-001（清单推导口径自引入起只读 package.json 与 Package.swift，见 design.md）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-22T22:55:06.503Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-010 · 6a1bb4dd82d51de850df623281c03fff4aa6f549 · `npm run lint` · 通过（退出码 0）
- 2026-12-22T22:57:08.639Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-010 · 6a1bb4dd82d51de850df623281c03fff4aa6f549 · `node --test --test-name-pattern ^(?:SC-01 仅Xcode工程声明本地litenvi-swift包引用进入v2且提示一致|SC-02 仅Xcode工程声明远程litenvi-swift包引用进入v2|SC-03 工具Package\.swift与Xcode工程并存时pbxproj声明不屏蔽判v2|SC-04 注释无关名称或未声明依赖沿用原判定且真实声明才翻转)$ scripts/tests/bin/loop/xcodeproj-litenvi-bug-20261222-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 仅Xcode工程声明本地litenvi-swift包引用进入v2且提示一致
ok 2 - SC-02 仅Xcode工程声明远程litenvi-swift包引用进入v2
ok 3 - SC-03 工具Package.swift与Xcode工程并存时pbxproj声明不屏蔽判v2
ok 4 - SC-04 注释无关名称或未声明依赖沿用原判定且真实声明才翻转
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-22T22:57:09.878Z · /Users/adichou/Documents/src/agent-team-board · 9a06f2690ffa0e1d20a4fb1d17257881ac0a7743 · `node --test --test-name-pattern ^(?:SC-01 仅Xcode工程声明本地litenvi-swift包引用进入v2且提示一致|SC-02 仅Xcode工程声明远程litenvi-swift包引用进入v2|SC-03 工具Package\.swift与Xcode工程并存时pbxproj声明不屏蔽判v2|SC-04 注释无关名称或未声明依赖沿用原判定且真实声明才翻转)$ scripts/tests/bin/loop/xcodeproj-litenvi-bug-20261222-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 仅Xcode工程声明本地litenvi-swift包引用进入v2且提示一致
ok 2 - SC-02 仅Xcode工程声明远程litenvi-swift包引用进入v2
ok 3 - SC-03 工具Package.swift与Xcode工程并存时pbxproj声明不屏蔽判v2
ok 4 - SC-04 注释无关名称或未声明依赖沿用原判定且真实声明才翻转
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261222-010/1797980106295-5f06e228`。
