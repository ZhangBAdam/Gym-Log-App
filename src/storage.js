/*
  Loads and saves the log in the browser's localStorage.
  Only this file uses localStorage, so another kind of storage could replace it later.

  The "state" object holds everything:
    unit       unit for new exercises ('lb' or 'kg')
    exercises  the list of exercises and their goals, explained in exercises.js
    sessions   every logged line: which exercise, which day, and the sets
    drafts     lines that are typed but not finished yet
    split      your training days, explained in splits.js
    workouts   which training day was picked for each workout
*/

let state = createNewLog();

// app.js replaces this, so problems show up on the page.
let reportStorageProblem = message => console.error(message);

function createStarterExercise(id, catalogId, name, tracking, equipment, minReps, maxReps, step) {
  return {
    id,
    catalogId,
    name,
    tracking,
    equipment,
    sets: DEFAULT_GOAL.sets,
    minReps,
    maxReps,
    step,
    barWeight: DEFAULT_EQUIPMENT.lb.barWeight,
    unit: 'lb',
  };
}

function createNewLog() {
  return {
    unit: 'lb',
    exercises: [
      createStarterExercise('squat', 'back-squat', 'Back squat', 'weight-reps', 'barbell', 5, 8, 5),
      createStarterExercise('bench', 'bench-press', 'Bench press', 'weight-reps', 'barbell', 5, 8, 5),
      createStarterExercise('deadlift', 'deadlift', 'Deadlift', 'weight-reps', 'barbell', 4, 6, 10),
      createStarterExercise('press', 'overhead-press', 'Overhead press', 'weight-reps', 'barbell', 5, 8, 5),
      createStarterExercise('curl', 'dumbbell-curl', 'Dumbbell curl', 'weight-reps', 'dumbbell', 8, 12, 5),
      createStarterExercise('pullup', 'pull-up', 'Pull-up', 'bodyweight-reps', 'bodyweight', 5, 10, 5),
    ],
    sessions: [],
    drafts: {},
    split: [],
    workouts: {},
  };
}

/* ---------- Checking data ---------- */
// Backups can be edited or damaged, so check them before using them.

function isText(value) {
  return typeof value === 'string' && value !== '';
}

function isUnit(value) {
  return value === 'lb' || value === 'kg';
}

// Also rejects dates that do not exist, such as 2026-02-31.
function isDate(value) {
  return typeof value === 'string'
    && /^\d{4}-\d\d-\d\d$/.test(value)
    && dateToText(textToDate(value)) === value;
}

function isWorkoutId(value) {
  return typeof value === 'string'
    && /^\d{4}-\d\d-\d\d(-\d+)?$/.test(value)
    && isDate(getWorkoutDate(value));
}

// For drafts and workouts, which store one piece of text under each key.
function isTextByKey(value, isValidKey) {
  return Boolean(value)
    && typeof value === 'object'
    && !Array.isArray(value)
    && Object.entries(value).every(([key, text]) => isValidKey(key) && typeof text === 'string');
}

function isValidExercise(exercise) {
  return Boolean(exercise)
    && isText(exercise.id)
    && isText(exercise.name)
    && Object.keys(TRACKING_TYPES).includes(exercise.tracking)
    && typeof exercise.equipment === 'string'
    && (exercise.primaryMuscles === undefined
      || (Array.isArray(exercise.primaryMuscles) && exercise.primaryMuscles.every(isText)))
    && isUnit(exercise.unit)
    && isNumberBetween(exercise.sets, 1, LIMITS.sets)
    && isNumberBetween(exercise.minReps, 1, LIMITS.reps)
    && isNumberBetween(exercise.maxReps, exercise.minReps, LIMITS.reps)
    && isNumberBetween(exercise.step, LIMITS.minStep, LIMITS.maxStep)
    && isNumberBetween(exercise.barWeight, 0, LIMITS.barWeight);
}

// For values that a set may leave out.
function isMissingOrBetween(value, min, max) {
  return value === undefined || isNumberBetween(value, min, max);
}

function isValidCardioSet(set) {
  const hasTimeOrDistance = set.duration !== undefined || set.distance !== undefined;
  return hasTimeOrDistance
    && isMissingOrBetween(set.duration, 1, LIMITS.seconds)
    && isMissingOrBetween(set.distance, 0.01, LIMITS.distance)
    && (set.distance === undefined || ['km', 'mi', 'm'].includes(set.distanceUnit))
    && isMissingOrBetween(set.speed, 0.1, LIMITS.speed)
    && (set.speed === undefined || ['km/h', 'mi/h'].includes(set.speedUnit))
    && isMissingOrBetween(set.incline, 0, LIMITS.incline)
    && isMissingOrBetween(set.resistance, 0, LIMITS.resistance);
}

function isValidSet(set, tracking) {
  if (!set) {
    return false;
  }
  if (tracking === 'cardio') {
    return isValidCardioSet(set);
  }
  if (tracking === 'duration') {
    return isNumberBetween(set.duration, 1, LIMITS.seconds)
      && isMissingOrBetween(set.weight, 0, LIMITS.weight);
  }
  const lowestWeight = tracking === 'bodyweight-reps' ? -LIMITS.helpWeight : 0;
  return isNumberBetween(set.weight, lowestWeight, LIMITS.weight)
    && isNumberBetween(set.reps, 1, LIMITS.reps);
}

function isValidSession(session, exercises) {
  const exercise = session && exercises.find(other => other.id === session.exerciseId);
  return Boolean(exercise)
    && isText(session.id)
    && isDate(session.date)
    && isWorkoutId(session.workoutId)
    && getWorkoutDate(session.workoutId) === session.date
    && isUnit(session.unit)
    && (session.feeling === null || FEELINGS.includes(session.feeling))
    && (session.text === undefined || isText(session.text))
    && Array.isArray(session.sets)
    && session.sets.length > 0
    && session.sets.every(set => isValidSet(set, exercise.tracking));
}

function isValidSplitDay(day, exerciseIds) {
  return Boolean(day)
    && isText(day.name)
    && Array.isArray(day.exerciseIds)
    && day.exerciseIds.every(id => exerciseIds.includes(id));
}

function isValidLog(log) {
  if (!log || !isUnit(log.unit)) return false;
  if (!Array.isArray(log.exercises) || !Array.isArray(log.sessions)) return false;
  if (!log.exercises.every(isValidExercise)) return false;

  const exerciseIds = log.exercises.map(exercise => exercise.id);
  return log.sessions.every(session => isValidSession(session, log.exercises))
    && Array.isArray(log.split)
    && log.split.every(day => isValidSplitDay(day, exerciseIds))
    && isTextByKey(log.workouts, isWorkoutId)
    && isTextByKey(log.drafts, key => isWorkoutId(key.split('|')[0]));
}

// The first version of the app used shorter field names. This renames them.
function convertOldLog(log) {
  return {
    unit: log.unit,
    drafts: {},
    exercises: log.exercises.map(old => ({
      id: old.id,
      name: old.name,
      kind: old.kind,
      sets: old.sets,
      minReps: old.lo,
      maxReps: old.hi,
      step: old.inc,
      barWeight: old.bar,
      unit: log.unit,
    })),
    sessions: log.sessions.map(old => ({
      id: old.id,
      exerciseId: old.ex,
      date: old.date,
      unit: old.unit,
      feeling: null,
      isSample: Boolean(old.sample),
      sets: old.sets.map(set => ({ weight: set.w, reps: set.r })),
    })),
  };
}

// Before tracking types, an exercise had a kind: 'barbell', 'weight' or 'bodyweight'.
function addTrackingType({ kind, ...exercise }) {
  if (kind === undefined) {
    return exercise;
  }
  const isBodyweight = kind === 'bodyweight';
  return {
    ...exercise,
    tracking: isBodyweight ? 'bodyweight-reps' : 'weight-reps',
    equipment: kind === 'weight' ? 'other' : kind,
  };
}

// Turns saved or imported text into a log. Returns null if it cannot be used.
function readLog(text) {
  try {
    let log = JSON.parse(text);
    const isOldLog = log.exercises.some(exercise => exercise.lo !== undefined);
    if (isOldLog) {
      log = convertOldLog(log);
    }
    // Logs saved before splits existed do not have these parts yet.
    log = { drafts: {}, split: [], workouts: {}, ...log };
    // Older logs had one workout per day, so the date is its id.
    log.sessions = log.sessions.map(session => ({ workoutId: session.date, ...session }));
    log.exercises = log.exercises.map(addTrackingType);
    return isValidLog(log) ? log : null;
  } catch {
    return null;
  }
}

/* ---------- Loading and saving ---------- */

function loadState() {
  const savedText = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(OLD_STORAGE_KEY);
  if (!savedText) {
    return;
  }

  const savedLog = readLog(savedText);
  if (savedLog) {
    state = savedLog;
  } else {
    // Keep a copy, because the next save would replace the unreadable log.
    localStorage.setItem(`${STORAGE_KEY}-unreadable`, savedText);
    reportStorageProblem('Your saved log could not be read, so a new one was started. The old data is still in this browser.');
  }
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    reportStorageProblem('This browser would not save the change. Export a backup now.');
  }
}
