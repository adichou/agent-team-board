# BUG-20261203-007 全量测试中 ASC 内测流程未进入处理状态

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-03T07:26:56.614Z

## 现象

## 问题现象
12 月 3 日在 dev 运行 npm test，lint 通过，build-beta-boundary.test.mjs 的多条用例失败。SC-BUILD-BETA-03 重试已有上传后仍显示失败和签名能力缺口，未进入「等待 ASC 处理」。模拟 ASC 返回 VALID 的用例也停在 failed，未达 testing。BUG-20261202-031 记录这组失败早于该单引入提交，并明确排除在该单范围外。

## 复现步骤
运行 node --test scripts/tests/ui/build/build-beta-boundary.test.mjs，关注 SC-BUILD-BETA-03 与模拟 ASC 返回 VALID 的用例。核对点击重试后的任务状态和请求账本，定位从点击到 ASC 查询之间的第一处失败。全量复现日志在 /tmp/atb-full-dec03.log。

## 预期行为
测试按已有规格进入处理状态并发起模拟 ASC 查询，按返回结果推进任务。修复导致共用流程失败的问题，保留已有行为断言。复验同文件及关联内测测试，并把其他条目尚未实现的行为与这次回归分别记录。

## 复现步骤

1.

## 期望行为
