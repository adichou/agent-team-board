// agent-team-board 的 ESLint 入口：接入 atb-eslint-plugin 公共工厂（仓库布局契约 v2）——
// 布局事实全部走默认（项目内全域受管，测试 scripts/tests、共享代码 scripts/lib、依赖
// node_modules、八层内置忽略），规则按模板逐条启用。
// REQ-20261208-005：未定义名字检查（no-undef）与其运行环境全局声明由插件工厂默认提供——
// scripts/web 按 browserDir 声明浏览器全局，其余受管 JS 声明 Node 全局，测试目录在 Node
// 全局外叠加浏览器全局（uiTest 启用时自动生效）。本文件不再自带任何 no-undef 分片或页面
// 内部名字声明，产出与同选项工厂调用完全一致（由 scripts/tests/config/eslint.config.test.mjs
// 的 SC-4.1 守护）。
// 导出的 createConfig() 供内存夹具装配同一套配置。
import { createConfig as createLayoutConfig } from 'atb-eslint-plugin/config.mjs';

export function createConfig() {
  return createLayoutConfig({
    // Agent hook 的 JSON 配置参与守护检查，其中声明的脚本作为 bin 测试入口。
    hooksDir: 'hooks',
    // 交付给 Agent 的开发技能文件登记为 config 分区可测配置（skills/<name>/SKILL.md → config/<name>.test.mjs 守护，不强制每个技能都有守护）。
    skillsDir: 'skills',
    // UI 分区接线：Status Board 服务经 atb serve 启动（入口文件 ∈ bin 声明）
    uiTest: { startup: 'atb serve' },
    // 测试用例紧邻注释必须带 REQ-/BUG- 条目编号（BUG-20261127-006 恢复迁移前检查）
    requireItemNumberInTest: true,
    // REQ-20261208-005：浏览器环境代码目录——scripts/web 整目录声明浏览器内置全局 + 语言内置，
    // 不混 Node 全局；no-undef 检查由工厂默认启用（error）。
    browserDir: 'scripts/web',
  });
}

export default createConfig();
