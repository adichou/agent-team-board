// BUG-20261220-006 发布核对用例共用的 npm view 应答助手：npm 上传「命令退出 0」与「版本在仓库
// 可见」是两个事实——npm 暂存发布场景下，命令退出 0 时仓库只有占位版本，真实版本约两分钟后才
// 可见。用例桩在命令边界分开应答：发布前的版本冲突检查（npm view <包名>@<版本> version，不带
// --registry，发布第③步）应答「版本不存在」（E404）；发布后的仓库核对查询（带 --registry，本单
// 修复落地后才会发出）应答「版本已可见」；校验值查询（dist-shasum / dist / integrity）应答与运行
// 目录打包产物一致的真实摘要；包元数据查询（裸包名）应答 JSON 元数据（versions 与 dist-tags，
// 可选携带占位版本）。本助手只应答 view，其余命令返回 undefined 交给调用方分支。
import crypto from 'node:crypto';
import liteFs from 'litenvi-node/lite-fs.mjs';

// 文件私有：读发布运行目录里的打包产物（<包名>-<版本>.tgz）并按 npm 仓库口径计算校验值：shasum
// 为 tarball 的 sha1 十六进制、integrity 为 sha512-base64。产物缺失返回 null，由调用方自行分派，
// 不臆造摘要。
function f_tarballDigestOf(runsRoot, name, version) {
  const filename = `${name}-${version}.tgz`;
  let bytes = null;
  try {
    for (const entry of liteFs.readdirSync(runsRoot)) {
      const dir = `${runsRoot}/${entry}`;
      if (!liteFs.statSync(dir, { throwIfNoEntry: false })?.isDirectory()) continue;
      try { bytes = liteFs.readFileSync(`${dir}/${filename}`); } catch { bytes = null; }
      if (bytes) break;
    }
  } catch { bytes = null; }
  if (!bytes) return null;
  return {
    shasum: crypto.createHash('sha1').update(bytes).digest('hex'),
    integrity: `sha512-${crypto.createHash('sha512').update(bytes).digest('base64')}`,
  };
}

// 构造 npm view 的发布核对应答函数。options：
//   name / version   包名与本次发布版本（必填）
//   runsRoot         发布运行目录（i_BOARD_ROOT/runtime/builds/publish-runs），摘要按其中产物计算
//   visibleAfterPublish  发布后核对查询（带 --registry 的 <包名>@<版本> 查询）是否应答可见；
//                        缺省 true。暂存发布延迟场景传 false 起始，用 setVisibility(true) 放行。
//   shasumOverride   非空时校验值查询应答该值（校验值不一致场景）；缺省按真实产物摘要应答
//   placeholderVersion   非空时包元数据 versions 里含该占位版本（npm 暂存发布形态，如 0.0.0-stage）
// 返回 { view, setVisibility }：view(call) 用作 t_onRun 的 view 分支应答（返回 undefined 表示
// 不归本助手应答）；setVisibility 在用例内切换「发布后核对」的可见性（门控延迟生效场景）。
export function i_npmViewReplies({ name, version, runsRoot, visibleAfterPublish = true, shasumOverride = null, placeholderVersion = null } = {}) {
  let visible = visibleAfterPublish === true;
  const view = (call) => {
    const argv = Array.isArray(call?.argv) ? call.argv : [];
    const target = String(argv[1] || '');
    // 包元数据查询（裸包名）：versions 数组 + dist-tags.latest，可选携带占位版本
    if (target === name) {
      const versions = placeholderVersion ? [placeholderVersion, version] : [version];
      return { status: 0, stdout: JSON.stringify({ name, versions, 'dist-tags': { latest: version }, time: {} }), stderr: '' };
    }
    if (!target.startsWith(`${name}@`)) return undefined; // 其他依赖查询交给调用方分支
    // 校验值查询：按 npm 仓库口径应答（override 用于「与产物不一致」场景）
    if (argv.includes('dist-shasum') || argv.includes('dist') || argv.includes('integrity')) {
      const digest = shasumOverride || f_tarballDigestOf(runsRoot, name, version);
      const shasum = typeof digest === 'string' ? digest : digest?.shasum;
      const integrity = typeof digest === 'string' ? null : digest?.integrity;
      if (!shasum) return { status: 1, stdout: '', stderr: 'npm error code E404' };
      if (argv.includes('dist-shasum')) return { status: 0, stdout: `${shasum}\n`, stderr: '' };
      if (argv.includes('integrity')) return { status: 0, stdout: `${integrity || `sha1-${Buffer.from(shasum, 'hex').toString('base64')}`}\n`, stderr: '' };
      const dist = { shasum, tarball: `${name}-/-/${name}-${version}.tgz`, ...(integrity ? { integrity } : {}) };
      if (argv.includes('--json')) return { status: 0, stdout: JSON.stringify(dist), stderr: '' };
      return { status: 0, stdout: Object.entries(dist).map(([k, v]) => `${k}: ${v}`).join('\n'), stderr: '' };
    }
    // 版本可见核对查询：带 --registry 的发布后核对应答按门控；不带 --registry 的发布第③步
    // 版本冲突检查恒应答「版本不存在」（E404，与现行用例口径一致）
    if (argv.includes('--registry')) {
      return visible
        ? { status: 0, stdout: `${version}\n`, stderr: '' }
        : { status: 1, stdout: '', stderr: 'npm error code E404\nnpm error No match found for version' };
    }
    return { status: 1, stdout: '', stderr: 'npm error code E404' };
  };
  return { view, setVisibility: (v) => { visible = v === true; } };
}
