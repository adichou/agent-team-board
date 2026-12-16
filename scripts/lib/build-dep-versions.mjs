// REQ-20261213-004 发布自动检查「依赖版本是否存在」——判定核心（纯函数）：对比合并前 main
// 基线与 main 现清单的依赖差集与声明形态分类。不读文件系统、不访问 Git、不发起
// npm 查询：读清单（git show main 引用 / 基线提交）与查询（npm view）由调用方负责；分组遍历
// 不递归嵌套对象，嵌套子包清单不在范围。

// 受控依赖分组（README SPEC-01：dependencies / devDependencies / optionalDependencies /
// peerDependencies 四个分组同等受控）
const DEP_GROUPS = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'];
// 精确版本号：SemVer 2.0.0「主.次.修订」形式（允许预发布号与构建号，形态与 build-publish 的
// 发行号校验 f_SEMVER_RE 同源）
const EXACT_SPEC_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;
// ^ / ~ 开头的版本范围（如 ^1.2.0、~2.3.4；后随同一个 SemVer 2.0.0 形态）
const RANGE_SPEC_RE = /^[~^](0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;
// 本地协议前缀（file: / link:，字面小写）：本地声明不经 npm 仓库查询、也不列入未校验
// 明细（发布依赖检查只核对能经仓库确认的声明形态）。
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
