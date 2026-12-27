// Makes casual copying harder. It can't stop a screenshot, so every page also carries the reader's name.

const TILE_WIDTH = 380;
const TILE_HEIGHT = 210;

export function showWatermark(name, email) {
  const lines = [name, email].filter(Boolean).map((text, i) =>
    `<text x="20" y="${110 + i * 20}">${escapeXml(text)}</text>`).join('');
  const tile = `<svg xmlns="http://www.w3.org/2000/svg" width="${TILE_WIDTH}" height="${TILE_HEIGHT}">` +
    `<g transform="rotate(-24 ${TILE_WIDTH / 2} ${TILE_HEIGHT / 2})" font-family="sans-serif" font-size="14" fill="#1C1726">${lines}</g></svg>`;
  const mark = document.getElementById('watermark');
  mark.style.backgroundImage = `url("data:image/svg+xml,${encodeURIComponent(tile)}")`;
  mark.hidden = false;
}

export function hideWatermark() {
  document.getElementById('watermark').hidden = true;
}

// Reviewers can still copy and paste inside their own comment boxes.
export function blockCopying(page) {
  const stopOutsideFields = event => {
    if (!isTypingField(event.target)) event.preventDefault();
  };
  ['copy', 'cut', 'contextmenu', 'dragstart'].forEach(name => page.addEventListener(name, stopOutsideFields));
  page.addEventListener('keydown', event => {
    const isShortcut = event.ctrlKey || event.metaKey;
    if (isShortcut && ['p', 's'].includes(event.key.toLowerCase())) event.preventDefault();
  });
  const noPrint = page.createElement('style');
  noPrint.textContent = '@media print { body { display: none !important; } }';
  page.head.append(noPrint);
}

function isTypingField(target) {
  return Boolean(target.closest && target.closest('input, textarea'));
}

function escapeXml(text) {
  return text.replace(/[&<>"]/g, character => `&#${character.charCodeAt(0)};`);
}
