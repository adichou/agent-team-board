# BUG-20261225-010 Swift 用例断言失败被误报为「编译失败（未进入用例执行）」

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-25T06:28:24.124Z

## 现象

## 问题现象

litenvi-swift 项目 BUG-20261224-001 合回前验证失败，看板与 loop check 显示的原因是「编译失败（索引/构建阶段失败（未进入用例执行）；命令 swift package --disable-sandbox atb-lintest --filter LiteUITests.LiteFolderPickerTests/testLaunchFolderSelectionPathsRestoresOriginalPicker 退出码 1）：Building for debug」。

实际并不是编译失败：索引（macos、ios 两项）和构建都通过（Build complete），随后用例确实执行了，失败在断言上——「筛选用例 …testLaunchFolderSelectionPathsRestoresOriginalPicker：failed（任务 ios）失败（assertion）：Caught error: .deliveryTimedOut(LiteUI.ViewEndpointID(rawValue: "liteui-tests.ios-folder-picker"))」。验证留痕 runtime/dispatch 下的 1798160356736-cc978efb/0045.json 可证。

误报把排查方向带到了编译环节：调度时先按「编译失败」去查，实际根因是停放工作区落后于 dev、缺少 REQ-20261215-002 测试提交 3387646 的夹具修复，把 dev 合进工作区即可解除。

## 复现步骤

1. 在一个用例会断言失败、且输出里同时含「error:」词形与 build 类词形（如 Building for debug、Build complete、xcodebuild）的 Swift 项目里，让合回前验证用 atb-lintest --filter 只跑该用例。
2. 看 loop check 与看板的合回失败原因。
3. 现状：显示「编译失败（索引/构建阶段失败（未进入用例执行））」。

可直接查看的既有现场（只读）：/Users/adichou/Documents/src/litenvi-swift/agent-team-board/runtime/dispatch/ 下 BUG-20261224-001（run-20261225-008）的验证留痕与 fulltest-2026-12-25T02-05-07-205Z.log。

## 预期行为

用例已经执行且失败在断言上时，失败原因应归为「断言失败」并带上用例名与断言信息（如 .deliveryTimedOut…），不能归为「编译失败（未进入用例执行）」；只有真的停在索引/构建阶段、没有用例执行记录时才报编译失败。

## 线索（未验证）

scripts/lib/stack-support/swift/lintest-info.mjs 的 i_swiftRangeVerdict：只有在请求的方法有「执行记录」(hit) 时才会走断言分支；hit 为空时只要输出里同时出现 error:/warning: 词形和 build 类词形，就归为 build。真实 iOS 输出里用例的执行记录可能没被 i_swiftRangeExecuted 识别（例如显示名带中文、以「筛选用例 …：failed」形式出现），而输出又含「Caught error:」和「Build complete / Building for debug」，于是落入 build 分支。这是读代码得出的推测，需要用真实输出复现确认。

## 复现步骤

1.

## 期望行为
