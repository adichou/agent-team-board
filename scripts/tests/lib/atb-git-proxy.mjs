// Git 测试装配只通过公共子进程接口读写实际内存仓库，不脚本化命令结果。
import path from 'node:path';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';

// 私有：通过 lite 子进程执行内存 Git 命令。
function f_runGit(root, argv) {
  return liteChildProcess.spawnSync('git', argv, { cwd: root, encoding: 'utf8' });
}

// 测试专用：为日志/分页场景修改夹具文件，再执行实际 Git 提交命令。
export function t_commitFixtureChange(environment, argv) {
  const root = environment.git.t_run(['rev-parse', '--show-toplevel']).stdout.trim();
  const file = path.join(root, '.gitignore');
  const before = environment.fs.exists(file) ? environment.fs.readTextFile(file) : 'agent-team-board/runtime/\n';
  environment.fs.writeTextFile(file, `${before}\n# ${argv.join(' ')}\n`);
  const result = environment.git.t_run(argv);
  if (result.status !== 0) throw new Error(`创建历史夹具提交失败：${result.stderr || result.stdout}`);
  return result;
}

// 私有：执行夹具装配命令，失败时保留 Git 错误信息。
function f_checkedGit(root, argv) {
  const result = f_runGit(root, argv);
  if (result.status !== 0) throw new Error(`Git 装配失败：${argv.join(' ')}\n${result.stderr || result.stdout}`);
  return result.stdout;
}

// 私有：递归枚举可加入 Git 的夹具文件，排除仓库元数据。
function f_filesIn(root, directory = '') {
  return liteFs.readdirSync(path.join(root, directory), { withFileTypes: true })
    .filter(entry => entry.name !== '.git')
    .flatMap(entry => {
      const relative = path.join(directory, entry.name);
      return entry.isDirectory() ? f_filesIn(root, relative) : [relative];
    });
}

// 测试专用：gitChanges 仅描述初始文件状态，建立基线后实际写入、暂存或删除文件。
// 后续状态完全由内存 Git 决定，不再重复求值或根据调用账本合成。
export function t_seedGitRepository(root, gitChanges = []) {
  const changes = gitChanges.map(line => ({ state: line.slice(0, 2), file: line.slice(3) }));
  const originals = new Map();
  liteFs.mkdirSync(root, { recursive: true });
  const ignore = path.join(root, '.gitignore');
  const text = liteFs.existsSync(ignore) ? liteFs.readFileSync(ignore, 'utf8') : '';
  liteFs.writeFileSync(ignore, `${text}${text.endsWith('\n') || !text ? '' : '\n'}agent-team-board/runtime/\n`);
  // 基线文件保证空看板也有有效 main/dev 引用；不会冒充用例创建的提交。
  const attributes = path.join(root, '.gitattributes');
  if (!liteFs.existsSync(attributes)) liteFs.writeFileSync(attributes, '');
  for (const { state, file } of changes) {
    const target = path.join(root, file);
    if (state === '??' || state === 'A ') continue;
    const original = liteFs.existsSync(target) ? liteFs.readFileSync(target, 'utf8') : 'fixture changed\n';
    originals.set(file, original);
    liteFs.mkdirSync(path.dirname(target), { recursive: true });
    liteFs.writeFileSync(target, 'fixture baseline\n');
  }
  f_checkedGit(root, ['init', '-b', 'main']);
  const tracked = f_filesIn(root).filter(file => !changes.some(change =>
    (change.state === '??' || change.state === 'A ') && (file === change.file || file.startsWith(`${change.file.replace(/\/$/, '')}/`))));
  f_checkedGit(root, ['add', '--', ...tracked]);
  f_checkedGit(root, ['commit', '-m', 'chore: 测试仓库基线']);
  const baseline = f_checkedGit(root, ['rev-parse', 'HEAD']).trim();
  f_checkedGit(root, ['branch', 'dev']);
  f_checkedGit(root, ['switch', 'dev']);
  for (const { state, file } of changes) {
    const target = path.join(root, file);
    liteFs.mkdirSync(path.dirname(target), { recursive: true });
    if (state.includes('D')) liteFs.rmSync(target, { force: true });
    else if (originals.has(file)) liteFs.writeFileSync(target, originals.get(file));
    else if (!liteFs.existsSync(target)) liteFs.writeFileSync(target, 'fixture untracked\n');
    if (state[0] !== ' ' && state !== '??') f_checkedGit(root, ['add', '--', file]);
  }
  return baseline;
}

// 测试专用：创建实际内存仓库的执行与观测句柄。
export function t_gitFace(root, baseline = null) {
  return {
    // 测试专用：执行夹具 Git 命令并返回实际结果。
    t_run(argv) {
      return f_runGit(root, argv);
    },
    // 测试专用：读取用例新增提交，范围边界由实际基线提交定义。
    t_log() {
      if (f_runGit(root, ['rev-parse', '--verify', 'HEAD']).status !== 0) return [];
      const range = baseline ? [`${baseline}..HEAD`] : [];
      const output = f_checkedGit(root, ['log', '--format=%H%x00%s', ...range]);
      return output.trim().split('\n').filter(Boolean).reverse().map(line => {
        const [hash, subject] = line.split('\0');
        const paths = f_checkedGit(root, ['diff-tree', '--no-commit-id', '--name-only', '-r', hash]).trim().split('\n').filter(Boolean);
        return { hash, subject, paths };
      });
    },
    // 测试专用：查询路径是否已存在于 HEAD 提交树。
    t_isCommitted(file) {
      file = path.isAbsolute(file) ? path.relative(root, file) : file;
      const result = f_runGit(root, ['ls-tree', '--name-only', '-r', 'HEAD']);
      return result.status === 0 && result.stdout.split('\n').some(target => target === file || target.startsWith(`${file.replace(/\/$/, '')}/`));
    },
  };
}
