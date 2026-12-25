/*
  Sessions: what was logged, and when.

  A workout is one visit to the gym, and you can have several on one day. Its id is the
  date, plus a number from the second one on: "2026-12-24", then "2026-12-24-2".
  The page calls a workout a "session".

  state.sessions holds one entry per exercise in a workout:
    { id, exerciseId, workoutId, date, unit, sets: [{ weight, reps }], feeling, text }
*/

/* ---------- Workout ids ---------- */

function createWorkoutId(date, number) {
  return number === 1 ? date : `${date}-${number}`;
}

function getWorkoutDate(workoutId) {
  return workoutId.slice(0, 10);
}

function getWorkoutNumber(workoutId) {
  return Number(workoutId.slice(11)) || 1;
}

// For sorting, oldest first. Numbers are compared as numbers, so session 10 comes after 9.
function compareWorkoutIds(a, b) {
  return getWorkoutDate(a).localeCompare(getWorkoutDate(b))
    || getWorkoutNumber(a) - getWorkoutNumber(b);
}

/* ---------- Finding workouts ---------- */

function hasSessionsIn(workoutId) {
  return state.sessions.some(session => session.workoutId === workoutId);
}

// Every workout with something logged, newest first.
function getLoggedWorkoutIds() {
  const ids = state.sessions.map(session => session.workoutId);
  return [...new Set(ids)].sort(compareWorkoutIds).reverse();
}

// Unfinished lines and a picked training day count too, so a reload does not hide them.
function getWorkoutIdsOn(date) {
  const draftIds = Object.keys(state.drafts)
    .filter(key => state.drafts[key].trim() !== '')
    .map(key => key.split('|')[0]);
  const ids = [...getLoggedWorkoutIds(), ...Object.keys(state.workouts), ...draftIds];
  return [...new Set(ids)]
    .filter(id => getWorkoutDate(id) === date)
    .sort(compareWorkoutIds);
}

function getLatestWorkoutId(date) {
  const ids = getWorkoutIdsOn(date);
  return ids.length > 0 ? ids[ids.length - 1] : date;
}

// The first workout on this date with nothing logged, so empty ones do not pile up.
function getEmptyWorkoutId(date) {
  let number = 1;
  while (hasSessionsIn(createWorkoutId(date, number))) {
    number += 1;
  }
  return createWorkoutId(date, number);
}

function getPreviousWorkoutId(workoutId) {
  const date = getWorkoutDate(workoutId);
  const earlierIds = getWorkoutIdsOn(date).filter(id => compareWorkoutIds(id, workoutId) < 0);
  return earlierIds.length > 0
    ? earlierIds[earlierIds.length - 1]
    : getLatestWorkoutId(addDays(date, -1));
}

// Returns null when there is nothing later to show.
function getNextWorkoutId(workoutId) {
  const date = getWorkoutDate(workoutId);
  const laterId = getWorkoutIdsOn(date).find(id => compareWorkoutIds(id, workoutId) > 0);
  if (laterId) {
    return laterId;
  }
  return date < getToday() ? addDays(date, 1) : null;
}

// "Dec 24", or "Dec 24, session 2" when there are several that day.
function formatWorkoutName(workoutId) {
  const date = getWorkoutDate(workoutId);
  const dateText = date === getToday() ? 'Today' : formatShortDate(date);
  const isOnlyOne = getWorkoutNumber(workoutId) === 1 && getWorkoutIdsOn(date).length <= 1;
  return isOnlyOne ? dateText : `${dateText}, session ${getWorkoutNumber(workoutId)}`;
}

/* ---------- Finding logged exercises ---------- */

function getSession(exerciseId, workoutId) {
  return state.sessions.find(
    session => session.exerciseId === exerciseId && session.workoutId === workoutId,
  );
}

// All sessions for one exercise, oldest first, converted to the exercise's unit.
function getSessions(exercise) {
  return state.sessions
    .filter(session => session.exerciseId === exercise.id)
    .sort((a, b) => compareWorkoutIds(a.workoutId, b.workoutId))
    .map(session => ({
      ...session,
      sets: session.sets.map(set => (set.weight === undefined ? set : {
        ...set,
        weight: convertWeight(set.weight, session.unit, exercise.unit),
      })),
    }));
}

function getEarlierSessions(exercise, workoutId) {
  return getSessions(exercise)
    .filter(session => compareWorkoutIds(session.workoutId, workoutId) < 0);
}

// The line as it was typed, or a rebuilt one for sessions without saved text.
function getSessionText(session) {
  if (session.text) {
    return session.text;
  }
  const { tracking } = getExercise(session.exerciseId);
  const setsText = formatTrackedSets(tracking, session.sets, session.unit);
  return session.feeling ? `${setsText} ${session.feeling}` : setsText;
}

/* ---------- Reading a line ---------- */

function parseForExercise(text, exercise, workoutId) {
  const earlier = tracksReps(exercise) ? getEarlierSessions(exercise, workoutId) : [];
  const lastSession = earlier[earlier.length - 1];
  return parseTrackedEntry(text, {
    tracking: exercise.tracking,
    unit: exercise.unit,
    lastWeight: lastSession ? getHeaviestWeight(lastSession.sets) : null,
  });
}

// Explains a line in words: "20 lb, 3 sets of 8, felt hard".
function describeEntry(entry, tracking) {
  let text = describeSets(tracking, entry.sets, entry.unit);
  if (entry.feeling) text += `, felt ${entry.feeling}`;
  if (entry.note) text += `, note: ${entry.note}`;
  if (entry.usedLastWeight) text += ' (same weight as last time)';
  return text;
}

function suggestReps(exercise, sessions) {
  const lastSession = sessions[sessions.length - 1];
  const suggestion = suggestNext(exercise, sessions);

  // A weight converted from the other unit needs rounding to a real step.
  if (lastSession.unit !== exercise.unit) {
    suggestion.weight = roundWeight(Math.round(suggestion.weight / exercise.step) * exercise.step);
  }
  const sets = suggestion.reps.map(reps => ({ weight: suggestion.weight, reps }));
  return { type: suggestion.type, weight: suggestion.weight, sets };
}

function getSuggestion(exercise, workoutId) {
  const earlier = getEarlierSessions(exercise, workoutId);
  if (earlier.length === 0) {
    return null;
  }
  const lastSession = earlier[earlier.length - 1];

  let suggestion;
  if (exercise.tracking === 'cardio') {
    suggestion = suggestMoreCardio(lastSession);
  } else if (exercise.tracking === 'duration') {
    suggestion = suggestLongerHold(lastSession);
  } else {
    suggestion = suggestReps(exercise, earlier);
  }
  return {
    weight: suggestion.weight,
    text: formatTrackedSets(exercise.tracking, suggestion.sets, exercise.unit),
    reason: getSuggestionReason(exercise, suggestion, lastSession.feeling),
  };
}

/* ---------- Saving a line ---------- */

function getDraftKey(exerciseId, workoutId) {
  return `${workoutId}|${exerciseId}`;
}

// The first session sets the goal: 3x8 becomes "3 sets of 8 to 11".
function setGoalFromSession(exercise, sets) {
  const workingSets = getWorkingSets(sets, LIMITS.sets);
  exercise.sets = workingSets.length;
  exercise.minReps = Math.min(...workingSets.map(set => set.reps));
  exercise.maxReps = Math.min(LIMITS.reps, exercise.minReps + DEFAULT_REP_RANGE);
}

// The typed unit also becomes the default for exercises with no sessions yet.
function useTypedUnit(exercise, unit) {
  changeExerciseUnit(exercise, unit);
  state.unit = unit;
  for (const other of state.exercises) {
    const hasSessions = state.sessions.some(session => session.exerciseId === other.id);
    if (!hasSessions) {
      changeExerciseUnit(other, unit);
    }
  }
}

// If the weight was filled in from last time, write it out in the saved text.
function getTextToSave(typedText, entry) {
  if (!entry.usedLastWeight) {
    return typedText.trim();
  }
  return [formatSets(entry.sets, entry.unit), entry.feeling, entry.note]
    .filter(part => part)
    .join(' ');
}

// Saves a line in one workout. Returns true if it is a new best.
function saveEntry(exercise, typedText, entry, workoutId) {
  // Remember which training day this workout belongs to.
  if (state.workouts[workoutId] === undefined) {
    state.workouts[workoutId] = getWorkoutName(workoutId);
  }
  // Without a weight, the unit was not typed, so it says nothing about what you prefer.
  if (entry.sets.some(set => set.weight)) {
    useTypedUnit(exercise, entry.unit);
  }

  const hasOtherSessions = state.sessions.some(
    session => session.exerciseId === exercise.id && session.workoutId !== workoutId,
  );
  if (tracksReps(exercise) && !hasOtherSessions && !exercise.hasCustomGoal) {
    setGoalFromSession(exercise, entry.sets);
  }

  let session = getSession(exercise.id, workoutId);
  if (!session) {
    session = {
      id: createId(),
      exerciseId: exercise.id,
      workoutId,
      date: getWorkoutDate(workoutId),
    };
    state.sessions.push(session);
  }
  session.unit = entry.unit;
  session.sets = entry.sets;
  session.feeling = entry.feeling;
  session.text = getTextToSave(typedText, entry);
  session.isSample = false;

  delete state.drafts[getDraftKey(exercise.id, workoutId)];
  saveState();

  return isNewBest(exercise, getSessions(exercise), session);
}

// Removes a line and returns to an empty one.
function removeSession(session) {
  state.sessions = state.sessions.filter(other => other !== session);
  saveState();
}
