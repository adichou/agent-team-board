import { PROJECT_ROOT } from '../utils.mjs';

export const SECOND_ROOT = '/mock/second';

export function seedSecondProject(fs) {
  for (const name of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks']) fs.mkdirSync(`${SECOND_ROOT}/agent-team-board/${name}`, { recursive: true });
  fs.writeFileSync(`${SECOND_ROOT}/agent-team-board/runtime/config.json`, JSON.stringify({ version: 1, date: '20261008', counters: { requirement: 0, bug: 0 } }));
  fs.writeFileSync('/mock/registry.json', JSON.stringify({ version: 1, projects: [PROJECT_ROOT, SECOND_ROOT] }));
}

export async function setupSecondProject(env) {
  await env.git.run(['worktree', 'add', SECOND_ROOT]);
}
