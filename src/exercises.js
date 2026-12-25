/*
  Exercises: creating, renaming, removing, and their goals.

  An exercise looks like this:
    { id, name, tracking, equipment, unit, sets, minReps, maxReps, step, barWeight }
  tracking is explained in tracking.js. step is how much weight to add at a time.
  Copies of built-in exercises also have a catalogId. Your own can have primaryMuscles.
*/

function getExercise(id) {
  return state.exercises.find(exercise => exercise.id === id);
}

// details: { name, tracking, equipment }, plus catalogId or primaryMuscles if known.
function createExercise(details) {
  return {
    id: createId(),
    ...DEFAULT_GOAL,
    ...DEFAULT_EQUIPMENT[state.unit],
    unit: state.unit,
    ...details,
  };
}

function createFromCatalog({ id, name, tracking, equipment }) {
  return createExercise({ name, tracking, equipment, catalogId: id });
}

// For a typed name that is not in the built-in list.
function createExerciseFromName(name, entryText) {
  const tracking = guessTracking(name, entryText);
  return createExercise({
    name: name[0].toUpperCase() + name.slice(1),
    tracking,
    equipment: guessEquipment(name, tracking),
  });
}

// Returns an error message, or '' if the name can be used.
// Pass the exercise being renamed, so it does not clash with itself.
function getNameError(name, renamedExercise = null) {
  if (!name) {
    return 'Enter a name.';
  }
  const isTaken = state.exercises.some(
    other => other !== renamedExercise && other.name.toLowerCase() === name.toLowerCase(),
  );
  return isTaken ? 'You already have an exercise with that name.' : '';
}

// Changes the name. Returns an error message, or '' if it worked.
function renameExercise(exercise, text) {
  const newName = text.trim();
  const error = getNameError(newName, exercise);
  if (!error) {
    exercise.name = newName;
  }
  return error;
}

// Removes the exercise, its history, and its place in the split.
function removeExercise(exercise) {
  state.exercises = state.exercises.filter(other => other !== exercise);
  state.sessions = state.sessions.filter(session => session.exerciseId !== exercise.id);
  for (const day of state.split) {
    day.exerciseIds = day.exerciseIds.filter(id => id !== exercise.id);
  }
}

/* ---------- Goals ---------- */

function formatGoal(exercise) {
  const { sets, minReps, maxReps, step, unit } = exercise;
  const range = maxReps > minReps ? `${minReps}-${maxReps}` : minReps;
  return `${sets}x${range} +${step}${unit}`;
}

// Reads a goal like "3x8-12 +5lb". Returns null if it does not make sense.
function parseGoal(text) {
  const pattern = /^(\d+)\s*[x×]\s*(\d+)(?:\s*-\s*(\d+))?(?:\s*\+?\s*(\d+(?:\.\d+)?)\s*(lb|kg)?s?)?$/;
  const match = text.trim().toLowerCase().match(pattern);
  if (!match) {
    return null;
  }

  const goal = {
    sets: Number(match[1]),
    minReps: Number(match[2]),
    maxReps: Number(match[3] || match[2]),
    step: match[4] ? Number(match[4]) : null,
    unit: match[5] || null,
  };
  const isValid = isNumberBetween(goal.sets, 1, LIMITS.sets)
    && isNumberBetween(goal.minReps, 1, LIMITS.reps)
    && isNumberBetween(goal.maxReps, goal.minReps, LIMITS.reps)
    && (goal.step === null || isNumberBetween(goal.step, LIMITS.minStep, LIMITS.maxStep));
  return isValid ? goal : null;
}

// Changes the goal. Returns an error message, or '' if it worked.
function changeGoal(exercise, text) {
  const goal = parseGoal(text);
  if (!goal) {
    return 'Write a goal like 3x8-12 +5lb.';
  }
  if (goal.unit) changeExerciseUnit(exercise, goal.unit);
  if (goal.step) exercise.step = goal.step;
  exercise.sets = goal.sets;
  exercise.minReps = goal.minReps;
  exercise.maxReps = goal.maxReps;
  exercise.hasCustomGoal = true;
  return '';
}

/* ---------- Units ---------- */

// Steps and bars that exist in real gyms, so 2.5 kg becomes 5 lb and not 5.5 lb.
const KG_TO_LB = { 1: 2.5, 2.5: 5, 5: 10, 15: 35, 20: 45 };
const LB_TO_KG = { 2.5: 1, 5: 2.5, 10: 5, 35: 15, 45: 20 };

function changeExerciseUnit(exercise, newUnit) {
  if (exercise.unit === newUnit) {
    return;
  }
  const table = newUnit === 'lb' ? KG_TO_LB : LB_TO_KG;
  const change = value => table[value] || convertWeight(value, exercise.unit, newUnit);

  exercise.step = Math.min(LIMITS.maxStep, Math.max(LIMITS.minStep, change(exercise.step)));
  exercise.barWeight = Math.min(LIMITS.barWeight, change(exercise.barWeight));
  exercise.unit = newUnit;
}
