// The history of past sessions. Open one to see what you did, or continue it.

let shownSessionCount = SESSIONS_PER_PAGE;

function createSessionHtml(workoutId, isOpen) {
  const name = formatWorkoutName(workoutId);
  const dayName = state.workouts[workoutId];
  const exercises = state.exercises.filter(exercise => getSession(exercise.id, workoutId));
  const exerciseNames = exercises.map(exercise => exercise.name).join(', ');
  const lines = exercises.map(exercise => {
    const text = getSessionText(getSession(exercise.id, workoutId));
    return `<li>- ${escapeHtml(exercise.name)}: <b>${escapeHtml(text)}</b></li>`;
  }).join('');

  const action = workoutId === shownWorkoutId
    ? '<span>open above</span>'
    : `<button data-workout-id="${workoutId}" aria-label="Continue ${name}">continue</button>`;

  return `
    <li>
      <details data-id="${workoutId}" ${isOpen ? 'open' : ''}>
        <summary>
          <b>${name}</b>
          ${dayName ? `<mark>${escapeHtml(dayName)}</mark>` : ''}
          <span>${escapeHtml(exerciseNames)}</span>
        </summary>
        <ul>${lines}</ul>
      </details>
      ${action}
    </li>`;
}

function renderSessionList() {
  // Remember which sessions are open, because the HTML is replaced below.
  const openIds = [...document.querySelectorAll('#sessions details[open]')]
    .map(details => details.dataset.id);

  const workoutIds = getLoggedWorkoutIds();
  getElement('sessions-section').hidden = workoutIds.length === 0;
  getElement('sessions').innerHTML = workoutIds
    .slice(0, shownSessionCount)
    .map(workoutId => createSessionHtml(workoutId, openIds.includes(workoutId)))
    .join('');
  getElement('more-sessions').hidden = workoutIds.length <= shownSessionCount;
}

function setUpSessionList() {
  getElement('sessions').addEventListener('click', event => {
    const workoutId = event.target.dataset.workoutId;
    if (workoutId) {
      showWorkout(workoutId);
      window.scrollTo(0, 0);
    }
  });
  getElement('more-sessions').addEventListener('click', () => {
    shownSessionCount += SESSIONS_PER_PAGE;
    renderSessionList();
  });
}
