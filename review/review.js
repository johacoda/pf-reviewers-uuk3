// The review site: sign in, sign the agreement, choose a module, review it.
import { agreementText, signatureFields } from '../agreement.js';
import { ApiError } from '../api.js';
import { byId, button, element } from '../dom.js';
import * as outbox from './outbox.js';
import { blockCopying, hideWatermark, showWatermark } from './protect.js';
import { openReader, setUpReader } from './reader.js';
import { ask, isSignedIn, problem, requestCode, signIn, signOut, whenSignedOut } from './session.js';
import { setUpTeam, showTeamComments } from './team.js';

const SCREENS = ['loading', 'sign-in', 'agreement', 'home', 'reader'];
const SAVE_WORDS = { saving: 'Saving…', saved: 'Saved', offline: 'Not saved yet. We\'ll keep trying.' };

let home = null;

function showScreen(name) {
  SCREENS.forEach(screen => { byId(screen).hidden = screen !== name; });
  const isReading = name === 'reader';
  byId('back-home').hidden = !isReading;
  byId('save-state').hidden = !isReading;
  byId('sign-out').hidden = !['agreement', 'home', 'reader'].includes(name);
  window.scrollTo(0, 0);
}

function showLoading(text) {
  byId('loading-text').textContent = text;
  byId('try-again').hidden = true;
  showScreen('loading');
}

/* ---------- Signing in ---------- */

function showSignIn() {
  hideWatermark();
  byId('email-form').hidden = false;
  byId('code-form').hidden = true;
  showScreen('sign-in');
}

// Runs a form's request with its button disabled, and shows any problem under the form.
async function submitForm(form, busyText, work) {
  const submit = form.querySelector('[type=submit]');
  const errorText = form.querySelector('.form-error');
  const usualText = submit.textContent;
  submit.disabled = true;
  submit.textContent = busyText;
  errorText.textContent = '';
  try {
    await work();
  } catch (error) {
    errorText.textContent = problem(error);
  } finally {
    submit.disabled = false;
    submit.textContent = usualText;
  }
}

async function sendCode() {
  const email = byId('email').value.trim();
  await requestCode(email);
  byId('code-sent-to').textContent = email;
  byId('email-form').hidden = true;
  byId('code-form').hidden = false;
  byId('code').value = '';
  byId('code').focus();
}

async function useCode() {
  await signIn(byId('email').value.trim(), byId('code').value);
  await loadHome();
}

/* ---------- Home ---------- */

async function loadHome(message = '') {
  showLoading('Loading…');
  try {
    home = await ask('home');
  } catch (error) {
    if (error instanceof ApiError && error.code === 'signIn') return; // the sign-in form is already showing
    byId('loading-text').textContent = problem(error);
    byId('try-again').hidden = false;
    return;
  }
  outbox.setOwner(home.email);
  outbox.sendSoon(0);
  showWatermark(home.name, home.email);
  if (!home.signed && !home.isTeam) showAgreement(() => loadHome());
  else showHome(message);
}

function showHome(message) {
  byId('home-message').textContent = message;
  byId('home-message').hidden = !message;
  byId('home-title').textContent = home.isTeam ? 'Module reviews' : 'Your reviews';
  byId('home-intro').textContent = home.isTeam
    ? 'Open a module to see it as the reviewer does, or decide on their comments below.'
    : 'Open a module to start, or to carry on where you stopped. Your work saves as you go.';
  byId('modules').replaceChildren(...home.modules.map(buildModule));
  byId('no-modules').hidden = home.modules.length > 0;
  byId('team').hidden = !home.isTeam;
  if (home.isTeam) showTeamComments(home.comments);
  showScreen('home');
}

function buildModule(module) {
  const row = element('li', 'module-row');
  const words = element('div');
  words.append(element('h2', '', module.name), element('p', '', describe(module)));
  row.append(words);
  if (module.ready) {
    const isDone = module.status === 'Done' && !home.isTeam;
    row.append(button(isDone ? 'Read it again' : 'Open', isDone ? 'pako-button outline' : 'pako-button', () => openModule(module)));
  }
  return row;
}

function describe(module) {
  const facts = [];
  if (home.isTeam) facts.push(module.reviewer ? `${module.reviewer} (${module.status.toLowerCase()})` : 'No reviewer yet');
  if (!module.ready) facts.push('Not ready yet. We\'ll email you');
  if (module.submitted) facts.push('Review finished');
  else if (module.checked) facts.push(module.checked === 1 ? '1 section checked' : `${module.checked} sections checked`);
  if (module.due && !module.submitted) facts.push('Due ' + module.due);
  return facts.join(' · ') || 'Not started';
}

async function openModule(module) {
  showLoading('Opening ' + module.name + '…');
  try {
    await openReader(module, home, loadHome);
    showScreen('reader');
    history.pushState({ reading: true }, ''); // so the browser's back button returns to the list
  } catch (error) {
    if (error instanceof ApiError && error.code === 'sign') return showAgreement(() => openModule(module));
    if (error instanceof ApiError && error.code === 'signIn') return;
    showHome(problem(error));
  }
}

/* ---------- The agreement ---------- */

function showAgreement(afterSigning) {
  const form = byId('agreement-form');
  const { fields, read } = signatureFields(home.agreement);
  byId('agreement-title').textContent = home.agreement.title;
  byId('agreement-body').replaceChildren(agreementText(home.agreement), fields);
  form.onsubmit = event => {
    event.preventDefault();
    submitForm(form, 'Signing…', async () => {
      const signature = read();
      await ask('sign', signature);
      home.name = signature.signedName;
      showWatermark(home.name, home.email);
      afterSigning();
    });
  };
  showScreen('agreement');
}

/* ---------- Starting up ---------- */

async function leaveModule() {
  try {
    await outbox.sendAll();
  } catch (error) {
    console.warn('Leaving with work still to send; it stays on this device.', error);
  }
  loadHome();
}

function onSubmit(formId, busyText, work) {
  byId(formId).addEventListener('submit', event => {
    event.preventDefault();
    submitForm(byId(formId), busyText, work);
  });
}

whenSignedOut(showSignIn);
outbox.whenStateChanges((state, message) => {
  byId('save-state').textContent = SAVE_WORDS[state] || message;
  byId('save-state').dataset.state = state;
});
onSubmit('email-form', 'Sending…', sendCode);
onSubmit('code-form', 'Checking…', useCode);
byId('other-email').addEventListener('click', showSignIn);
byId('try-again').addEventListener('click', () => loadHome());
byId('back-home').addEventListener('click', leaveModule);
window.addEventListener('popstate', () => { if (!byId('reader').hidden) leaveModule(); });
byId('sign-out').addEventListener('click', () => { signOut(); showSignIn(); });
setUpReader();
setUpTeam();
blockCopying(document);
if (isSignedIn()) loadHome();
else showSignIn();
