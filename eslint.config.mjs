// agent-team-board 的 ESLint 入口：接入 atb-eslint-plugin 公共工厂（仓库布局契约 v2）——
// 布局事实全部走默认（项目内全域受管，测试 scripts/tests、共享代码 scripts/lib、依赖
// node_modules、八层内置忽略），规则按模板逐条启用（当前已启用：通配符导入禁令）。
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
  });
}

export default createConfig();
