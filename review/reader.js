// One module, one section at a time, with a place to comment on every piece.
import { byId, button, element } from '../dom.js';
import { askEarly, askNow } from './early.js';
import * as outbox from './outbox.js';
import { blockCopying } from './protect.js';
import { ask, problem } from './session.js';

const QUOTE_LENGTH = 300; // enough of a passage to find it again
const PLACE_KEY = 'review-place-';
const STUDENT_PAGE_WAIT_MS = 2000; // the reading view comes first

let state = null;

export async function openReader(module, person, onLeave) {
  const answer = await askNow('openModule', module.id);
  state = {
    module, person, onLeave,
    content: answer.content,
    canEdit: answer.canEdit,
    submitted: answer.submitted,
    comments: new Map(answer.comments.map(comment => [comment.id, comment])),
    checked: new Set(answer.checked),
    sectionIndex: 0,
    studentPageLoaded: false,
  };
  addUnsavedWork();
  const lastPlace = localStorage.getItem(PLACE_KEY + module.id);
  state.sectionIndex = Math.max(0, state.content.sections.findIndex(section => section.id === lastPlace));

  byId('module-title').textContent = state.content.title;
  byId('finish').hidden = !state.canEdit;
  byId('closed-note').hidden = state.canEdit;
  showView('read');
  showSection(state.sectionIndex);
  setTimeout(() => loadStudentPageEarly(module), STUDENT_PAGE_WAIT_MS);
}

// Skipped for anyone who has asked their browser to save data.
function loadStudentPageEarly(module) {
  const isStillOpen = state.module === module && !byId('reader').hidden;
  if (isStillOpen && !state.studentPageLoaded && !navigator.connection?.saveData) askEarly('openStudentPage', module.id);
}

// So a reviewer's list of modules is right straight away, before the server answers.
export function noteProgress() {
  if (!state.person.isTeam) state.module.checked = state.checked.size;
}

// Work typed on this device that the server doesn't have yet.
function addUnsavedWork() {
  outbox.unsaved().filter(change => change.data.module === state.module.id).forEach(({ action, data }) => {
    if (action === 'saveComment') state.comments.set(data.id, { ...state.comments.get(data.id), ...data, email: state.person.email });
    if (action === 'removeComment') state.comments.delete(data.id);
    if (action === 'saveChecks') state.checked = new Set(data.checked);
  });
}

/* ---------- Sections ---------- */

const reviewSections = () => state.content.sections.filter(section => section.review);

function showSection(index, moveFocus = false) {
  state.sectionIndex = index;
  const section = state.content.sections[index];
  localStorage.setItem(PLACE_KEY + state.module.id, section.id);

  const heading = element('h2', '', section.title);
  heading.tabIndex = -1;
  const page = byId('section');
  page.replaceChildren(heading, ...questionsFor(section), ...section.items.map(item => buildItem(section, item)), buildSectionEnd(section, index));
  showSectionList();
  byId('section-list-dialog').close();
  window.scrollTo(0, 0);
  if (moveFocus) heading.focus({ preventScroll: true });
}

function showSectionList() {
  const total = reviewSections().length;
  const done = reviewSections().filter(section => state.checked.has(section.id)).length;
  byId('progress-text').textContent = `${done} of ${total} sections checked`;
  byId('progress-bar').max = total;
  byId('progress-bar').value = done;
  byId('section-list').replaceChildren(...buildSectionList());
  byId('section-list-small').replaceChildren(...buildSectionList());
  byId('open-section-list').textContent = `Sections (${done} of ${total} checked)`;
}

function buildSectionList() {
  const parts = [...new Set(state.content.sections.map(section => section.part))];
  return parts.map(part => {
    const group = element('div', 'part');
    group.append(element('h3', '', part));
    state.content.sections.forEach((section, index) => {
      if (section.part === part) group.append(buildSectionLink(section, index));
    });
    return group;
  });
}

function buildSectionLink(section, index) {
  const link = button('', 'section-link', () => showSection(index, true));
  if (index === state.sectionIndex) link.setAttribute('aria-current', 'true');
  const isChecked = state.checked.has(section.id);
  const tick = element('span', isChecked ? 'tick checked' : 'tick', isChecked ? '✓' : '');
  if (isChecked) tick.setAttribute('aria-label', 'Checked');
  link.append(tick, element('span', '', section.title));

  const count = commentsIn(section).length;
  if (count) {
    const badge = element('span', 'count', String(count));
    badge.setAttribute('aria-label', count === 1 ? '1 comment' : count + ' comments');
    link.append(badge);
  }
  return link;
}

function commentsIn(section) {
  const addresses = new Set([
    ...section.items.map(item => item.address),
    ...state.content.questions.filter(question => question.section === section.id).map(question => question.id),
  ]);
  return [...state.comments.values()].filter(comment => addresses.has(comment.address));
}

function buildSectionEnd(section, index) {
  const end = element('div', 'section-end');
  if (section.review && state.canEdit) end.append(buildCheckButton(section));
  const moves = element('div', 'moves');
  if (index > 0) moves.append(button('Previous', 'pako-button outline', () => showSection(index - 1, true)));
  if (index < state.content.sections.length - 1) moves.append(button('Next section', 'pako-button', () => showSection(index + 1, true)));
  end.append(moves);
  return end;
}

function buildCheckButton(section) {
  const label = element('label', 'check');
  const box = element('input');
  box.type = 'checkbox';
  box.checked = state.checked.has(section.id);
  box.addEventListener('change', () => {
    if (box.checked) state.checked.add(section.id);
    else state.checked.delete(section.id);
    outbox.save('checks-' + state.module.id, 'saveChecks', { module: state.module.id, checked: [...state.checked] });
    showSectionList();
  });
  label.append(box, element('span', '', 'I\'ve checked this section'));
  return label;
}

/* ---------- Pieces of text and questions ---------- */

function buildItem(section, item) {
  const block = element('div', 'item');
  const text = element('div', 'item-text');
  text.innerHTML = item.html; // our own text, made and escaped by build_review_page.py
  block.append(text);

  const thread = element('div', 'thread');
  const place = { section: section.title, address: item.address, quote: shorten(text.textContent) };
  commentsAt(item.address).forEach(comment => thread.append(buildComment(comment, place)));
  block.append(thread);

  if (state.canEdit && section.review) {
    let selected = '';
    const commentButton = button('Comment', 'comment-button', () => {
      addComment(thread, { ...place, quote: selected || place.quote });
      selected = '';
    });
    // Read the selection as the press starts, because phones clear it before the click.
    commentButton.addEventListener('pointerdown', () => { selected = selectedText(text); });
    commentButton.setAttribute('aria-label', 'Comment on: ' + place.quote.slice(0, 60));
    block.append(commentButton);
  }
  return block;
}

function questionsFor(section) {
  return state.content.questions.filter(question => question.section === section.id).map(question => {
    const block = element('div', 'question');
    block.append(element('h3', '', 'Question for you'), element('p', '', question.text));
    if (question.found) {
      const found = element('details');
      found.append(element('summary', '', 'What we found'), element('p', '', question.found));
      block.append(found);
    }
    const thread = element('div', 'thread');
    const place = { section: section.title, address: question.id, quote: question.text, isAnswer: true };
    const answers = commentsAt(question.id);
    answers.forEach(answer => thread.append(buildComment(answer, place)));
    const hasOwnAnswer = answers.some(answer => answer.email === state.person.email);
    if (state.canEdit && !hasOwnAnswer) thread.append(buildComment(newComment(place), place));
    block.append(thread);
    return block;
  });
}

function commentsAt(address) {
  return [...state.comments.values()].filter(comment => comment.address === address);
}

function selectedText(container) {
  const selection = window.getSelection();
  if (!selection.rangeCount || !container.contains(selection.getRangeAt(0).commonAncestorContainer)) return '';
  return selection.toString().trim();
}

function shorten(text) {
  const plain = text.replace(/\s+/g, ' ').trim();
  return plain.length > QUOTE_LENGTH ? plain.slice(0, QUOTE_LENGTH) + '…' : plain;
}

/* ---------- Comments ---------- */

function newComment(place) {
  return { id: crypto.randomUUID(), email: state.person.email, address: place.address, section: place.section, quote: place.quote, comment: '', suggestion: '' };
}

function addComment(thread, place) {
  const card = buildComment(newComment(place), place);
  thread.append(card);
  card.querySelector('textarea').focus();
}

function buildComment(comment, place) {
  const isOwn = comment.email === state.person.email;
  return isOwn && state.canEdit ? buildEditableComment(comment, place) : buildFixedComment(comment, place);
}

function buildEditableComment(comment, place) {
  const card = element('div', 'comment');
  addQuote(card, comment, place);

  const noteName = place.isAnswer ? 'Your answer' : 'Your comment';
  const note = buildTextBox(noteName, comment.comment, value => { comment.comment = value; keep(); });
  const suggestion = buildTextBox('Suggested wording', comment.suggestion, value => { comment.suggestion = value; keep(); });
  suggestion.hidden = !comment.suggestion;
  card.append(note, suggestion);

  const actions = element('div', 'comment-actions');
  if (!place.isAnswer) {
    const suggest = button('Suggest wording', 'text-button', () => {
      suggestion.hidden = false;
      suggest.hidden = true;
      suggestion.querySelector('textarea').focus();
    });
    suggest.hidden = Boolean(comment.suggestion);
    actions.append(suggest, button('Remove', 'text-button', () => { remove(comment); card.remove(); }));
  }
  card.append(actions);

  function keep() {
    if (comment.comment.trim() || comment.suggestion.trim()) saveComment(comment);
    else remove(comment);
  }
  return card;
}

function buildTextBox(name, value, onInput) {
  const label = element('label', 'text-box');
  const box = element('textarea', 'pako-input');
  box.value = value || '';
  box.rows = 3;
  box.maxLength = 4000;
  box.addEventListener('input', () => onInput(box.value));
  label.append(element('span', '', name), box);
  return label;
}

function buildFixedComment(comment, place) {
  const card = element('div', 'comment');
  if (state.person.isTeam && comment.reviewer) card.append(element('p', 'comment-by', comment.reviewer));
  addQuote(card, comment, place);
  if (comment.comment) card.append(element('p', 'comment-text', comment.comment));
  if (comment.suggestion) card.append(element('p', 'comment-text', 'Suggested wording: ' + comment.suggestion));
  return card;
}

// Shows the quoted words only when the reviewer picked them out of a longer passage.
function addQuote(card, comment, place) {
  const passage = byPassage(place);
  if (!place.isAnswer && comment.quote && comment.quote !== passage) card.append(element('blockquote', '', comment.quote));
}

function byPassage(place) {
  const section = state.content.sections[state.sectionIndex];
  const item = section.items.find(candidate => candidate.address === place.address);
  if (!item) return '';
  const text = element('div');
  text.innerHTML = item.html;
  return shorten(text.textContent);
}

function saveComment(comment) {
  state.comments.set(comment.id, comment);
  outbox.save('comment-' + comment.id, 'saveComment', {
    module: state.module.id, id: comment.id, section: comment.section, address: comment.address,
    quote: comment.quote, comment: comment.comment, suggestion: comment.suggestion,
  });
  showSectionList();
}

function remove(comment) {
  if (!state.comments.delete(comment.id)) return; // nothing had been saved
  outbox.save('comment-' + comment.id, 'removeComment', { module: state.module.id, id: comment.id });
  showSectionList();
}

/* ---------- The student page ---------- */

function showView(view) {
  const isStudentView = view === 'student';
  byId('read-view').hidden = isStudentView;
  byId('student-view').hidden = !isStudentView;
  byId('show-read').setAttribute('aria-pressed', String(!isStudentView));
  byId('show-student').setAttribute('aria-pressed', String(isStudentView));
  if (isStudentView && !state.studentPageLoaded) loadStudentPage();
}

async function loadStudentPage() {
  const message = byId('student-message');
  const frame = byId('student-frame');
  const module = state.module;
  message.textContent = 'Loading the student page. This can take up to a minute on a slow connection.';
  message.hidden = false;
  frame.hidden = true;
  try {
    const { html } = await askNow('openStudentPage', module.id);
    if (state.module !== module) return; // they've moved to another module
    writeStudentPage(frame, html);
    state.studentPageLoaded = true;
    frame.hidden = false;
    message.hidden = true;
  } catch (error) {
    message.textContent = problem(error);
  }
}

function writeStudentPage(frame, html) {
  const page = frame.contentDocument;
  page.open();
  page.write(html);
  page.close();
  blockCopying(page);
  // Links to other pages of the student site don't exist here.
  page.addEventListener('click', event => {
    const link = event.target.closest('a[href]');
    if (!link || link.getAttribute('href').startsWith('#')) return;
    event.preventDefault();
    showLinkNote();
  }, true);
}

function showLinkNote() {
  byId('link-note').hidden = false;
  clearTimeout(showLinkNote.timer);
  showLinkNote.timer = setTimeout(() => { byId('link-note').hidden = true; }, 4000);
}

/* ---------- Finishing ---------- */

function openFinishDialog() {
  const left = reviewSections().filter(section => !state.checked.has(section.id)).length;
  const comments = [...state.comments.values()].filter(comment => comment.email === state.person.email).length;
  byId('finish-summary').textContent = [
    comments === 1 ? 'You\'ve left 1 comment.' : `You've left ${comments} comments.`,
    left === 0 ? 'Every section is checked.' : `${left} ${left === 1 ? 'section isn\'t' : 'sections aren\'t'} marked as checked. You can still finish.`,
  ].join(' ');
  byId('finish-error').hidden = true;
  byId('finish-dialog').showModal();
}

async function finishReview(event) {
  event.preventDefault();
  const submit = byId('finish-submit');
  submit.disabled = true;
  submit.textContent = 'Sending…';
  try {
    await outbox.sendAll();
    await ask('submitReview', { module: state.module.id, overall: byId('overall').value });
    byId('finish-dialog').close();
    state.module.submitted = true;
    state.onLeave('Thank you. Your review of ' + state.content.title + ' is finished, and we\'ve been told.');
  } catch (error) {
    byId('finish-error').textContent = problem(error);
    byId('finish-error').hidden = false;
  } finally {
    submit.disabled = false;
    submit.textContent = 'Finish review';
  }
}

export function setUpReader() {
  byId('show-read').addEventListener('click', () => showView('read'));
  byId('show-student').addEventListener('click', () => showView('student'));
  byId('open-section-list').addEventListener('click', () => byId('section-list-dialog').showModal());
  byId('close-section-list').addEventListener('click', () => byId('section-list-dialog').close());
  byId('finish').addEventListener('click', openFinishDialog);
  byId('finish-cancel').addEventListener('click', () => byId('finish-dialog').close());
  byId('finish-form').addEventListener('submit', finishReview);
}
