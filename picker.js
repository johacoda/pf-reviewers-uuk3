// The web app address of the script in the Google Sheet (Picker.gs).
const LIVE_API = 'https://script.google.com/macros/s/AKfycbyAEwlmv-gBNx6QCYO2tuqvo8pzAKDak3u7mATpii-1pbXYBbXJY-9LpIul_lyqlYXQpA/exec';
const isLocalTest = ['localhost', '127.0.0.1'].includes(location.hostname);
const API = isLocalTest ? '/api' : LIVE_API;

const STATE_LABELS = { taken: 'Taken', reviewed: 'Reviewed' };
const byId = id => document.getElementById(id);

let modules = [];
const chosenIds = new Set();

async function loadModules() {
  try {
    const response = await fetch(API, { credentials: 'omit' });
    const data = await response.json();
    if (!data.ok) throw new Error(data.error);
    modules = data.modules;
    showModules();
    byId('message').hidden = true;
    byId('picker').hidden = false;
  } catch (error) {
    console.error(error);
    byId('message').textContent = "The list didn't load. Please refresh the page to try again.";
  }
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

function openForm() {
  fillList('chosen', [...chosenIds]);
  byId('form').hidden = false;
  byId('done').hidden = true;
  byId('form-error').hidden = true;
  byId('dialog').setAttribute('aria-labelledby', 'dialog-title');
  byId('dialog').showModal();
}

async function sendChoices(event) {
  event.preventDefault();
  const name = byId('name').value.trim();
  const request = { name, email: byId('email').value.trim(), ids: [...chosenIds] };

  setSending(true);
  try {
    // A plain-text body, because Apps Script can't answer the check browsers send before JSON.
    const response = await fetch(API, { method: 'POST', credentials: 'omit', body: JSON.stringify(request) });
    const data = await response.json();
    if (!data.ok) throw new Error(data.error);
    showDone(name, data);
  } catch (error) {
    console.error(error);
    byId('form-error').textContent = "Your choices didn't send. Please check your details and try again.";
    byId('form-error').hidden = false;
  } finally {
    setSending(false);
  }
}

function setSending(isSending) {
  byId('send').disabled = isSending;
  byId('back').disabled = isSending;
  byId('send').textContent = isSending ? 'Sending…' : 'Send';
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

function element(tag, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function capitalise(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

byId('review-choices').addEventListener('click', openForm);
byId('back').addEventListener('click', () => byId('dialog').close());
byId('close').addEventListener('click', () => byId('dialog').close());
byId('form').addEventListener('submit', sendChoices);
loadModules();
