// BUG-20261217-024 / BUG-20261217-023 共享配置清单单点模块：守卫（state-guard / worktree）、
// 代码检视（case-dev-changes）与发布清单对比（release-inspect）三处共用同一份「文档与配置」
// 扩展名清单与排除规则，改一处即三处同步。清单内容以 BUG-20261217-023 design.md 人工确认
// 记录 1 为准：
//   扩展名：.json / .yaml / .yml / .toml / .ini / .cfg / .conf / .xml / .plist / .properties /
//   .editorconfig（按文件扩展名、任意目录、大小写不敏感）；
//   排除：文件名匹配 .env* / *.pem / *.key / *credential* 的文件一律不按配置识别（防密钥
//   误入），排除判定在扩展名匹配之前，且优先于清单对比的手动声明。

// 内部：文件名是否命中排除模式（按 basename 判定；目录名含 credential 不在排除范围——
// 只防文件级密钥误入，不做目录级排除）。大小写不敏感。`.env*` 按登记用例口径覆盖
// deploy.env 这类「文件名含 .env」的密钥承载文件（起点判定 + 含 .env 判定）。
export function i_isExcludedSecretPath(p) {
  const base = String(p || '').split('/').pop().toLowerCase();
  return base.startsWith('.env') || base.includes('.env') || base.endsWith('.pem') || base.endsWith('.key') || base.includes('credential');
}

// 内部：相对路径是否命中共享配置扩展名清单（排除模式先判，命中排除的文件不按配置识别）。
export function i_isSharedConfigPath(p) {
  if (i_isExcludedSecretPath(p)) return false;
  return /\.(json|yaml|yml|toml|ini|cfg|conf|xml|plist|properties|editorconfig)$/i.test(String(p || ''));
}
