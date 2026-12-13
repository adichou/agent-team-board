// REQ-20261213-004 发布自动检查「依赖版本是否存在」——判定核心（纯函数）：对比合并前 main
// 基线与 main 现清单的依赖差集、声明形态分类与共用明细文案。不读文件系统、不访问 Git、不发起
// npm 查询：读清单（git show main 引用 / 基线提交）与查询（npm view）由调用方负责；分组遍历
// 不递归嵌套对象，嵌套子包清单不在范围（与 build-local-deps 同口径）。

// 受控依赖分组（README SPEC-01：dependencies / devDependencies / optionalDependencies /
// peerDependencies 四个分组同等受控）
const DEP_GROUPS = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'];
// 精确版本号：SemVer 2.0.0「主.次.修订」形式（允许预发布号与构建号，形态与 build-publish 的
// 发行号校验 f_SEMVER_RE 同源）
const EXACT_SPEC_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;
// ^ / ~ 开头的版本范围（如 ^1.2.0、~2.3.4；后随同一个 SemVer 2.0.0 形态）
const RANGE_SPEC_RE = /^[~^](0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;
// 本地协议前缀（file: / link:，字面小写——与 build-local-deps 的检出口径一致）：交给既有
// 「main 本地依赖」检查项，本项不查询、不重复报告。
const LOCAL_SPEC_RE = /^(file:|link:)/;

const f_depsOf = (manifest, group) => {
  const deps = manifest && typeof manifest === 'object' ? manifest[group] : null;
  return deps && typeof deps === 'object' && !Array.isArray(deps) ? deps : {};
};

// 内部：包内协作（build-publish 发布预检）——依赖差集：main 现清单相对基线「新增」与「版本
// 声明发生变化」的依赖（[{ group, name, spec }]，spec 取 main 现值）；没有变化的依赖与只被
// 移除（基线有、main 已没有）的依赖不返回。无基线时调用方传空对象作基线——差集即 main 现有
// 全部依赖（README SPEC-01 的无基线回退口径，检查范围只多不少）。
export function i_changedDeps(mainManifest, baselineManifest) {
  const changed = [];
  for (const group of DEP_GROUPS) {
    const main = f_depsOf(mainManifest, group);
    const base = f_depsOf(baselineManifest, group);
    for (const [name, spec] of Object.entries(main)) {
      if (base[name] === spec) continue;
      changed.push({ group, name, spec });
    }
  }
  return changed;
}

// 内部：包内协作——声明形态分类：'queryable'（可查询：精确版本号与 ^、~ 开头的范围）/
// 'local'（file:/link: 本地声明，交给既有检查项）/ 'unchecked'（其余形态：git 地址、
// workspace:、npm: 别名、latest 等 dist-tag——不查询，如实列入「未校验」）。
export function i_specKind(spec) {
  if (typeof spec !== 'string') return 'unchecked';
  if (LOCAL_SPEC_RE.test(spec)) return 'local';
  return EXACT_SPEC_RE.test(spec) || RANGE_SPEC_RE.test(spec) ? 'queryable' : 'unchecked';
}

// 私有：依赖行清单文案「分组/包名（版本声明）」顿号并列（多项全列；与 build-local-deps 的
// 检出项格式一致，分组 / 包名 / 版本声明三要素齐全）。
function f_depList(rows) {
  return (Array.isArray(rows) ? rows : []).map((d) => `${d.group}/${d.name}（${d.spec}）`).join('、');
}

// 私有：未校验段文案（声明形态不支持查询的依赖，如实列出、不影响检查通过）。
const f_uncheckedPart = (unchecked) => `${unchecked.length} 个依赖未校验（仅支持精确版本号与 ^、~ 范围）：${f_depList(unchecked)}`;

// 内部：包内协作——明细段拼接（中文分号连接；只保留非空段）。
const f_joinParts = (parts) => parts.filter(Boolean).join('；');

// 内部：包内协作——检查通过明细。组合顺序：无基线说明在前，其后依次为「已确认计数」（固定
// 句式「N 个变更依赖均已在 npm 仓库确认」，N 为本次确认的依赖个数）与「未校验列出」；没有
// 需要确认的依赖时写明「依赖声明无变化，未查询仓库」（无基线时仅剩说明本身——main 清单四
// 分组无依赖，全部依赖即零个）。
export function i_depPassMessage({ hasBaseline, confirmedCount, unchecked }) {
  const prefix = hasBaseline ? '' : '未找到合并前基线，已检查全部依赖';
  const confirmed = confirmedCount > 0 ? `${confirmedCount} 个变更依赖均已在 npm 仓库确认` : '';
  const parts = hasBaseline
    ? [confirmed, Array.isArray(unchecked) && unchecked.length ? f_uncheckedPart(unchecked) : '']
    : [prefix, confirmed, Array.isArray(unchecked) && unchecked.length ? f_uncheckedPart(unchecked) : ''];
  const text = f_joinParts(parts);
  return text || (hasBaseline ? '依赖声明无变化，未查询仓库' : prefix);
}

// 内部：包内协作——版本不存在明细（SPEC-04）：逐项点名「分组 / 包名 / 版本声明」，多项全列；
// 处理指引三要点缺一不可（改版本提交带条目编号 → 版本计划重新添加相关条目 → 重新合并后重新
// 检查）；末尾提示镜像同步延迟（刚发布的版本可稍后重新检查）。
export function i_depMissingMessage(missing) {
  return `${missing.length} 个变更依赖在 npm 仓库找不到：${f_depList(missing)}。处理：① 在开发分支把版本改成 npm 上已发布的版本并提交（提交主题末尾带条目编号）；② 到版本计划「选择条目与提交」重新添加相关条目（已在版本里的先移出再加）；③ 重新合并后回到发布页重新检查。若该版本刚刚发布，可能是仓库镜像尚未同步，可稍后重新检查`;
}

// 内部：包内协作——无法确认明细（SPEC-05）：以「无法确认」开头并列出 npm 报错摘要，不把查
// 询失败说成「版本不存在」；提示稍后重新检查。多条摘要去重并列，超长按 400 字在末尾截断。
export function i_depUnverifiableMessage(unverifiable) {
  const reasons = [...new Set((Array.isArray(unverifiable) ? unverifiable : []).map((r) => String(r.reason || '').trim()).filter(Boolean))].join('；');
  const summary = reasons.length > 400 ? `${reasons.slice(0, 397)}…` : reasons;
  return `无法确认 ${unverifiable.length} 个变更依赖是否存在（${summary || '查询未得到答复'}）；请稍后重新检查`;
}
