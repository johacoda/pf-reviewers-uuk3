// Small helpers for building the page.

export const byId = id => document.getElementById(id);

export function element(tag, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

export function button(text, className, onClick) {
  const node = element('button', className, text);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}

export function capitalise(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
