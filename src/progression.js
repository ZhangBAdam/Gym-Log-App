// The training rules: what to lift next, and the numbers shown on the graphs.
// Nothing here touches the page, so the tests can check it directly.

const POUNDS_PER_KILOGRAM = 2.2046226218;

const PLATE_SIZES = {
  kg: [25, 20, 15, 10, 5, 2.5, 1.25],
  lb: [45, 35, 25, 10, 5, 2.5],
};

function convertWeight(weight, fromUnit, toUnit) {
  if (fromUnit === toUnit) {
    return weight;
  }
  const converted = fromUnit === 'kg'
    ? weight * POUNDS_PER_KILOGRAM
    : weight / POUNDS_PER_KILOGRAM;
  return Math.round(converted * 10) / 10;
}

// Estimates the most you could lift once, using the Epley formula.
function estimateOneRepMax(weight, reps) {
  if (reps === 1) {
    return weight;
  }
  return weight * (1 + reps / 30);
}

function getHeaviestWeight(sets) {
  return Math.max(...sets.map(set => set.weight));
}

function getBestOneRepMax(sets) {
  return Math.max(...sets.map(set => estimateOneRepMax(set.weight, set.reps)));
}

// Only sets at the heaviest weight count, so warm-up sets are ignored.
function getWorkingSets(sets, setCount) {
  const heaviest = getHeaviestWeight(sets);
  return sets.filter(set => set.weight === heaviest).slice(0, setCount);
}

// True when every planned set reached the top of the rep range.
function reachedTopOfRange(exercise, session) {
  const workingSets = getWorkingSets(session.sets, exercise.sets);
  return workingSets.length >= exercise.sets
    && workingSets.every(set => set.reps >= exercise.maxReps);
}

// True when the last three sessions at this weight all fell below the rep range.
function isStalled(exercise, sessions, weight) {
  const lastThree = sessions.slice(-3);
  return lastThree.length === 3 && lastThree.every(session => {
    const workingSets = getWorkingSets(session.sets, exercise.sets);
    return getHeaviestWeight(session.sets) === weight
      && workingSets.some(set => set.reps < exercise.minReps);
  });
}

// About 10% lighter, rounded down to a step you can load.
function getLighterWeight(exercise, weight) {
  if (weight < 0) {
    return roundWeight(weight - exercise.step); // a step more help
  }
  const steps = Math.floor((weight * 0.9) / exercise.step + 1e-9);
  const lowest = exercise.equipment === 'barbell' ? exercise.barWeight : 0;
  return Math.max(lowest, roundWeight(steps * exercise.step));
}

/*
  Suggests the next session using "double progression":
    1. Do more reps until every set reaches the top of the range.
    2. Then add weight and start again from the bottom of the range.
  How the last session felt speeds this up (easy) or slows it down (max).

  sessions must be sorted oldest first, and there must be at least one.
*/
function suggestNext(exercise, sessions) {
  const lastSession = sessions[sessions.length - 1];
  const previousSession = sessions[sessions.length - 2];
  const weight = getHeaviestWeight(lastSession.sets);
  const feeling = lastSession.feeling;
  const repeatReps = reps => Array(exercise.sets).fill(reps);

  if (reachedTopOfRange(exercise, lastSession)) {
    // After a max effort, repeat the weight once. Never twice, or you'd get stuck.
    const alreadyRepeated = previousSession
      && getHeaviestWeight(previousSession.sets) === weight
      && reachedTopOfRange(exercise, previousSession);
    if (feeling === 'max' && !alreadyRepeated) {
      return { type: 'repeat', weight, reps: repeatReps(exercise.maxReps) };
    }

    const increase = feeling === 'easy' ? exercise.step * 2 : exercise.step;
    const heavierWeight = roundWeight(weight + increase);
    // Going from help to added weight, stop at plain bodyweight first.
    const passesBodyweight = weight < 0 && heavierWeight > 0;
    return {
      type: 'add-weight',
      weight: passesBodyweight ? 0 : heavierWeight,
      reps: repeatReps(exercise.minReps),
    };
  }

  if (isStalled(exercise, sessions, weight)) {
    const lighterWeight = getLighterWeight(exercise, weight);
    if (lighterWeight < weight) {
      return { type: 'reduce-weight', weight: lighterWeight, reps: repeatReps(exercise.minReps) };
    }
  }

  let extraReps = 1;
  if (feeling === 'easy') extraReps = 2;
  if (feeling === 'max') extraReps = 0;

  const workingSets = getWorkingSets(lastSession.sets, exercise.sets);
  const reps = repeatReps(exercise.minReps).map((minReps, index) => {
    const set = workingSets[index];
    if (!set) {
      return minReps; // This set was not done last time.
    }
    return Math.max(minReps, Math.min(exercise.maxReps, set.reps + extraReps));
  });

  const finishedAllSets = workingSets.length >= exercise.sets;
  return { type: finishedAllSets ? 'add-reps' : 'finish-sets', weight, reps };
}

// How many steps to add next time, based on how it felt.
function getStepCount(feeling) {
  if (feeling === 'easy') return 2;
  if (feeling === 'max') return 0;
  return 1;
}

// Holds: the same sets, a few seconds longer.
function suggestLongerHold(lastSession) {
  const extraSeconds = getStepCount(lastSession.feeling) * HOLD_STEP_SECONDS;
  return {
    type: 'longer-hold',
    sets: lastSession.sets.map(set => ({ ...set, duration: set.duration + extraSeconds })),
  };
}

function lengthenCardioSet(set, stepCount) {
  const longerSet = { ...set };
  let growth = 1 + stepCount * CARDIO_STEP;

  if (set.duration !== undefined) {
    const extraSeconds = Math.max(5, Math.round((set.duration * CARDIO_STEP) / 5) * 5) * stepCount;
    longerSet.duration = set.duration + extraSeconds;
    growth = longerSet.duration / set.duration; // grow the distance equally, to keep the pace
  }
  if (set.distance !== undefined) {
    const smallestStep = set.distanceUnit === 'm' ? 10 : 0.1;
    const newDistance = Math.round((set.distance * growth) / smallestStep) * smallestStep;
    longerSet.distance = stepCount === 0 ? set.distance : roundWeight(newDistance);
  }
  return longerSet;
}

// Cardio: about 5% longer or further. Speed, incline and resistance stay the same.
function suggestMoreCardio(lastSession) {
  const stepCount = getStepCount(lastSession.feeling);
  return {
    type: 'more-cardio',
    sets: lastSession.sets.map(set => lengthenCardioSet(set, stepCount)),
  };
}

// Works out the plates for one side of the bar.
// "missing" is any weight that standard plates cannot make up.
function getPlatesPerSide(totalWeight, barWeight, unit) {
  let remaining = Math.max(0, (totalWeight - barWeight) / 2);
  const plates = [];

  for (const size of PLATE_SIZES[unit]) {
    while (remaining >= size) {
      plates.push(size);
      remaining = roundWeight(remaining - size);
    }
  }
  return { plates, missing: roundWeight(remaining * 2) };
}

// Explains a suggestion in a few words.
function getSuggestionReason(exercise, suggestion, feeling) {
  switch (suggestion.type) {
    case 'longer-hold':
    case 'more-cardio':
      if (feeling === 'easy') return 'it felt easy, so take a bigger step';
      if (feeling === 'max') return 'that took max effort, so match it before doing more';
      return suggestion.type === 'longer-hold' ? 'hold each set a little longer' : 'go a little longer at the same pace';
    case 'add-weight':
      if (suggestion.weight <= 0) return `you hit ${exercise.maxReps} on every set, so use less help`;
      return feeling === 'easy'
        ? `you hit ${exercise.maxReps} on every set and it felt easy, so take a double jump`
        : `you hit ${exercise.maxReps} on every set, so add weight`;
    case 'repeat':
      return 'that took max effort, so do it once more before adding weight';
    case 'reduce-weight':
      if (suggestion.weight < 0) return `three sessions under ${exercise.minReps} reps, so use a little more help`;
      return `three sessions under ${exercise.minReps} reps, so drop about 10% and rebuild`;
    case 'finish-sets':
      return `finish all ${exercise.sets} sets before adding weight`;
    default:
      if (feeling === 'easy') return 'it felt easy, so go for two more reps a set';
      if (feeling === 'max') return 'that took max effort, so match it before adding reps';
      return `add a rep where you can, up to ${exercise.maxReps}`;
  }
}
