// The training day buttons, and the box where you write your split.

/* ---------- Day buttons ---------- */

function renderWorkoutPicker() {
  const shownName = getWorkoutName(shownWorkoutId);
  const hasSplit = state.split.length > 0;

  const choices = hasSplit
    ? [...state.split.map(day => day.name), ''] // the empty name means "everything"
    : [];
  getElement('workout-days').innerHTML = choices.map(name => `
    <button data-workout="${escapeHtml(name)}" aria-pressed="${name === shownName}">${escapeHtml(name || 'everything')}</button>`).join('');
  getElement('edit-split').textContent = hasSplit ? 'edit split' : 'make your own split';

  getElement('workout-note').textContent = getWorkoutNote(shownName);
}

function getWorkoutNote(shownName) {
  const day = getSplitDay(shownName);
  if (day && getExercisesForWorkout(shownWorkoutId).length === 0) {
    return `${day.name} has no exercises yet. Add one below.`;
  }

  const name = formatWorkoutName(shownWorkoutId);
  if (getWorkoutDate(shownWorkoutId) !== getToday() && !hasSessionsIn(shownWorkoutId)) {
    return `Nothing logged on ${name}. New lines are saved to that day.`;
  }
  const isCurrent = compareWorkoutIds(shownWorkoutId, getLatestWorkoutId(getToday())) >= 0;
  if (!isCurrent) {
    return `Continuing ${name}. New lines are saved there.`;
  }
  if (day && state.workouts[shownWorkoutId] === undefined) {
    return `${day.name} is next in your split. Pick another day if you like.`;
  }
  return '';
}

function pickWorkout(name) {
  state.workouts[shownWorkoutId] = name;
  saveState();
  renderPage();
}

/* ---------- Split editor ---------- */

function openSplitEditor() {
  getElement('split-text').value = formatSplit(state.split);
  getElement('split-editor').hidden = false;
  updateSplitReading();
  getElement('split-text').focus();
}

function closeSplitEditor() {
  getElement('split-editor').hidden = true;
}

// Shows what the app understood, so a misspelled name is easy to spot.
function updateSplitReading() {
  const text = getElement('split-text').value;
  const reading = getElement('split-reading');
  const { days, newExercises, error } = parseSplit(text, state.exercises);
  getElement('split-templates').hidden = text.trim() !== '';
  reading.classList.toggle('has-error', Boolean(error));

  if (error) {
    reading.textContent = error;
    return;
  }
  if (days.length === 0) {
    reading.textContent = '';
    return;
  }
  const daysText = days.map(day => `${day.name} (${day.exerciseIds.length})`).join(', ');
  // Names that are not in the built-in list are shown apart, because they may be typing mistakes.
  const ownNames = newExercises
    .filter(exercise => !exercise.catalogId)
    .map(exercise => exercise.name)
    .join(', ');
  reading.textContent = `> ${daysText}${ownNames ? `. Not in the list, so created for you: ${ownNames}` : ''}`;
}

function handleSaveSplit() {
  const parsedSplit = parseSplit(getElement('split-text').value, state.exercises);
  if (parsedSplit.error) {
    updateSplitReading();
    return;
  }
  const undo = createUndo();
  applySplit(parsedSplit);
  closeSplitEditor();
  renderPage();
  showMessage('Split saved.', undo);
}

function setUpSplitEditor() {
  getElement('workout-days').addEventListener('click', event => {
    if (event.target.dataset.workout !== undefined) {
      pickWorkout(event.target.dataset.workout);
    }
  });

  getElement('split-templates').insertAdjacentHTML('beforeend', Object.keys(SPLIT_TEMPLATES)
    .map(name => `<button data-template="${name}">${name}</button>`)
    .join(''));
  getElement('split-templates').addEventListener('click', event => {
    const template = SPLIT_TEMPLATES[event.target.dataset.template];
    if (template) {
      getElement('split-text').value = template;
      updateSplitReading();
      getElement('split-text').focus();
    }
  });

  getElement('edit-split').addEventListener('click', openSplitEditor);
  getElement('split-text').addEventListener('input', updateSplitReading);
  getElement('save-split').addEventListener('click', handleSaveSplit);
  getElement('cancel-split').addEventListener('click', closeSplitEditor);
}
