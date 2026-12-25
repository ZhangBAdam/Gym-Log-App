// Small helpers for working with the page.

function getElement(id) {
  return document.getElementById(id);
}

// Makes text safe to put inside HTML, so a name like "<b>" shows as plain text.
function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

let messageTimer;

// Shows a short message. Pass a function as onUndo to add an undo button.
function showMessage(text, onUndo) {
  const box = getElement('toast');
  const undoButton = box.querySelector('button');

  box.querySelector('span').textContent = text;
  box.hidden = false;
  undoButton.hidden = !onUndo;
  undoButton.onclick = () => {
    box.hidden = true;
    onUndo();
  };

  clearTimeout(messageTimer);
  messageTimer = setTimeout(() => {
    box.hidden = true;
  }, onUndo ? UNDO_MILLISECONDS : MESSAGE_MILLISECONDS);
}
