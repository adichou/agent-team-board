import { runCases } from '../web-actions/utils.mjs';

// 来源编号跟随可执行用例，便于审查旧用例的业务断言由哪条 action 场景承接。
export function migratedCase(sources, name, run) {
  Object.defineProperty(run, 'name', { value: name });
  run.legacySources = Array.isArray(sources) ? sources : [sources];
  return run;
}

export async function runMigratedCases(cases) {
  console.log(`MIGRATION_CASES ${JSON.stringify(cases.map((run) => ({ name: run.name, sources: run.legacySources })))}`);
  await runCases(cases);
}
