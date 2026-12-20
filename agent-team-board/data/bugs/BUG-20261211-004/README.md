# BUG-20261211-004 ZCode 插件详情页提示钩子文件重复登记：Duplicate plugin hooks file ignored

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-11T02:20:58.664Z

## 现象

在 ZCode 插件详情页的「高级信息 → 警告」里出现两条「Duplicate plugin hooks file ignored: ./hooks/hooks.json」。原因推断：ZCode 会按约定自动加载插件根下的 hooks/hooks.json，而 .zcode-plugin/plugin.json 又显式声明了同一个 hooks 文件，同一文件被登记两次。本机官方插件（design、ios-simulator 等）同样有 hooks/hooks.json，但清单里不声明。守卫钩子仍正常生效，目前只表现为界面警告。修复方向：去掉 .zcode-plugin/plugin.json 里的 hooks 声明（需验证去掉后钩子仍被加载）。

## 复现步骤

1.

## 期望行为
