// JS 项目规则展示、项目阶段技能与任务快照；Swift 不进入本模块的写入流程。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ruleCatalog, resolveTestRules } from 'atb-eslint-plugin/config.mjs';
import { i_loadTaskSettings } from './task-settings.mjs';
import { i_dataDirFrom } from './core-base.mjs';

const f_SKILLS = { refine: '.agents/skills/atb-js-analysis/SKILL.md', develop: '.agents/skills/atb-js-development/SKILL.md' };
const f_MARKER = /<!-- agent-team-board:js-eslint sha256=([0-9a-f]+) -->\n/;
const f_hash = text => crypto.createHash('sha256').update(text).digest('hex');

// 内部：按项目清单确认 JS 身份，默认选择由公共规则目录统一提供。
export function i_eslintSettingsView(root, settings) {
  const applicable = fs.existsSync(path.join(root, 'package.json'));
  const testRules = resolveTestRules(settings.eslint?.testRules);
  return { applicable, rules: ruleCatalog.map(rule => ({ ...rule, enabled: !rule.testRelated || testRules[rule.id] })), testRules };
}

// 私有：生成项目技能；仅列当前启用规则，避免关闭后仍残留强制 lint 条款。
function f_skillText(phase, rules) {
  const name = phase === 'refine' ? 'atb-js-analysis' : 'atb-js-development';
  const lines = [
    '---', `name: ${name}`,
    `description: 本项目 JavaScript ${phase === 'refine' ? '需求与用例分析' : '功能开发'}的 ESLint 规则指引；Swift 沿用原技能。`, '---', '',
    '# 本项目 JavaScript 规则', '',
    '来源：ATB 项目设置。任务已冻结规则快照时按该快照执行；新任务读取当前选择。Swift 保持现有流程。', '',
    phase === 'refine' ? '分析时根据下列已选规则设计测试入口、环境装配和可观察断言，先记录用例影响。' : '开发时依据已确认规格和用例实现，运行实际 lint 和项目要求的测试；原有全量要求及已开启的 litenvi 测试范围策略保持有效，不能为了通过而改变规则选择。', '',
    ...rules.map(rule => `- ${rule.id}：${rule.description}`), '',
    '关闭可选规则表示该项不再作为本项目的 ESLint 门禁；其他项目约定和真实验证责任仍有效。',
    '执行前核对 eslint.config.mjs 使用 atb-eslint-plugin/config.mjs 的 createConfig；该工厂创建配置时读取 agent-team-board/runtime/tasks/settings.json。尚未接入的项目先按现有依赖流程接入，不宣称仅保存设置就已运行 lint。', '',
  ];
  const body = lines.join('\n');
  return body.replace('---\n\n#', `---\n<!-- agent-team-board:js-eslint sha256=${f_hash(body)} -->\n\n#`);
}

// 内部：双技能先预检冲突再落盘，失败回滚已写文件；不覆盖人工文件或损坏的托管内容。
export function i_syncEslintSkills(root, settings) {
  const view = i_eslintSettingsView(root, settings);
  if (!view.applicable) return { status: 'not-applicable' };
  const selected = view.rules.filter(rule => rule.enabled);
  const plans = Object.entries(f_SKILLS).map(([phase, relative]) => {
    const file = path.join(root, relative);
    let original = null;
    try { original = fs.readFileSync(file, 'utf8'); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    return { file, relative, original, desired: f_skillText(phase, selected) };
  });
  for (const plan of plans) {
    if (plan.original === null) continue;
    const marker = f_MARKER.exec(plan.original);
    if (!marker || f_hash(plan.original.replace(f_MARKER, '')) !== marker[1]) return { status: 'conflict', path: plan.relative, reason: '同名项目技能由人工维护或托管内容已修改' };
  }
  const written = [];
  try {
    for (const plan of plans) {
      if (plan.original === plan.desired) continue;
      fs.mkdirSync(path.dirname(plan.file), { recursive: true });
      const temporary = `${plan.file}.tmp-${process.pid}`;
      fs.writeFileSync(temporary, plan.desired);
      fs.renameSync(temporary, plan.file);
      written.push(plan);
    }
    return { status: 'synced', paths: plans.map(plan => plan.relative) };
  } catch (error) {
    let rollbackError = null;
    for (const plan of written.reverse()) {
      try { if (plan.original === null) fs.rmSync(plan.file, { force: true }); else fs.writeFileSync(plan.file, plan.original); }
      catch (failure) { rollbackError = failure.message; }
    }
    return { status: 'failed', error: error.message, ...(rollbackError ? { rollbackError } : {}) };
  }
}

// 内部：单项与批量共用的 JS 规则快照，不依赖是否启用 litenvi。
export function i_jsRuleInstructions(root, phase) {
  if (!root || !fs.existsSync(path.join(root, 'package.json'))) return [];
  const dataDir = i_dataDirFrom(root);
  if (!dataDir) return [];
  const settings = i_loadTaskSettings(dataDir);
  if (!settings.eslint) return [];
  const view = i_eslintSettingsView(root, settings);
  return [
    'JS ESLint 项目规则（任务创建时快照）：',
    `执行前读取项目阶段技能：${path.join(root, f_SKILLS[phase === 'refine' ? 'refine' : 'develop'])}`,
    '以下冻结规则优先于之后修改的项目技能；只约束 JavaScript，Swift 保持既有技能与验证流程。不得为消除诊断自行修改项目规则选择。',
    ...view.rules.filter(rule => rule.enabled).map(rule => `- ${rule.id}：${rule.description}`),
  ];
}
