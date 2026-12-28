// Lets a reviewer choose modules, sign the agreement and send. Picker.gs saves the request.
import { agreementText, signatureFields } from './agreement.js';
import { apiAddress, ApiError, post } from './api.js';
import { byId, capitalise, element } from './dom.js';

const API = apiAddress(new URLSearchParams(location.search).has('trial'));
const STATE_LABELS = { taken: 'Taken', reviewed: 'Reviewed' };

const LIST_COPY = 'modules.json'; // shown at once, until the latest list comes back

let modules = [];
let latestList = null; // settles when the list, and the agreement if there is one, is up to date
let agreement = null; // the older version of the script doesn't send one
let readSignature = () => ({});
const chosenIds = new Set();

async function loadList() {
  const latest = loadLatest();
  latestList = latest;
  latest.catch(console.error); // openForm shows the problem if they get that far
  let isLatestShown = false;
  latest.then(() => { isLatestShown = true; }, () => {});
  try {
    const copy = await (await fetch(LIST_COPY)).json();
    if (!isLatestShown) useList(copy);
  } catch (error) {
    console.warn('No copy of the list to show while loading.', error);
  }
  try {
    await latest;
  } catch (error) {
    if (!modules.length) byId('message').textContent = "The list didn't load. Please refresh the page to try again.";
  }
}

async function loadLatest() {
  const response = await fetch(API, { credentials: 'omit' });
  const data = await response.json();
  if (!data.ok) throw new Error(data.error);
  agreement = data.agreement || null;
  useList(data.modules);
}

function useList(list) {
  const isAlreadyShown = JSON.stringify(list) === JSON.stringify(modules);
  modules = list;
  const isOpen = id => modules.some(module => module.id === id && module.state === 'open');
  [...chosenIds].filter(id => !isOpen(id)).forEach(id => chosenIds.delete(id));
  if (!isAlreadyShown) showModules();
  byId('message').hidden = true;
  byId('picker').hidden = false;
}

function showModules() {
  const groupNames = [...new Set(modules.map(module => module.group))];
  byId('groups').replaceChildren(...groupNames.map(buildGroup));
  byId('group-links').replaceChildren(...groupNames.map(buildGroupLink));
  showCount();
}

function buildGroup(groupName, index) {
  const inGroup = modules.filter(module => module.group === groupName);
  const openCount = inGroup.filter(module => module.state === 'open').length;

  const section = element('section', 'group');
  section.id = 'group-' + index;
  const head = element('div', 'group-head');
  head.append(element('h2', '', groupName), element('span', '', openCount + ' open'));
  section.append(head, ...inGroup.map(buildModule));
  return section;
}

function buildGroupLink(groupName, index) {
  const link = element('a', '', groupName);
  link.href = '#group-' + index;
  return link;
}

function buildModule(module) {
  const isOpen = module.state === 'open';
  const row = element('label', isOpen ? 'module' : 'module unavailable');

  const checkbox = element('input');
  checkbox.type = 'checkbox';
  checkbox.disabled = !isOpen;
  checkbox.checked = module.state === 'reviewed' || chosenIds.has(module.id);
  checkbox.addEventListener('change', () => choose(module.id, checkbox.checked));

  // "Stroke: causes and signs" shows as a name with a quieter second line.
  const [title, ...rest] = module.name.split(': ');
  const name = element('span', 'module-name', title);
  if (rest.length) name.append(element('span', 'module-detail', capitalise(rest.join(': '))));

  row.append(checkbox, name);
  if (!isOpen) row.append(element('span', 'module-state', STATE_LABELS[module.state]));
  return row;
}

function choose(id, isChosen) {
  if (isChosen) chosenIds.add(id);
  else chosenIds.delete(id);
  showCount();
}

function showCount() {
  const count = chosenIds.size;
  byId('bar').hidden = count === 0;
  byId('count').textContent = count === 1 ? '1 module chosen' : count + ' modules chosen';
}

// The agreement comes with the latest list, so the form waits for it.
async function openForm() {
  const openButton = byId('review-choices');
  const usualText = openButton.textContent;
  openButton.disabled = true;
  openButton.textContent = 'Loading…';
  try {
    await latestList.catch(() => { latestList = loadLatest(); return latestList; });
  } catch (error) {
    console.error(error);
    byId('count').textContent = "We couldn't connect. Check your internet and try again.";
    return;
  } finally {
    openButton.disabled = false;
    openButton.textContent = usualText;
  }
  if (chosenIds.size) showForm(); // someone else may have just taken the only choice
}

function showForm() {
  fillList('chosen', [...chosenIds]);
  byId('form').hidden = false;
  byId('done').hidden = true;
  if (agreement) buildSignature();
  showStep('details');
  byId('dialog').setAttribute('aria-labelledby', 'dialog-title');
  byId('dialog').showModal();
}

function buildSignature() {
  const signature = signatureFields(agreement);
  readSignature = signature.read;
  byId('agreement-title').textContent = agreement.title;
  byId('agreement-body').replaceChildren(agreementText(agreement), signature.fields);
}

// A hidden step is disabled too, so the browser doesn't ask for its fields yet.
function showStep(step) {
  ['details', 'agreement'].forEach(name => {
    byId(name + '-step').hidden = name !== step;
    byId(name + '-step').disabled = name !== step;
  });
  const isLastStep = step === 'agreement' || !agreement;
  byId('form').dataset.step = step;
  byId('send').textContent = isLastStep ? sendLabel() : 'Next';
  byId('form-error').hidden = true;
  byId('dialog').scrollTo(0, 0);
}

const sendLabel = () => agreement ? 'Sign and send' : 'Send';
const isOnDetails = () => byId('form').dataset.step === 'details';

function goBack() {
  if (isOnDetails()) byId('dialog').close();
  else showStep('details');
}

async function sendChoices(event) {
  event.preventDefault();
  if (agreement && isOnDetails()) {
    showStep('agreement');
    byId('agreement-title').focus();
    return;
  }
  const name = byId('name').value.trim();
  const request = { name, email: byId('email').value.trim(), ids: [...chosenIds], ...readSignature() };

  setSending(true);
  try {
    showDone(name, await post(API, request));
  } catch (error) {
    console.error(error);
    byId('form-error').textContent = error instanceof ApiError
      ? error.message
      : "Your choices didn't send. Check your internet and try again.";
    byId('form-error').hidden = false;
  } finally {
    setSending(false);
  }
}

function setSending(isSending) {
  byId('send').disabled = isSending;
  byId('back').disabled = isSending;
  byId('send').textContent = isSending ? 'Sending…' : sendLabel();
}

function showDone(name, data) {
  modules = data.modules;
  chosenIds.clear();
  showModules();

  byId('done-title').textContent = data.saved.length ? 'Thank you, ' + name : 'Please choose again';
  byId('saved-part').hidden = data.saved.length === 0;
  byId('taken-part').hidden = data.taken.length === 0;
  fillList('saved', data.saved);
  fillList('taken', data.taken);
  byId('form').hidden = true;
  byId('done').hidden = false;
  byId('dialog').setAttribute('aria-labelledby', 'done-title');
  byId('done-title').focus();
}

function fillList(listId, ids) {
  const names = modules.filter(module => ids.includes(module.id)).map(module => module.name);
  byId(listId).replaceChildren(...names.map(name => element('li', '', name)));
}

byId('review-choices').addEventListener('click', openForm);
byId('back').addEventListener('click', goBack);
byId('close').addEventListener('click', () => byId('dialog').close());
byId('form').addEventListener('submit', sendChoices);
loadList();
