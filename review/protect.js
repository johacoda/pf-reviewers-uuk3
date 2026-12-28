// Makes casual copying harder. It can't stop a screenshot, so every page also carries
// the reader's name and, between those, who owns the work.

const TILE = { width: 400, height: 320 };
const LINE_HEIGHT = 20;
const MARK_COLOUR = '#808080'; // mid-grey, so it shows in the student view's dark mode too
const OWNER_LINES = ['Property of', 'Pako Health Limited'];

export function showWatermark(name, email) {
  const readerLines = [name, email].filter(Boolean);
  // Diagonally opposite corners of the tile, so the two alternate down and across the page.
  const marks = slantedText(readerLines, 130, 80) + slantedText(OWNER_LINES, 280, 240);
  const tile = `<svg xmlns="http://www.w3.org/2000/svg" width="${TILE.width}" height="${TILE.height}">` +
    `<g font-family="sans-serif" font-size="14" fill="${MARK_COLOUR}" text-anchor="middle">${marks}</g></svg>`;
  const mark = document.getElementById('watermark');
  mark.style.backgroundImage = `url("data:image/svg+xml,${encodeURIComponent(tile)}")`;
  mark.hidden = false;
}

function slantedText(lines, x, y) {
  const text = lines.map((line, i) => `<text x="${x}" y="${y + i * LINE_HEIGHT}">${escapeXml(line)}</text>`).join('');
  return `<g transform="rotate(-24 ${x} ${y})">${text}</g>`;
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
