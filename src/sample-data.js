// Makes eight weeks of made-up sessions, so you can see the graphs before logging.

const SAMPLE_START_WEIGHTS = {
  squat: { lb: 175, kg: 80 },
  bench: { lb: 135, kg: 60 },
  deadlift: { lb: 225, kg: 100 },
  press: { lb: 85, kg: 37.5 },
  curl: { lb: 25, kg: 12 },
  pullup: { lb: 0, kg: 0 },
};

function createSampleSessions(exercise) {
  const sessions = [];
  let weight = SAMPLE_START_WEIGHTS[exercise.id][exercise.unit];
  let reps = exercise.minReps;

  for (let i = 0; i < 16; i++) {
    const isBadDay = i % 5 === 3;
    const isTopOfRange = reps >= exercise.maxReps;

    let feeling = 'good';
    if (reps === exercise.minReps) feeling = 'easy';
    if (isTopOfRange) feeling = 'hard';
    if (isBadDay) feeling = 'max';

    const sets = [];
    for (let setNumber = 1; setNumber <= exercise.sets; setNumber++) {
      let setReps = reps;
      if (isBadDay) setReps -= 1;
      if (setNumber === exercise.sets && !isTopOfRange) setReps -= 1;
      sets.push({ weight, reps: Math.max(1, setReps) });
    }

    const date = addDays(getToday(), Math.floor(i * 3.5) - 56);
    sessions.push({
      id: createId(),
      exerciseId: exercise.id,
      workoutId: createWorkoutId(date, 1),
      date,
      unit: exercise.unit,
      feeling,
      sets,
      isSample: true,
    });

    if (isBadDay) continue;
    if (isTopOfRange) {
      weight = roundWeight(weight + exercise.step);
      reps = exercise.minReps;
    } else {
      reps += 1;
    }
  }
  return sessions;
}

function addSampleData() {
  for (const exercise of state.exercises) {
    if (SAMPLE_START_WEIGHTS[exercise.id]) {
      state.sessions.push(...createSampleSessions(exercise));
    }
  }
}
