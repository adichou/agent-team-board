# BUG-20261201-001 删除 hooks 目录下的 claud.josn

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-11-30T17:52:21.700Z

## 问题现象

Claude 插件清单仍挂接专用写入守卫。用户确认目标为 `hooks/claude.json`，Claude 无需继续执行该守卫。

## 复现步骤

1. 通过项目 npm 打包入口生成发行包。
2. 核对包内 `.claude-plugin/plugin.json` 的 hooks 字段，确认它指向包内的 `hooks/claude.json`。

## 预期行为

EXPECT-01：发行包保留 Claude 插件及共用守卫，但移除 Claude 专用配置和清单接线。其他宿主的守卫配置保留。
