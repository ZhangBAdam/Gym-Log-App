// Starts the app, redraws the page, and connects the remaining buttons.

function renderPage() {
  const date = getWorkoutDate(shownWorkoutId);
  const number = getWorkoutNumber(shownWorkoutId);
  const hasSeveral = number > 1 || getWorkoutIdsOn(date).length > 1;
  const dayText = textToDate(date)
    .toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

  getElement('day').textContent = hasSeveral ? `${dayText}, session ${number}` : dayText;
  getElement('next-workout').hidden = getNextWorkoutId(shownWorkoutId) === null;
  getElement('go-today').hidden = date === getToday();

  renderWorkoutPicker();
  renderList();
  updateNewLineReading();
  renderPicker();
  renderSessionList();
  renderCharts();
}

// Leaving a line saves it and redraws the parts below. If you left it by clicking a
// button there, redrawing at once would replace the button before the click finishes,
// so wait until the mouse or finger is lifted.
let isPointerDown = false;
let isRenderWaiting = false;

function renderProgress() {
  if (isPointerDown) {
    isRenderWaiting = true;
    return;
  }
  isRenderWaiting = false;
  renderSessionList();
  renderCharts();
}

function handlePointerUp() {
  isPointerDown = false;
  if (isRenderWaiting) {
    setTimeout(renderProgress, 0);
  }
}

function showWorkout(workoutId) {
  shownWorkoutId = workoutId;
  renderPage();
}

// Always starts one for today, even while you are looking at an older session.
function startNewSession() {
  const workoutId = getEmptyWorkoutId(getToday());
  if (workoutId === shownWorkoutId) {
    showMessage('This session is still empty, so you can start typing here.');
    return;
  }
  showWorkout(workoutId);
}

// Call this before a change. It returns a function that undoes the change.
function createUndo() {
  const copy = structuredClone(state);
  return () => {
    state = copy;
    saveState();
    renderPage();
  };
}

/* ---------- Sample data and backups ---------- */

function loadSampleData() {
  addSampleData();
  saveState();
  renderPage();
}

function removeSampleData() {
  const undo = createUndo();
  state.sessions = state.sessions.filter(session => !session.isSample);
  saveState();
  renderPage();
  showMessage('Sample data removed.', undo);
}

function downloadFile(file) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

// Only the installed iPhone app sets navigator.standalone. Downloads are unreliable there,
// so it opens the share sheet instead, where you can choose "Save to Files".
async function exportBackup() {
  const text = JSON.stringify(state, null, 2);
  const file = new File([text], `lift-log-${getToday()}.json`, { type: 'application/json' });
  const canShare = navigator.standalone && navigator.canShare && navigator.canShare({ files: [file] });
  if (!canShare) {
    downloadFile(file);
    return;
  }
  try {
    await navigator.share({ files: [file] });
  } catch (error) {
    const wasCancelled = error.name === 'AbortError';
    if (!wasCancelled) {
      showMessage('The backup could not be shared. Nothing was saved.');
    }
  }
}

async function importBackup(file) {
  if (file.size > MAX_BACKUP_BYTES) {
    showMessage('That file is too large to be a Lift log backup. Nothing was changed.');
    return;
  }
  const log = readLog(await file.text());
  if (!log) {
    showMessage('That file is not a Lift log backup. Nothing was changed.');
    return;
  }
  const undo = createUndo();
  state = log;
  saveState();
  renderPage();
  showMessage(`Backup loaded with ${log.sessions.length} sessions. It replaced your previous log.`, undo);
}

/* ---------- Start ---------- */

// Saves the app's files so it opens offline. Browsers only allow this on https or localhost.
function setUpOfflineUse() {
  if ('serviceWorker' in navigator && window.isSecureContext && location.protocol !== 'file:') {
    navigator.serviceWorker.register('service-worker.js')
      .catch(error => console.warn('The offline files could not be set up or checked for updates.', error));
  }
}

function setUpButtons() {
  getElement('previous-workout').addEventListener('click', () => {
    showWorkout(getPreviousWorkoutId(shownWorkoutId));
  });
  getElement('next-workout').addEventListener('click', () => {
    showWorkout(getNextWorkoutId(shownWorkoutId));
  });
  getElement('go-today').addEventListener('click', () => {
    showWorkout(getLatestWorkoutId(getToday()));
  });
  getElement('new-session').addEventListener('click', startNewSession);

  getElement('load-sample').addEventListener('click', loadSampleData);
  getElement('remove-sample').addEventListener('click', removeSampleData);

  getElement('export').addEventListener('click', exportBackup);
  getElement('import').addEventListener('click', () => getElement('import-file').click());
  getElement('import-file').addEventListener('change', event => {
    const file = event.target.files[0];
    if (file) importBackup(file);
    event.target.value = ''; // lets you pick the same file again
  });
}

// If the page stays open past midnight, move on to the new day when you come back to it.
let lastKnownToday = getToday();
function checkForNewDay() {
  const today = getToday();
  if (today === lastKnownToday) {
    return;
  }
  const wasOnToday = getWorkoutDate(shownWorkoutId) === lastKnownToday;
  lastKnownToday = today;
  showWorkout(wasOnToday ? getLatestWorkoutId(today) : shownWorkoutId);
}

// If the log changes in another tab, show that version here too.
function handleOtherTabSave(event) {
  if (event.key !== STORAGE_KEY || !event.newValue) {
    return;
  }
  const log = readLog(event.newValue);
  if (log) {
    state = log;
    renderPage();
  }
}

reportStorageProblem = showMessage;
loadState();
setUpSplitEditor();
setUpExerciseList();
setUpExercisePicker();
setUpSessionList();
setUpCharts();
setUpButtons();
setUpOfflineUse();
window.addEventListener('pointerdown', () => { isPointerDown = true; }, true);
window.addEventListener('pointerup', handlePointerUp);
window.addEventListener('pointercancel', handlePointerUp);
window.addEventListener('focus', checkForNewDay);
window.addEventListener('storage', handleOtherTabSave);

// The list is not needed to show your log, so the page does not wait for it.
loadCatalog(CATALOG_PATH).then(() => {
  updateNewLineReading();
  updateSplitReading();
  renderPicker();
});
showWorkout(getLatestWorkoutId(getToday()));
