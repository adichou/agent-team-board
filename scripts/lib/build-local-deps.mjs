// REQ-20261116-003 main 分支本地依赖守护——判定核心（纯函数）：扫描清单对象四个依赖分组中的
// file:/link: 本地依赖声明，并给出拦截（合并执行器）与报警（发布预检）共用的错误文案。
// 不读文件系统、不访问 Git：读清单（隔离工作树文件 / git show main 引用）由调用方负责；
// 分组遍历不递归嵌套对象，嵌套子包清单不在范围（与 ESLint 插件 no-loose-dependency-specs
// 「本地来源不在静态规则表态」的口径一致，main 分支守护由本模块承接）。

// 受控依赖分组（README 规格：dependencies / devDependencies / optionalDependencies /
// peerDependencies 全部分组同等受控，开发分支不受限）
const DEP_GROUPS = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'];
// 本地依赖协议前缀（file: / link:，字面小写——npm 清单协议书写规范）
const LOCAL_SPEC_RE = /^(file:|link:)/;
// 替换指引（文案契约后半段，三个要点缺一不可）：① 在开发分支替换为精确正式版本（禁止
// dist-tag 标签）；② 提交主题末尾带条目编号（版本计划据此自动关联替换提交）；③ 重试前先到
// 版本计划重新添加相关条目——重试与重检只重放版本计划当前关联的提交，不重新添加就重试会
// 再次被拒。版本记录 merge.error 是 400 字符的汇总摘要，检出很多项时会从末尾截断，所以
// 文案把指引放在检出明细之前：先让用户看到怎么恢复，再列全部检出项。
const GUIDANCE = '合入 main 前请在开发分支替换为对应依赖包的精确正式版本（如 1.2.3，禁止 latest 等 dist-tag 标签）并提交（主题末尾带条目编号），再到版本计划「选择条目与提交」中重新添加相关条目（已在版本里的先移出，重新添加会带上新提交）后重新合并或重新检查';

// 内部：包内协作（build-git 合并拦截与 build-publish 发布预检共用）——扫描清单对象中四个
// 依赖分组的本地依赖，返回检出数组 [{ group, name, spec }]；spec 为字符串且以 file:/link:
// 开头即检出；分组缺失或形态异常（非对象 / 数组）按空处理。
export function i_scanLocalDeps(manifest) {
  const found = [];
  for (const group of DEP_GROUPS) {
    const deps = manifest && typeof manifest === 'object' ? manifest[group] : null;
    if (!deps || typeof deps !== 'object' || Array.isArray(deps)) continue;
    for (const [name, spec] of Object.entries(deps)) {
      if (typeof spec === 'string' && LOCAL_SPEC_RE.test(spec)) found.push({ group, name, spec });
    }
  }
  return found;
}

// 内部：包内协作——检出数组格式化为共用错误文案：「main 分支 package.json 含本地依赖
// （file:/link:）；<指引>。检出项：<group>/<name>（<spec>）…」（多项顿号全列，分组 / 包名 /
// 原始 spec 三要素齐全；指引在前，见 GUIDANCE 处说明）。调用方传入非数组或空数组时返回
// 空串，由调用方决定不放行文案之外的处理，不在这里拼出半截文案。
export function i_localDepsMessage(found) {
  if (!Array.isArray(found) || !found.length) return '';
  const list = found
    .map((d) => `${d.group}/${d.name}（${d.spec}）`)
    .join('、');
  return `main 分支 package.json 含本地依赖（file:/link:）；${GUIDANCE}。检出项：${list}`;
}
