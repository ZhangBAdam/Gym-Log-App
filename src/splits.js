/*
  Workout splits: your own training days, such as Push, Pull and Legs.

  state.split     the days in order: [{ name: 'Push', exerciseIds: ['bench', ...] }]
  state.workouts  which day each workout was, by workout id: { '2026-12-24': 'Push' }
                  An empty name means "everything".

  You write a split as text:

    # Push
    - Bench press
    - Overhead press 3x5-8

    # Pull
    - Pull-up
*/

const SPLIT_TEMPLATES = {
  'push pull legs': `# Push
- Bench press
- Overhead press
- Triceps pushdown

# Pull
- Deadlift
- Pull-up
- Dumbbell curl

# Legs
- Back squat
- Leg press
- Calf raise`,

  'upper lower': `# Upper
- Bench press
- Pull-up
- Overhead press
- Dumbbell curl

# Lower
- Back squat
- Deadlift
- Calf raise`,

  'full body': `# Day A
- Back squat
- Bench press
- Pull-up

# Day B
- Deadlift
- Overhead press
- Dumbbell curl`,
};

/* ---------- Reading and writing split text ---------- */

// "# Push" and "Push:" are both day names. Returns null for other lines.
function readDayName(line) {
  const match = line.match(/^#+\s*(.*)$/) || line.match(/^([^-*•].*):$/);
  return match ? match[1].trim() : null;
}

// Splits "- Bench press 3x5-8" into a name and an optional goal.
function readSplitExercise(line, exercises) {
  const fullName = line.replace(/^[\s*•-]+/, '').trim();
  const isExactName = exercises.some(
    exercise => exercise.name.toLowerCase() === fullName.toLowerCase(),
  );
  if (isExactName) {
    return { name: fullName, goalText: '' };
  }
  const { name, entry } = splitNameFromLine(line);
  return { name, goalText: entry };
}

/*
  Turns split text into days. Returns { days, newExercises, goals }, or { error }.
  Nothing is saved here, so it can also be used to preview the text while typing.
*/
function parseSplit(text, exercises) {
  const days = [];
  const newExercises = [];
  const goals = [];

  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;

    const dayName = readDayName(line);
    if (dayName !== null) {
      if (!dayName) return { error: 'Give the day a name, like # Push.' };
      if (dayName.length > LIMITS.nameLength) return { error: `Keep day names under ${LIMITS.nameLength} characters.` };
      const isRepeated = days.some(day => day.name.toLowerCase() === dayName.toLowerCase());
      if (isRepeated) return { error: `You have two days called ${dayName}.` };
      days.push({ name: dayName, exerciseIds: [] });
      continue;
    }

    const knownExercises = [...exercises, ...newExercises];
    const { name, goalText } = readSplitExercise(line, knownExercises);
    if (!name) return { error: `“${line}” needs an exercise name.` };
    if (name.length > LIMITS.nameLength) return { error: `Keep exercise names under ${LIMITS.nameLength} characters.` };
    if (days.length === 0) return { error: 'Start with a day name, like # Push.' };
    if (goalText && !parseGoal(goalText)) {
      return { error: `Write the goal for ${name} like 3x8-12 +5lb, or leave it out.` };
    }

    const { exercise, isNew } = findOrCreateExercise(name, '', knownExercises);
    if (isNew) {
      newExercises.push(exercise);
    }
    if (goalText && !tracksReps(exercise)) {
      return { error: `${exercise.name} tracks ${TRACKING_TYPES[exercise.tracking]}, so leave out the goal.` };
    }
    if (goalText) {
      goals.push({ exerciseId: exercise.id, text: goalText });
    }

    const currentDay = days[days.length - 1];
    if (!currentDay.exerciseIds.includes(exercise.id)) {
      currentDay.exerciseIds.push(exercise.id);
    }
  }

  return { days, newExercises, goals };
}

// The opposite of parseSplit: turns the saved split back into text.
function formatSplit(split) {
  return split.map(day => {
    const lines = day.exerciseIds.map(id => `- ${getExercise(id).name}`);
    return [`# ${day.name}`, ...lines].join('\n');
  }).join('\n\n');
}

/* ---------- Which day is it? ---------- */

function getSplitDay(name) {
  return state.split.find(day => day.name === name);
}

// The day that follows the last one you trained. After the last day it starts again.
function getNextDayName(workoutId) {
  if (state.split.length === 0) {
    return '';
  }
  const trainedIds = Object.keys(state.workouts)
    .filter(other => compareWorkoutIds(other, workoutId) < 0
      && getSplitDay(state.workouts[other])
      && hasSessionsIn(other))
    .sort(compareWorkoutIds);
  if (trainedIds.length === 0) {
    return state.split[0].name;
  }
  const lastName = state.workouts[trainedIds[trainedIds.length - 1]];
  const lastIndex = state.split.findIndex(day => day.name === lastName);
  return state.split[(lastIndex + 1) % state.split.length].name;
}

// The training day picked for a workout, or the next one in the split if none was picked yet.
function getWorkoutName(workoutId) {
  const pickedName = state.workouts[workoutId];
  if (pickedName !== undefined) {
    return getSplitDay(pickedName) ? pickedName : '';
  }
  return hasSessionsIn(workoutId) ? '' : getNextDayName(workoutId);
}

// The day's exercises, plus anything else with a line in that workout.
function getExercisesForWorkout(workoutId) {
  const day = getSplitDay(getWorkoutName(workoutId));
  if (!day) {
    return state.exercises;
  }
  const extras = state.exercises.filter(exercise => {
    const hasLine = getSession(exercise.id, workoutId)
      || state.drafts[getDraftKey(exercise.id, workoutId)];
    return hasLine && !day.exerciseIds.includes(exercise.id);
  });
  return [...day.exerciseIds.map(getExercise), ...extras];
}

/* ---------- Changing the split ---------- */

// When a day is renamed, past sessions should follow the new name.
function renameWorkouts(oldSplit, newSplit) {
  if (oldSplit.length !== newSplit.length) {
    return;
  }
  oldSplit.forEach((oldDay, index) => {
    const newName = newSplit[index].name;
    const wasRemoved = !newSplit.some(day => day.name === oldDay.name);
    const isNew = !oldSplit.some(day => day.name === newName);
    if (!wasRemoved || !isNew) {
      return;
    }
    for (const workoutId of Object.keys(state.workouts)) {
      if (state.workouts[workoutId] === oldDay.name) {
        state.workouts[workoutId] = newName;
      }
    }
  });
}

// Saves a split that parseSplit has already read without errors.
function applySplit({ days, newExercises, goals }) {
  state.exercises.push(...newExercises);
  for (const goal of goals) {
    changeGoal(getExercise(goal.exerciseId), goal.text);
  }
  renameWorkouts(state.split, days);
  state.split = days;
  saveState();
}

// Adds an exercise to a training day, or takes it out if it is already there.
// Returns true if it was added.
function toggleExerciseInDay(exercise, day) {
  const wasInDay = day.exerciseIds.includes(exercise.id);
  if (wasInDay) {
    day.exerciseIds = day.exerciseIds.filter(id => id !== exercise.id);
  } else {
    day.exerciseIds.push(exercise.id);
  }
  saveState();
  return !wasInDay;
}
