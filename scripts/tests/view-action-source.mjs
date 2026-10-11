import fs from 'node:fs';

// 旧静态契约检查迁移后的真实实现；VM 加载仍只使用 View 源码与生产 action 桥。
export function viewAndActions(view, domains) {
  const sources = (Array.isArray(domains) ? domains : [domains]).map((domain) =>
    fs.readFileSync(new URL(`../web/actions/${domain}.mjs`, import.meta.url), 'utf8'));
  // 兼容旧函数提取器的两种缩进形式，不复制或替换业务实现。
  return [...sources.map((source) => source.replace(/^  /gm, '')), ...sources, view].join('\n');
}

// 按声明缩进确定函数结束，避免迁移后把整个工厂误当作单个函数体。
export function functionSource(view, domains, name) {
  const source = viewAndActions(view, domains);
  const match = source.match(new RegExp(`(?:^|\\n)([ \\t]*)(?:export )?(?:async )?function ${name}\\([^\\n]*\\{[\\s\\S]*?\\n\\1}`, 'm'));
  if (!match) throw new Error(`未找到生产函数 ${name}`);
  return match[0].trimStart().replace(/^export /, '');
}
