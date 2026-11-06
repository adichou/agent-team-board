// tasks 模块 lite 工具（确认面板）：openConfirmation/confirmRecord 用例面不变，底层走
// lite-board 内存后端——不经旧 utils→litenvi 链（backend: 'process' 契约随 lite 化退役）。
import { expect } from '@playwright/test';
import { openBoard, BOARD_ROOT } from '../lite-board.mjs';
import { seedAnalysisConfirm, seedDevelopConfirm, CONFIRM_ID } from './confirm-data.mjs';

export { CONFIRM_ID };
export const confirmRecord = f => JSON.parse(f.environment.fs.readTextFile(`${BOARD_ROOT}/runtime/confirms/confirms.json`)).items[CONFIRM_ID];

// 轮询面确认任务账目：tasks.json 由确认管理器在动作（确认并继续 / 重新核验）后异步落盘，
// 首次 poll 可能落在落盘前的毫秒级窗口——读取失败按 null 交 expect.poll 继续重试
// （poll 对抛出的异常不重试、会直接失败，故必须吞掉 ENOENT/解析失败而不是向上抛）。
export const confirmTaskRecord = (f) => {
  try {
    return JSON.parse(f.environment.fs.readTextFile(`${BOARD_ROOT}/runtime/confirms/tasks.json`)).tasks[CONFIRM_ID] || null;
  } catch {
    return null;
  }
};

export async function openConfirmation(t, kind = 'analyze', options = {}) {
  const seed = kind === 'analyze' ? seedAnalysisConfirm : seedDevelopConfirm;
  const f = await openBoard(t, { seed, ...options });
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await expect(f.page.locator(`[data-confirm-card="${CONFIRM_ID}"]`)).toBeVisible();
  await f.page.locator(`[data-confirm-panel="${CONFIRM_ID}"]`).click();
  await expect(f.page.locator('#confirmForm')).toBeVisible();
  return f;
}
