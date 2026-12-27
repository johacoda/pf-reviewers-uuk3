// Saves work as the reviewer types. Each change waits here, and on this device,
// until the server has it, so a dropped connection doesn't lose anything.
import { ApiError } from '../api.js';
import { ask } from './session.js';

const STORAGE_KEY = 'review-unsaved';
const WAIT_AFTER_TYPING_MS = 1200;
const RETRY_MS = 8000;

let waiting = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
let owner = ''; // only this person's changes are sent, in case two people share a computer
let timer = null;
let sending = null;
let showState = () => {};

export const whenStateChanges = callback => { showState = callback; };
export const setOwner = email => { owner = email; };

const ownKeys = () => Object.keys(waiting).filter(key => waiting[key].owner === owner);
export const unsaved = () => ownKeys().map(key => waiting[key]);

// A newer change with the same key replaces the older one.
export function save(key, action, data) {
  waiting[key] = { owner, action, data, stamp: crypto.randomUUID() };
  store();
  showState('saving');
  sendSoon(WAIT_AFTER_TYPING_MS);
}

export function sendSoon(delay) {
  clearTimeout(timer);
  timer = setTimeout(() => sendAll().catch(() => {}), delay);
}

// Sends everything that's waiting. Throws if something couldn't be saved.
export function sendAll() {
  clearTimeout(timer);
  if (!sending) sending = sendOneByOne().finally(() => { sending = null; });
  return sending;
}

async function sendOneByOne() {
  let firstProblem = null;
  const refused = new Set(); // so one refused change doesn't hold up the rest
  let key = ownKeys()[0];
  while (key) {
    const change = waiting[key];
    showState('saving');
    try {
      await ask(change.action, change.data);
      const wasEditedMeanwhile = waiting[key]?.stamp !== change.stamp;
      if (!wasEditedMeanwhile) delete waiting[key];
      store();
    } catch (error) {
      firstProblem = firstProblem || error;
      const isConnectionLost = !(error instanceof ApiError);
      if (isConnectionLost || error.code === 'signIn') break;
      refused.add(key);
    }
    key = ownKeys().find(next => !refused.has(next));
  }
  if (!firstProblem) return showState('saved');
  handleFailure(firstProblem);
  throw firstProblem;
}

function handleFailure(error) {
  const wasRefused = error instanceof ApiError;
  showState(wasRefused ? 'failed' : 'offline', error.message);
  const needsReviewer = wasRefused && error.code; // signed out, or no longer allowed
  if (!needsReviewer) sendSoon(RETRY_MS);
}

function store() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(waiting));
}

window.addEventListener('online', () => sendSoon(0));
window.addEventListener('beforeunload', event => {
  if (ownKeys().length) event.preventDefault();
});
