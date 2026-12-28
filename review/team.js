// What the team sees: every reviewer's comments, with accept and decline.
import { byId, button, element } from '../dom.js';
import { ask, problem } from './session.js';

let comments = [];
let lastSave = Promise.resolve();

export function showTeamComments(allComments) {
  comments = allComments;
  const modules = [...new Set(comments.map(comment => comment.module))];
  const choice = byId('comment-module');
  const chosen = choice.value;
  choice.replaceChildren(option('', 'All modules'), ...modules.map(name => option(name, name)));
  choice.value = modules.includes(chosen) ? chosen : '';
  showComments();
}

function option(value, text) {
  const node = element('option', '', text);
  node.value = value;
  return node;
}

function showComments() {
  const module = byId('comment-module').value;
  const status = byId('comment-status').value;
  const shown = comments.filter(comment =>
    (!module || comment.module === module) && (status === 'all' || statusOf(comment) === status));
  byId('team-comments').replaceChildren(...shown.map(buildRow));
  const empty = byId('no-comments');
  empty.hidden = shown.length > 0;
  empty.textContent = comments.length ? 'No comments match.' : 'No comments yet.';
}

const statusOf = comment => comment.decision || 'To decide';

function buildRow(comment) {
  const row = element('article', 'team-comment');
  const head = element('div', 'team-comment-head');
  head.append(element('h3', '', `${comment.module}, ${comment.section}`), element('p', '', `${comment.reviewer || comment.email} · ${comment.address}`));
  row.append(head);
  if (comment.quote) row.append(element('blockquote', '', comment.quote));
  if (comment.comment) row.append(element('p', 'comment-text', comment.comment));
  if (comment.suggestion) {
    const suggestion = element('p', 'comment-text');
    suggestion.append(element('b', '', 'Suggested wording: '), comment.suggestion);
    row.append(suggestion);
  }
  row.append(buildDecision(comment));
  return row;
}

function buildDecision(comment) {
  const bar = element('div', 'decision');
  const error = element('p', 'form-error');
  error.setAttribute('role', 'alert');
  error.textContent = comment.problem || '';
  const choose = decision => decide(comment, decision);
  if (comment.decision) {
    const isAccepted = comment.decision === 'Accepted';
    bar.append(
      element('span', isAccepted ? 'pako-chip right' : 'pako-chip', (isAccepted ? '✓ ' : '✗ ') + comment.decision),
      button('Undo', 'text-button', () => choose('')),
    );
  } else {
    bar.append(
      button('Accept', 'pako-button', () => choose('Accepted')),
      button('Decline', 'pako-button outline', () => choose('Declined')),
    );
  }
  bar.append(error);
  return bar;
}

// The choice shows at once. If it can't be saved, the old one comes back with the reason.
async function decide(comment, decision) {
  const previous = comment.decision;
  comment.decision = decision;
  delete comment.problem;
  showComments();
  try {
    // One at a time, so "Accept" then "Undo" can't be saved in the wrong order.
    lastSave = lastSave.catch(() => {}).then(() => ask('decide', { id: comment.id, decision }));
    await lastSave;
  } catch (error) {
    comment.decision = previous;
    comment.problem = problem(error);
    showComments();
  }
}

export function setUpTeam() {
  byId('comment-module').addEventListener('change', showComments);
  byId('comment-status').addEventListener('change', showComments);
}
