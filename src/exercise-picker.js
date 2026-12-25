// The panel for finding exercises, making your own, and adding them to a training day.

let shownChoiceCount = CHOICES_PER_PAGE;
let editedExerciseId = null; // the custom exercise open in the form, or null for a new one

function isPickerOpen() {
  return !getElement('exercise-picker').hidden;
}

function openPicker() {
  getElement('exercise-picker').hidden = false;
  closeCustomForm();
  fillPickerOptions();
  getElement('picker-day').value = getWorkoutName(shownWorkoutId);
  renderPicker();
  getElement('picker-search').focus();
}

function closePicker() {
  getElement('exercise-picker').hidden = true;
}

/* ---------- Choices and filters ---------- */

function createOptionsHtml(values, emptyLabel) {
  const options = values.map(value => `<option value="${escapeHtml(value)}">${escapeHtml(value)}</option>`);
  return `<option value="">${emptyLabel}</option>${options.join('')}`;
}

// Replaces the options but keeps the current choice if it still exists.
function setOptions(id, values, emptyLabel) {
  const select = getElement(id);
  const previousValue = select.value;
  select.innerHTML = createOptionsHtml(values, emptyLabel);
  select.value = values.includes(previousValue) ? previousValue : '';
}

function fillPickerOptions() {
  const options = getFilterOptions(getAllChoices());
  setOptions('picker-muscle', options.muscles, 'any muscle');
  setOptions('picker-equipment', options.equipment, 'any equipment');
  setOptions('picker-type', options.types, 'any type');
  setOptions('picker-day', state.split.map(day => day.name), 'my exercises');
  setOptions('custom-muscle', options.muscles, 'not set');
  setOptions('custom-equipment', options.equipment, 'not set');
}

function findChoice(id) {
  return getAllChoices().find(choice => choice.id === id);
}

// Your version of a choice: custom exercises are already yours, built-in ones may not be.
function findMyVersion(choice) {
  return getExercise(choice.id) || findMyCopy(choice, state.exercises);
}

function createChoiceHtml(choice) {
  const dayName = getElement('picker-day').value;
  const day = getSplitDay(dayName);
  const myVersion = findMyVersion(choice);
  const isAdded = Boolean(myVersion) && (!day || day.exerciseIds.includes(myVersion.id));
  const isCustom = Boolean(getExercise(choice.id));
  const id = escapeHtml(choice.id);
  const details = [...(choice.primaryMuscles || []), choice.equipment].filter(detail => detail && detail !== 'none');

  return `
    <li>
      <p><b>${escapeHtml(choice.name)}</b> <span>${escapeHtml(details.join(', '))}</span></p>
      ${isCustom ? `<button data-edit="${id}" aria-label="Edit ${escapeHtml(choice.name)}">edit</button>` : ''}
      ${isAdded
        ? `<span>in ${escapeHtml(dayName || 'my exercises')}</span>`
        : `<button data-add="${id}" aria-label="Add ${escapeHtml(choice.name)}">add</button>`}
    </li>`;
}

function renderPicker() {
  if (!isPickerOpen()) {
    return;
  }
  fillPickerOptions();
  const choices = searchExercises(getAllChoices(), {
    text: getElement('picker-search').value,
    muscle: getElement('picker-muscle').value,
    equipment: getElement('picker-equipment').value,
    type: getElement('picker-type').value,
  });

  getElement('picker-results').innerHTML = choices
    .slice(0, shownChoiceCount)
    .map(createChoiceHtml)
    .join('');
  getElement('picker-more').hidden = choices.length <= shownChoiceCount;
  getElement('picker-count').textContent = choices.length === 1 ? '1 exercise' : `${choices.length} exercises`;
  getElement('picker-no-catalog').hidden = catalog.length > 0;
}

function handleFilterChange() {
  shownChoiceCount = CHOICES_PER_PAGE;
  renderPicker();
}

/* ---------- Adding ---------- */

// Adds an exercise to your list, and to the chosen training day if there is one.
function addToChosenDay(exercise) {
  if (!getExercise(exercise.id)) {
    state.exercises.push(exercise);
  }
  const day = getSplitDay(getElement('picker-day').value);
  if (day && !day.exerciseIds.includes(exercise.id)) {
    day.exerciseIds.push(exercise.id);
  }
  saveState();
  return day ? day.name : 'my exercises';
}

function addChoice(choiceId) {
  const choice = findChoice(choiceId);
  const undo = createUndo();
  const exercise = findMyVersion(choice) || createFromCatalog(choice);
  const placeName = addToChosenDay(exercise);
  renderPage();
  showMessage(`${exercise.name} added to ${placeName}.`, undo);
}

/* ---------- Your own exercises ---------- */

function openCustomForm(exercise) {
  const hasHistory = Boolean(exercise)
    && state.sessions.some(session => session.exerciseId === exercise.id);

  editedExerciseId = exercise ? exercise.id : null;
  getElement('custom-form').hidden = false;
  getElement('custom-name').value = exercise ? exercise.name : getElement('picker-search').value.trim();
  getElement('custom-tracking').value = exercise ? exercise.tracking : 'weight-reps';
  // Logged sets only make sense for the tracking type they were typed with.
  getElement('custom-tracking').disabled = hasHistory;
  getElement('custom-tracking-note').hidden = !hasHistory;
  getElement('custom-muscle').value = exercise && exercise.primaryMuscles ? exercise.primaryMuscles[0] || '' : '';
  getElement('custom-equipment').value = exercise ? exercise.equipment || '' : '';
  getElement('custom-error').textContent = '';
  getElement('custom-name').focus();
}

function closeCustomForm() {
  getElement('custom-form').hidden = true;
}

function editCustomExercise(exercise) {
  openPicker();
  openCustomForm(exercise);
  getElement('custom-form').scrollIntoView({ block: 'nearest' });
}

function saveCustomExercise() {
  const editedExercise = editedExerciseId ? getExercise(editedExerciseId) : null;
  const muscle = getElement('custom-muscle').value;
  const details = {
    name: getElement('custom-name').value.trim(),
    tracking: getElement('custom-tracking').value,
    primaryMuscles: muscle ? [muscle] : [],
    equipment: getElement('custom-equipment').value,
  };
  const error = getNameError(details.name, editedExercise);
  if (error) {
    getElement('custom-error').textContent = error;
    return;
  }

  const undo = createUndo();
  let message = `${details.name} saved.`;
  if (editedExercise) {
    Object.assign(editedExercise, details);
    saveState();
  } else {
    const placeName = addToChosenDay(createExercise(details));
    message = `${details.name} added to ${placeName}.`;
  }
  closeCustomForm();
  getElement('picker-search').value = '';
  renderPage();
  showMessage(message, undo);
}

/* ---------- Clicks and typing ---------- */

function setUpExercisePicker() {
  getElement('custom-tracking').innerHTML = Object.entries(TRACKING_TYPES)
    .map(([value, label]) => `<option value="${value}">${label}</option>`)
    .join('');
  getElement('custom-name').maxLength = LIMITS.nameLength;

  getElement('open-picker').addEventListener('click', openPicker);
  getElement('close-picker').addEventListener('click', closePicker);
  getElement('picker-search').addEventListener('input', handleFilterChange);
  for (const id of ['picker-muscle', 'picker-equipment', 'picker-type', 'picker-day']) {
    getElement(id).addEventListener('change', handleFilterChange);
  }
  getElement('picker-more').addEventListener('click', () => {
    shownChoiceCount += CHOICES_PER_PAGE;
    renderPicker();
  });
  getElement('picker-results').addEventListener('click', event => {
    const { add, edit } = event.target.dataset;
    if (add) addChoice(add);
    if (edit) openCustomForm(getExercise(edit));
  });

  getElement('make-custom').addEventListener('click', () => openCustomForm(null));
  getElement('cancel-custom').addEventListener('click', closeCustomForm);
  getElement('custom-form').addEventListener('submit', event => {
    event.preventDefault();
    saveCustomExercise();
  });
}
