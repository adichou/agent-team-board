// JS 项目规则指引——代码规范去配置化（REQ-20261031-001）后的唯一职责：
// 为任务提示词提供指向项目自身事实源的快照说明。规则明细不再由看板设置存储或枚举，
// 唯一事实源是被管理项目的 eslint.config.mjs（atb-eslint-plugin createConfig 工厂接线），
// 是否引入 litenvi 依赖由 litenvi-policy 按项目清单推导。Swift 不进入本模块。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';

// 内部：单项与批量共用的 JS 规则快照——只指路不枚举：枚举会与项目配置漂移，
// 实际生效规则以项目 eslint.config.mjs 的接线为准，执行前必须运行真实 lint 核验。
export function i_jsRuleInstructions(root) {
  if (!root || !fs.existsSync(path.join(root, 'package.json'))) return [];
  return [
    'JS 项目规范（任务创建时快照）：',
    '检测规则以项目 eslint.config.mjs（atb-eslint-plugin createConfig 工厂接线）为准；执行前先运行实际 lint，不得修改规则、配置或忽略项来消除诊断。',
  ];
}
