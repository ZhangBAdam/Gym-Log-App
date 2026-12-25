// The list you type in: one line per exercise, plus a line for adding another.

let shownWorkoutId = getToday();   // app.js picks the right one once the log is loaded
let openExerciseId = null;   // the exercise whose details are open
let isRenderingList = false;

/* ---------- Drawing the list ---------- */

function getRow(exerciseId) {
  return document.querySelector(`#list li[data-id="${CSS.escape(exerciseId)}"]`);
}

function createRowHtml(exercise) {
  const session = getSession(exercise.id, shownWorkoutId);
  const draft = state.drafts[getDraftKey(exercise.id, shownWorkoutId)];
  const savedText = session ? getSessionText(session) : '';
  const text = draft === undefined ? savedText : draft;

  const id = escapeHtml(exercise.id);
  const name = escapeHtml(exercise.name);
  const feelingButtons = FEELINGS
    .map(feeling => `<button data-action="feeling" data-feeling="${feeling}">${feeling}</button>`)
    .join('');

  return `
    <li data-id="${id}">
      <div class="line">
        <span>-</span>
        <button class="name" data-action="details" title="Goal, name and plates">${name}</button>
        <input class="entry" id="entry-${id}" value="${escapeHtml(text)}" autocomplete="off"
          autocapitalize="off" spellcheck="false" enterkeyhint="next"
          aria-label="${name}" aria-describedby="reading-${id}">
      </div>
      <p class="reading" id="reading-${id}"></p>
      <div class="feelings" role="group" aria-label="How ${name} felt">felt: ${feelingButtons}</div>
      <button class="add-to-day" data-action="toggle-day"></button>
      <div class="details">
        <p class="plates"></p>
        <label ${tracksReps(exercise) ? '' : 'hidden'}>goal: <input class="goal" id="goal-${id}" value="${formatGoal(exercise)}"></label>
        <label>name: <input class="rename" id="name-${id}" value="${name}" maxlength="${LIMITS.nameLength}"></label>
        <p class="details-error"></p>
        <div class="buttons">
          <button class="remove-from-day" data-action="toggle-day"></button>
          ${isCustomExercise(exercise) ? '<button data-action="edit">edit exercise</button>' : ''}
          <button data-action="delete">delete exercise</button>
        </div>
      </div>
    </li>`;
}

function renderList() {
  isRenderingList = true;
  getElement('list').innerHTML = getExercisesForWorkout(shownWorkoutId).map(createRowHtml).join('');
  isRenderingList = false;
  updateAllRows();
}

function updateAllRows() {
  for (const row of getElement('list').children) {
    updateRow(row.dataset.id);
  }
}

// Updates everything around the input, but not the input itself, so typing is never interrupted.
function updateRow(exerciseId, isNewBest = false) {
  const exercise = getExercise(exerciseId);
  const row = getRow(exerciseId);
  const input = row.querySelector('.entry');
  const entry = parseForExercise(input.value, exercise, shownWorkoutId);
  const suggestion = getSuggestion(exercise, shownWorkoutId);

  updateReading(row, exercise, entry, suggestion, isNewBest);

  row.querySelector('.feelings').hidden = !entry.sets;
  for (const button of row.querySelectorAll('[data-feeling]')) {
    button.setAttribute('aria-pressed', button.dataset.feeling === entry.feeling);
  }

  updateDayButtons(row, exerciseId);

  const isOpen = openExerciseId === exerciseId;
  row.querySelector('.name').setAttribute('aria-expanded', isOpen);
  row.querySelector('.details').hidden = !isOpen;
  row.querySelector('.plates').textContent = getPlatesText(exercise, entry, suggestion);
  const goalInput = row.querySelector('.goal');
  if (goalInput !== document.activeElement) {
    goalInput.value = formatGoal(exercise);
  }
}

// Exercises from outside the training day can be added to it, and the others removed.
function updateDayButtons(row, exerciseId) {
  const day = getSplitDay(getWorkoutName(shownWorkoutId));
  const isInDay = Boolean(day) && day.exerciseIds.includes(exerciseId);
  const addButton = row.querySelector('.add-to-day');
  const removeButton = row.querySelector('.remove-from-day');
  addButton.hidden = !day || isInDay;
  removeButton.hidden = !isInDay;
  if (day) {
    addButton.textContent = `add to ${day.name}`;
    removeButton.textContent = `remove from ${day.name}`;
  }
}

// The line under each exercise: a suggestion, a mistake, or what the app understood.
function updateReading(row, exercise, entry, suggestion, isNewBest) {
  const input = row.querySelector('.entry');
  const reading = row.querySelector('.reading');
  reading.className = 'reading';

  if (entry.isEmpty) {
    input.placeholder = suggestion ? suggestion.text : getExampleEntry(exercise);
    reading.innerHTML = suggestion
      ? `&gt; next: <mark>${escapeHtml(suggestion.text)}</mark> ${escapeHtml(suggestion.reason)}
         <button data-action="use" data-text="${escapeHtml(suggestion.text)}">use this</button>`
      : '';
    return;
  }

  if (entry.error) {
    reading.classList.add('has-error');
    reading.textContent = entry.error;
    return;
  }

  const session = getSession(exercise.id, shownWorkoutId);
  const isSaved = session && input.value.trim() === getSessionText(session);
  reading.classList.toggle('is-saved', Boolean(isSaved));
  reading.textContent = `${isSaved ? '[x]' : '>'} ${describeEntry(entry, exercise.tracking)}`;
  if (isSaved && isNewBest) {
    reading.textContent += ' (new best)';
  }
}

function getPlatesText(exercise, entry, suggestion) {
  if (exercise.equipment !== 'barbell' || !tracksReps(exercise) || (!entry.sets && !suggestion)) {
    return '';
  }
  const unit = entry.sets ? entry.unit : exercise.unit;
  const weight = entry.sets ? getHeaviestWeight(entry.sets) : suggestion.weight;
  const standardBar = DEFAULT_EQUIPMENT[unit].barWeight;
  const barWeight = unit === exercise.unit ? exercise.barWeight : standardBar;

  if (weight < barWeight) {
    return `lighter than the ${barWeight} ${unit} bar`;
  }
  const { plates, missing } = getPlatesPerSide(weight, barWeight, unit);
  const platesText = plates.length > 0 ? plates.join(' + ') : 'none';
  const missingText = missing > 0 ? `, ${missing} ${unit} short` : '';
  return `plates each side: ${platesText} (${barWeight} ${unit} bar)${missingText}`;
}

/* ---------- Finishing a line ---------- */

// Called when you press Enter or leave a line. Returns false if it has a mistake.
function finishLine(exerciseId) {
  const exercise = getExercise(exerciseId);
  const input = getRow(exerciseId).querySelector('.entry');
  const session = getSession(exerciseId, shownWorkoutId);
  const entry = parseForExercise(input.value, exercise, shownWorkoutId);

  if (entry.error) {
    return false;
  }
  if (entry.isEmpty) {
    if (session) {
      // Remove the empty draft first, so undo brings back the saved line.
      delete state.drafts[getDraftKey(exerciseId, shownWorkoutId)];
      const undo = createUndo();
      removeSession(session);
      updateRow(exerciseId);
      renderProgress();
      showMessage(`${exercise.name} cleared from ${formatWorkoutName(shownWorkoutId)}.`, undo);
    }
    return true;
  }

  const isUnchanged = session && input.value.trim() === getSessionText(session);
  if (isUnchanged) {
    return true;
  }

  const isNewBest = saveEntry(exercise, input.value, entry, shownWorkoutId);
  input.value = getSession(exerciseId, shownWorkoutId).text;
  updateAllRows();
  updateRow(exerciseId, isNewBest);
  renderProgress();
  return true;
}

function deleteExercise(exercise) {
  const undo = createUndo();
  removeExercise(exercise);
  openExerciseId = null;
  saveState();
  renderPage();
  showMessage(`${exercise.name} and its history deleted.`, undo);
}

function moveInOrOutOfDay(exercise) {
  const day = getSplitDay(getWorkoutName(shownWorkoutId));
  const undo = createUndo();
  const wasAdded = toggleExerciseInDay(exercise, day);
  renderPage();
  showMessage(`${exercise.name} ${wasAdded ? 'added to' : 'removed from'} ${day.name}.`, undo);
}

function showNewName(exercise) {
  const row = getRow(exercise.id);
  row.querySelector('.name').textContent = exercise.name;
  row.querySelector('.entry').setAttribute('aria-label', exercise.name);
}

/* ---------- Adding another exercise ---------- */

// "assisted pull-up 30lb 3x8" means the same as "pull-up assisted 30lb 3x8".
function moveHelpWord({ name, entry }) {
  const nameWithoutHelp = name.replace(/^assisted\s+/i, '');
  const isOwnName = Boolean(findByExactName(name, state.exercises));
  if (!entry || nameWithoutHelp === name || isOwnName) {
    return { name, entry };
  }
  return { name: nameWithoutHelp, entry: `assisted ${entry}` };
}

// Reads the bottom line, such as "lat pulldown 50lb 3x10".
function readNewLine() {
  const { name, entry: entryText } = moveHelpWord(splitNameFromLine(getElement('new-line').value));
  if (!name) return { error: 'Start with the exercise name, like lat pulldown 50lb 3x10.' };
  if (name.length > LIMITS.nameLength) return { error: `Keep the name under ${LIMITS.nameLength} characters.` };

  const { exercise, isNew } = findOrCreateExercise(name, entryText, state.exercises);
  const entry = parseForExercise(entryText, exercise, shownWorkoutId);
  return { exercise, isNew, entry, entryText, error: entry.error };
}

function updateNewLineReading() {
  const reading = getElement('new-line-reading');
  reading.className = 'reading';
  reading.textContent = '';
  if (!getElement('new-line').value.trim()) {
    return;
  }

  const { exercise, isNew, entry, error } = readNewLine();
  if (error) {
    reading.classList.add('has-error');
    reading.textContent = error;
    return;
  }
  const isUnknownName = isNew && !exercise.catalogId;
  const nameText = isUnknownName ? `new exercise “${exercise.name}”` : exercise.name;
  reading.textContent = entry.isEmpty ? `> ${nameText}` : `> ${nameText}: ${describeEntry(entry, exercise.tracking)}`;
}

function finishNewLine() {
  const input = getElement('new-line');
  if (!input.value.trim()) {
    return;
  }
  const { exercise, isNew, entry, entryText, error } = readNewLine();
  if (error) {
    return;
  }

  input.value = '';
  const day = getSplitDay(getWorkoutName(shownWorkoutId));
  const isInList = Boolean(getRow(exercise.id));
  if (entry.isEmpty && isInList) {
    updateNewLineReading();
    getRow(exercise.id).querySelector('.entry').focus();
    return;
  }

  const undo = createUndo();
  const isReplacing = Boolean(getSession(exercise.id, shownWorkoutId));
  if (isNew) state.exercises.push(exercise);
  if (entry.isEmpty) {
    // A name without sets adds the exercise to the shown training day.
    if (day) day.exerciseIds.push(exercise.id);
    saveState();
  } else {
    saveEntry(exercise, entryText, entry, shownWorkoutId);
  }
  renderPage();
  input.focus();

  let message = `${exercise.name} logged.`;
  if (entry.isEmpty) message = `${exercise.name} added${day ? ` to ${day.name}` : ''}.`;
  if (isReplacing) message = `Replaced ${exercise.name} in ${formatWorkoutName(shownWorkoutId)}.`;
  showMessage(message, undo);
}

/* ---------- Clicks and typing ---------- */

function handleListClick(event) {
  const button = event.target.closest('button');
  if (!button) {
    return;
  }
  const row = button.closest('li');
  const exercise = getExercise(row.dataset.id);
  const input = row.querySelector('.entry');

  switch (button.dataset.action) {
    case 'details':
      openExerciseId = openExerciseId === exercise.id ? null : exercise.id;
      updateAllRows();
      break;
    case 'use':
      input.value = button.dataset.text;
      handleListInput({ target: input });
      input.focus();
      break;
    case 'feeling': {
      const isSelected = button.getAttribute('aria-pressed') === 'true';
      input.value = replaceFeeling(input.value, isSelected ? null : button.dataset.feeling);
      finishLine(exercise.id);
      break;
    }
    case 'toggle-day':
      moveInOrOutOfDay(exercise);
      break;
    case 'edit':
      editCustomExercise(exercise);
      break;
    case 'delete':
      deleteExercise(exercise);
      break;
  }
}

// Saves unfinished text as a draft while typing, so a reload does not lose it.
function handleListInput(event) {
  if (!event.target.matches('.entry')) {
    return;
  }
  const exerciseId = event.target.closest('li').dataset.id;
  state.drafts[getDraftKey(exerciseId, shownWorkoutId)] = event.target.value;
  saveState();
  updateRow(exerciseId);
}

function handleListChange(event) {
  const row = event.target.closest('li');
  const exercise = getExercise(row.dataset.id);
  let error;

  if (event.target.matches('.goal')) {
    error = changeGoal(exercise, event.target.value);
  } else if (event.target.matches('.rename')) {
    error = renameExercise(exercise, event.target.value);
    showNewName(exercise);
  } else {
    return;
  }

  row.querySelector('.details-error').textContent = error;
  if (!error) {
    saveState();
    updateRow(exercise.id);
    renderProgress();
  }
}

function handleListKeydown(event) {
  if (event.key !== 'Enter' || !event.target.matches('input')) {
    return;
  }
  if (!event.target.matches('.entry')) {
    event.target.blur();
    return;
  }

  const exerciseId = event.target.closest('li').dataset.id;
  if (finishLine(exerciseId)) {
    const inputs = [...document.querySelectorAll('.entry')];
    const nextInput = inputs[inputs.indexOf(event.target) + 1] || getElement('new-line');
    nextInput.focus();
  }
}

function setUpExerciseList() {
  const list = getElement('list');
  list.addEventListener('click', handleListClick);
  list.addEventListener('input', handleListInput);
  list.addEventListener('change', handleListChange);
  list.addEventListener('keydown', handleListKeydown);
  list.addEventListener('focusout', event => {
    if (event.target.matches('.entry') && !isRenderingList) {
      finishLine(event.target.closest('li').dataset.id);
    }
  });

  const newLine = getElement('new-line');
  newLine.addEventListener('input', updateNewLineReading);
  newLine.addEventListener('keydown', event => {
    if (event.key === 'Enter') finishNewLine();
  });
}
