// Asks for a module before it's opened, so it's ready, or nearly, when the reader gets there.
// Kept in memory only: nothing from a module is stored on the device.
import { ask } from './session.js';

const KEEP_MS = 5 * 60 * 1000; // older answers may miss work done on another device
const early = new Map();
const keyOf = (action, moduleId) => action + ' ' + moduleId;

export function askEarly(action, moduleId) {
  const key = keyOf(action, moduleId);
  if (isFresh(early.get(key))) return;
  const answer = ask(action, { module: moduleId });
  answer.catch(() => early.delete(key)); // askNow tries again and shows any problem
  early.set(key, { answer, askedAt: Date.now() });
}

export async function askNow(action, moduleId) {
  const key = keyOf(action, moduleId);
  const saved = early.get(key);
  early.delete(key);
  if (isFresh(saved)) {
    try {
      return await saved.answer;
    } catch (error) {
      console.warn('The early request failed, so asking again.', error);
    }
  }
  return ask(action, { module: moduleId });
}

export const forgetEarly = () => early.clear();

const isFresh = saved => Boolean(saved) && Date.now() - saved.askedAt < KEEP_MS;
