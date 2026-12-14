# BUG-20261215-002 场景登记的「对应」标记只认 SPEC 编号，Bug 条目的已覆盖场景无法登记为对应到用例

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-14T16:54:26.914Z

## 现象

问题现象：AI 分析要求在条目 test-cases.md 的「场景登记」里逐条登记推导出的场景，每条结尾必须二选一：「（对应：SPEC-xx SC-xx）」表示由某条规格的用例验收，「（处置：UC-xx）」表示转交未覆盖范围。但 Bug 条目没有 SPEC 编号，它的预期行为编号是 EXPECT-01 这种形态；核验器（scripts/lib/refine-scenario-gate.mjs 的 f_correspondingProblems）只认 SPEC-xx，写「（对应：EXPECT-01 SC-02）」会被打回「对应缺规格编号」。结果 Bug 条目里凡是已经被用例覆盖的场景都没法如实登记，只能改写成「处置」转交未覆盖范围——场景明明覆盖了，登记里却显示不覆盖。BUG-20261215-001 的分析就出现了这种情况：三项预期都由既有用例覆盖，场景却全部只能标成「处置」。atb-refine 技能文档对 Bug 条目该用哪种标记也没有说明。

复现步骤：
1. 取一个 Bug 条目，README「预期行为」节用 EXPECT-01、EXPECT-02 编号，test-cases.md 里有对应用例。
2. 在 test-cases.md「场景登记」里写一条已由用例覆盖的场景，结尾写「（对应：EXPECT-01 SC-01）」。
3. 执行 atb refine done 回执。
4. 核验被打回，报错「对应缺规格编号（须写（对应：SPEC-xx SC-xx），SPEC 编号必填）」。

预期行为：
- Bug 条目的场景登记可以用「（对应：EXPECT-xx SC-xx）」对应到预期行为与用例，核验时 EXPECT 编号须在 README 预期行为清单里，SC 编号须是该预期条目内的用例说明块编号；需求条目继续只认 SPEC。
- 报错文案按条目类型给出正确写法，Bug 条目不再提示写 SPEC。
- atb-refine 技能文档写明 Bug 条目的标记写法。
- 既有需求条目的核验结果不变。

## 复现步骤

1.

## 期望行为
