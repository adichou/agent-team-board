# BUG-20261215-009 发布到 npm 时登录凭证失效只报 404：无登录态预检、文案误导、无看板内登录入口

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-15T00:06:38.360Z

## 现象

版本计划发布到 npm 时，本机 ~/.npmrc 里官方源的登录 token 已失效，npm 步骤直接报「npm error code E404 … 'agent-team-board@2.0.1' is not in this registry」，看起来像包不存在；实际是未登录（npm whoami 返回 E401）。流程没有在发布前检查 npm 登录态，前面六步全部跑完才在最后一步倒下；失败后看板也没有提供登录入口，只能去终端手动 npm login。

## 复现步骤

1.

## 期望行为
