// 公共初始数据：仅构造样本与播种内存文件，可以依赖 utils，utils 不反向依赖本模块。
import { BOARD_ROOT } from './utils.mjs';
import { itemDirectory } from './requirements/req-util.mjs';

const NOW = '2026-10-01T08:00:00.000Z';
export const CONFIG_FILE = '/mock/home/.agent-team-board/build-publish.json';
export const UPDATED_ROOT = '/mock/homepage-after';
export const INITIAL_CONFIG = {
  homepageRepoRoot: '/mock/homepage-before', revision: 3,
  productIds: { project: 'before-product', other: 'other-product' },
  releaseTargets: { project: 'none', other: 'app-store' },
};

export function item(number, overrides = {}) {
  return {
    id: `REQ-20261001-${String(number).padStart(3, '0')}`, type: 'requirement',
    title: `需求 ${number}`, status: 'submitted', description: `需求 ${number} 的原始描述。`,
    parent: null, owner: null, createdAt: NOW, updatedAt: NOW,
    agentCompletedAt: null, lastReport: null, history: [], docs: {}, ...overrides,
  };
}

function seedItems(filesystem, items) {
  for (const it of items) {
    const directory = itemDirectory(it);
    filesystem.mkdirSync(directory, { recursive: true });
    const heading = it.type === 'bug' ? '现象' : '描述';
    const docs = {
      'README.md': `# ${it.id} ${it.title}\n\n## ${heading}\n\n${it.description}\n\n## 验收标准\n\n- 页面操作符合预期。\n`,
      ...it.docs,
    };
    for (const [name, content] of Object.entries(docs)) filesystem.writeFileSync(`${directory}/${name}`, content);
    filesystem.writeFileSync(`${BOARD_ROOT}/runtime/status/${it.id}.json`, JSON.stringify(it));
  }
}

// 先初始化公共条目，再执行用例自己的补充数据播种。
export function boardData(provided = {}) {
  const { items = [], seed = () => {}, ...options } = provided;
  return {
    ...options,
    seed(filesystem) {
      seedItems(filesystem, items);
      seed(filesystem);
    },
  };
}

export function seedHomepageData(filesystem) {
  filesystem.mkdirSync('/mock/home/.agent-team-board', { recursive: true });
  filesystem.writeFileSync(CONFIG_FILE, JSON.stringify(INITIAL_CONFIG));
  for (const root of [INITIAL_CONFIG.homepageRepoRoot, UPDATED_ROOT]) {
    filesystem.mkdirSync(`${root}/.git/refs/heads`, { recursive: true });
    filesystem.writeFileSync(`${root}/.git/refs/heads/main`, `${'a'.repeat(40)}\n`);
  }
}

// 初始世界表示 Agent 已声明受阻；作答和复工仍必须由浏览器触发生产接口。
export function seedHold(filesystem, id) {
  filesystem.mkdirSync(`${BOARD_ROOT}/runtime/holds`, { recursive: true });
  filesystem.writeFileSync(`${BOARD_ROOT}/runtime/holds/holds.json`, JSON.stringify({
    version: 1, archived: {}, items: { [id]: {
      itemId: id, state: 'holding', round: 1, declaredAt: NOW, declaredBy: 'codex',
      runId: null, reason: '等待产品决策',
      questions: [
        { id: 'q1', text: '接口采用哪种鉴权？', answer: null, note: null },
        { id: 'q2', text: '是否兼容历史数据？', answer: null, note: null },
      ],
      events: [{ at: NOW, kind: 'declared', by: 'codex', note: '等待产品决策' }],
    } },
  }));
}
