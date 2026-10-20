// REQ-20261014-001 守卫进程协议烟测：经 litenvi-node 虚拟子进程执行真实 state-guard.mjs
// 薄壳，按宿主 PreToolUse 协议（stdin JSON → 退出码 0/2 + stderr 指引）驱动，验证薄壳的
// stdin 解析、内核接线与退出码映射与决策内核一致；决策矩阵的完整覆盖见同目录其余用例。
// 沙箱内 memfs 以真实插件根路径镜像最小插件树与项目看板（薄壳以 import.meta.url realpath
// 解析插件根）。用法：经 action.test.mjs 聚合执行。
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildMockEnvironment } from 'litenvi-node/environment.mjs';
import { runCases } from './utils.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN = path.resolve(here, '..', '..', '..'); // 真实插件根（薄壳按自身位置解析同一落点）
const GUARD = path.join(PLUGIN, 'scripts', 'state-guard.mjs');
const atbServerFile = path.join(PLUGIN, 'scripts', 'server.mjs');
const runnerFile = path.join(here, '..', 'lib', 'guard-protocol-runner.mjs');
const PROJECT = '/proj';
const SOURCE = path.join(PLUGIN, 'scripts', 'web', 'app.js');

const hookPayload = (command, cwd = PROJECT) => JSON.stringify({ tool_name: 'Bash', cwd, tool_input: { command } });

async function protocolFixture() {
  return buildMockEnvironment({
    srcRoot: atbServerFile,
    projectRoot: PROJECT,
    initialData: (fs) => {
      // memfs 镜像真实插件根路径（薄壳 realpath import.meta.url 落点）+ 项目看板
      fs.mkdirSync(path.join(PLUGIN, 'scripts', 'web'), { recursive: true });
      fs.writeFileSync(SOURCE, '// plugin source sample\n');
      fs.mkdirSync(path.join(PLUGIN, 'agent-team-board', 'runtime', '.locks'), { recursive: true });
      fs.mkdirSync(path.join(PLUGIN, 'agent-team-board', 'runtime', 'status'), { recursive: true });
      fs.mkdirSync(path.join(PLUGIN, 'agent-team-board', 'data', 'requirements'), { recursive: true });
      fs.writeFileSync(path.join(PLUGIN, 'README.md'), '# 插件\n');
      fs.mkdirSync(path.join(PROJECT, 'agent-team-board', 'runtime', '.locks'), { recursive: true });
      fs.mkdirSync(path.join(PROJECT, 'agent-team-board', 'runtime', 'status'), { recursive: true });
      fs.mkdirSync(path.join(PROJECT, 'agent-team-board', 'data', 'requirements', 'REQ-20261014-001'), { recursive: true });
      fs.writeFileSync(path.join(PROJECT, 'agent-team-board', 'data', 'requirements', 'REQ-20261014-001', 'README.md'), '# 条目\n');
    },
    sideEntries: [{ key: 'runner', file: runnerFile }],
  });
}

await runCases([
  // P1 无锁 Bash 改写真实源码：stdin JSON 进 → 退出码 2 + stderr 流程指引。
  async function p1BashRewriteExitTwo() {
    const env = await protocolFixture();
    try {
      const r = await env.exports.runner.runGuardNode([GUARD, 'bash'], { stdin: hookPayload(`sed -i '' 's/a/b/' ${SOURCE}`) });
      assert.equal(r.code, 2, `应退出 2：${r.stderr}`);
      assert.match(r.stderr, /已拦截：.*认领|已拦截：.*claim|已拦截：.*看板/, `stderr 应含拦截指引：${r.stderr}`);
      assert.equal(r.stdout, '', '放行通道 stdout 无输出（放行静默）');
    } finally { await env.dispose(); }
  },
  // P2 只读 cat：退出码 0，无 stderr。
  async function p2ReadonlyExitZero() {
    const env = await protocolFixture();
    try {
      const r = await env.exports.runner.runGuardNode([GUARD, 'bash'], { stdin: hookPayload(`cat ${SOURCE}`) });
      assert.equal(r.code, 0, `应退出 0：${r.stderr}`);
      assert.equal(r.stderr, '', '放行无 stderr');
    } finally { await env.dispose(); }
  },
  // P3 file 模式 Write 真实源码：退出码 2（薄壳 realpath import.meta.url 解析插件根）。
  async function p3FileWriteExitTwo() {
    const env = await protocolFixture();
    try {
      const payload = JSON.stringify({ tool_name: 'Write', cwd: PROJECT, tool_input: { file_path: SOURCE } });
      const r = await env.exports.runner.runGuardNode([GUARD, 'file'], { stdin: payload });
      assert.equal(r.code, 2, `应退出 2：${r.stderr}`);
      assert.match(r.stderr, /插件源码受保护/, `stderr 应含保护原因：${r.stderr}`);
    } finally { await env.dispose(); }
  },
  // P4 提交门禁：看板项目内裸提交拦（退出码 2）；条目文档带 pathspec 放行（退出码 0）。
  async function p4CommitGateProtocol() {
    const env = await protocolFixture();
    try {
      const bare = await env.exports.runner.runGuardNode([GUARD, 'bash'], { stdin: hookPayload('git commit -m "doc: 裸提交 REQ-20261014-001"') });
      assert.equal(bare.code, 2, `裸提交应退出 2：${bare.stderr}`);
      assert.match(bare.stderr, /流程外 git commit/, `stderr 应含提交通道指引：${bare.stderr}`);
      const doc = await env.exports.runner.runGuardNode([GUARD, 'bash'], {
        stdin: hookPayload('git commit -m "doc: 讨论轮更新 REQ-20261014-001" agent-team-board/data/requirements/REQ-20261014-001/README.md'),
      });
      assert.equal(doc.code, 0, `条目文档提交应放行：${doc.stderr}`);
      assert.equal(doc.stderr, '', '放行无 stderr');
    } finally { await env.dispose(); }
  },
  // P5 损坏 stdin（非 JSON）：薄壳不崩，按空输入放行（退出码 0）。
  async function p5BrokenStdinAllows() {
    const env = await protocolFixture();
    try {
      const r = await env.exports.runner.runGuardNode([GUARD, 'bash'], { stdin: '{{{not-json' });
      assert.equal(r.code, 0, `损坏 stdin 应放行：${r.stderr}`);
    } finally { await env.dispose(); }
  },
]);
