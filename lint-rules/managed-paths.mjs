// atb/managed-paths — 受管文件角色登记检查（REQ-20261031-001 SC-LINT-ROLE-004）。
// 受管 JavaScript 必须落在已登记角色路径（生产 scripts/、工具 lint-rules/ 与根 eslint.config.mjs、
// 测试 scripts/tests/、commands/、hooks/，以及配置登记的受限包目录）；新增未登记路径的本仓
// JavaScript 文件明确报错，提示补齐角色登记，不能因路径未匹配而静默放行。全局忽略目录
// （node_modules、coverage、output、agent-team-board、dispatch、.zcode、bin 等）不进入检查。
import path from 'node:path';
import { minimatch, realpath } from './lib/attributions.mjs';

export default {
  meta: {
    type: 'problem',
    docs: { description: '受管 JavaScript 文件角色登记检查：未归类路径明确报错（REQ-20261031-001）' },
    schema: [{
      type: 'object',
      properties: {
        repoRoot: { type: 'string' },
        managedPatterns: { type: 'array', items: { type: 'string' } },
        packagePatterns: { type: 'array', items: { type: 'string' } },
      },
      additionalProperties: false,
    }],
    messages: {
      unregisteredRole: "文件 {{file}} 未登记受管角色（生产 / 工具 / 测试），检查不能静默放行：请将文件移入已登记路径（scripts/、lint-rules/、scripts/tests/、commands/、hooks/、根 eslint.config.mjs 或登记的受限包目录），或在角色登记表中补充该路径的归类",
    },
  },

  create(context) {
    const options = context.options[0] || {};
    const repoRoot = path.resolve(options.repoRoot || process.cwd());
    const managedPatterns = options.managedPatterns || [
      'scripts/**', 'lint-rules/**', 'eslint.config.mjs', 'commands/**', 'hooks/**',
    ];
    const packagePatterns = options.packagePatterns || [];
    const filename = path.resolve(context.filename || context.getFilename());
    const realFile = realpath(filename);
    const realRoot = realpath(repoRoot);
    // 受限包目录内的文件由其所属仓库的规则覆盖，不作为本仓未归类文件报错。
    const inPackage = packagePatterns.some((pattern) => minimatch(path.relative(realRoot, realFile).split(path.sep).join('/'), pattern)
      || realFile === path.resolve(realRoot, pattern) || realFile.startsWith(`${path.resolve(realRoot, pattern)}${path.sep}`));
    const relative = path.relative(repoRoot, filename).split(path.sep).join('/');
    // 仓库根之外的文件（相邻包、系统路径）不属于本仓角色登记范围，不在此判定。
    if (relative.startsWith('../')) return {};
    const registered = managedPatterns.some((pattern) => minimatch(relative, pattern));
    if (registered || inPackage) return {};
    return {
      Program(node) {
        context.report({ node, messageId: 'unregisteredRole', data: { file: relative } });
      },
    };
  },
};
