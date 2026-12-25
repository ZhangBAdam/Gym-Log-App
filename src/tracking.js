/*
  Tracking types: what is measured for an exercise.

    weight-reps       { weight, reps }
    bodyweight-reps   { weight, reps }: 0 is bodyweight, above 0 is added weight,
                      and below 0 is help from a band or machine
    duration          { duration, weight? } with the duration in seconds
    cardio            { duration?, distance?, distanceUnit?, speed?, speedUnit?,
                        incline?, resistance? }

  This file is the one place that picks the right parser, text and graph for each type.
*/

const TRACKING_TYPES = {
  'weight-reps': 'weight and reps',
  'bodyweight-reps': 'bodyweight reps',
  duration: 'time held',
  cardio: 'time and distance',
};

const KILOMETERS_PER_UNIT = { km: 1, mi: 1.609344, m: 0.001 };

function tracksReps(exercise) {
  return exercise.tracking === 'weight-reps' || exercise.tracking === 'bodyweight-reps';
}

function getExampleEntry(exercise) {
  const examples = {
    'weight-reps': `20${exercise.unit} 3x8`,
    'bodyweight-reps': '3x8',
    duration: '3x45s',
    cardio: exercise.unit === 'lb' ? '20min 2mi' : '20min 3km',
  };
  return examples[exercise.tracking];
}

/* ---------- Reading ---------- */

// "assisted 30lb 3x8" and "-30lb 3x8" are saved with a weight of -30.
function parseBodyweightEntry(text, options) {
  const isAssisted = /\bassist(?:ed|ance)?\b/i.test(text) || /^\s*-\d/.test(text);
  if (!isAssisted) {
    return parseEntry(text, { ...options, isBodyweight: true });
  }

  const textWithoutHelpWord = text.replace(/\bassist(?:ed|ance)?\b/gi, ' ').replace(/^\s*-/, '');
  const isUsingHelp = options.lastWeight !== null && options.lastWeight < 0;
  const entry = parseEntry(textWithoutHelpWord, {
    ...options,
    isBodyweight: false,
    lastWeight: isUsingHelp ? -options.lastWeight : null,
  });
  if (entry.isEmpty) {
    return { error: 'Add the help weight and reps, like assisted 30lb 3x8.' };
  }
  if (entry.sets && getHeaviestWeight(entry.sets) > LIMITS.helpWeight) {
    return { error: `Help should be ${LIMITS.helpWeight} or less.` };
  }
  if (entry.sets) {
    entry.sets = entry.sets.map(({ weight, reps }) => ({ weight: weight === 0 ? 0 : -weight, reps }));
  }
  return entry;
}

function parseWeightEntry(text, options) {
  const looksLikeTimeOrDistance = /\d\s*(?:s|secs?|seconds?|mins?|minutes?|km|mi|miles?|m)(?![a-z])/i.test(text);
  if (looksLikeTimeOrDistance) {
    return { error: 'This exercise tracks weight and reps, like 20lb 3x8.' };
  }
  return parseEntry(text, { ...options, isBodyweight: false });
}

// Reads a line for any exercise. options: { tracking, unit, lastWeight }.
function parseTrackedEntry(text, options) {
  if (!text.trim()) {
    return { isEmpty: true };
  }
  switch (options.tracking) {
    case 'cardio': return parseCardioEntry(text, options);
    case 'duration': return parseDurationEntry(text, options);
    case 'bodyweight-reps': return parseBodyweightEntry(text, options);
    default: return parseWeightEntry(text, options);
  }
}

/* ---------- Writing ---------- */

// 45 -> "45s", 1200 -> "20min", 90 -> "1:30". The parser can read all of these.
function formatDuration(totalSeconds) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const twoDigits = number => String(number).padStart(2, '0');

  if (hours > 0) return `${hours}:${twoDigits(minutes)}:${twoDigits(seconds)}`;
  if (minutes === 0) return `${seconds}s`;
  if (seconds === 0) return `${minutes}min`;
  return `${minutes}:${twoDigits(seconds)}`;
}

function formatHolds(sets, unit) {
  const times = sets.map(set => formatDuration(set.duration));
  const timesText = allEqual(times) ? `${times.length}x${times[0]}` : times.join(', ');
  const { weight } = sets[0];
  return weight ? `${weight}${unit} ${timesText}` : timesText;
}

function getCardioParts(set) {
  const parts = [];
  if (set.duration !== undefined) parts.push(formatDuration(set.duration));
  if (set.distance !== undefined) parts.push(`${set.distance}${set.distanceUnit}`);
  if (set.speed !== undefined) parts.push(`${set.speed}${set.speedUnit}`);
  if (set.incline !== undefined) parts.push(`incline ${set.incline}`);
  if (set.resistance !== undefined) parts.push(`resistance ${set.resistance}`);
  return parts;
}

// Short text that can be typed back in.
function formatTrackedSets(tracking, sets, unit) {
  if (tracking === 'cardio') {
    const text = getCardioParts(sets[0]).join(' ');
    return sets.length > 1 ? `${sets.length}x${text}` : text;
  }
  if (tracking === 'duration') {
    return formatHolds(sets, unit);
  }
  return formatSets(sets, unit);
}

function describeWeight(weight, unit) {
  if (weight === 0) return 'bodyweight';
  if (weight < 0) return `${formatNumber(-weight)} ${unit} of help`;
  return `${formatNumber(weight)} ${unit}`;
}

// The same sets in words: "20 lb, 3 sets of 8".
function describeSets(tracking, sets, unit) {
  const setCountText = count => `${count} ${count === 1 ? 'set' : 'sets'}`;

  if (tracking === 'cardio') {
    const text = getCardioParts(sets[0]).join(', ');
    return sets.length > 1 ? `${sets.length} intervals of ${text}` : text;
  }
  if (tracking === 'duration') {
    const times = sets.map(set => formatDuration(set.duration));
    const weightText = sets[0].weight ? `${formatNumber(sets[0].weight)} ${unit}, ` : '';
    return `${weightText}${setCountText(sets.length)} of ${allEqual(times) ? times[0] : times.join(', ')}`;
  }
  return groupByWeight(sets).map(({ weight, reps }) => {
    const repsText = allEqual(reps) ? reps[0] : reps.join(', ');
    return `${describeWeight(weight, unit)}, ${setCountText(reps.length)} of ${repsText}`;
  }).join('; ');
}

/* ---------- Measuring progress ---------- */
/*
  A measure is one number per session, used by the graphs and for finding new bests:
    label          what the number means
    getValue       gets the number from a session's sets, or null if it is not there
    format         writes the number with its unit
    formatTick     a shorter version for the axis
    wholeNumbers   true if the axis should not show fractions
*/

function getTotalSeconds(sets) {
  if (sets.some(set => set.duration === undefined)) {
    return null;
  }
  return sets.reduce((total, set) => total + set.duration, 0);
}

// Uses the typed distance, or works it out from speed and time.
function getTotalKilometers(sets) {
  let total = 0;
  for (const set of sets) {
    if (set.distance !== undefined) {
      total += set.distance * KILOMETERS_PER_UNIT[set.distanceUnit];
    } else if (set.speed !== undefined && set.duration !== undefined) {
      const speedInKilometers = set.speedUnit === 'mi/h' ? set.speed * KILOMETERS_PER_UNIT.mi : set.speed;
      total += speedInKilometers * (set.duration / 3600);
    } else {
      return null;
    }
  }
  return total;
}

function getKilometersPerHour(sets) {
  const kilometers = getTotalKilometers(sets);
  const seconds = getTotalSeconds(sets);
  return kilometers === null || seconds === null ? null : kilometers / (seconds / 3600);
}

function createUnitMeasure(label, unit, getValue) {
  return {
    label,
    getValue: sets => {
      const value = getValue(sets);
      return value === null ? null : roundWeight(value);
    },
    format: value => `${formatNumber(value)} ${unit}`,
    formatTick: formatNumber,
    wholeNumbers: unit === 'reps',
  };
}

function getCardioMeasure(sessions) {
  const distances = sessions
    .map(session => getTotalKilometers(session.sets))
    .filter(distance => distance !== null);

  // If most sessions have no distance, compare time instead.
  if (distances.length * 2 < sessions.length || distances.length === 0) {
    return createUnitMeasure('total time', 'min', sets => {
      const seconds = getTotalSeconds(sets);
      return seconds === null ? null : seconds / 60;
    });
  }

  const usesMiles = sessions.some(session => session.sets.some(
    set => set.distanceUnit === 'mi' || set.speedUnit === 'mi/h',
  ));
  const unit = usesMiles ? 'mi' : 'km';
  const toUnit = kilometers => (kilometers === null ? null : kilometers / KILOMETERS_PER_UNIT[unit]);

  // Repeating the same distance, such as a weekly 5k: getting faster is the progress.
  const isSameDistance = distances.length > 1
    && distances.every(distance => Math.abs(distance - distances[0]) < 0.01);
  const allHaveSpeed = sessions.every(session => getKilometersPerHour(session.sets) !== null);
  if (isSameDistance && allHaveSpeed) {
    return createUnitMeasure('average speed', `${unit}/h`, sets => toUnit(getKilometersPerHour(sets)));
  }
  return createUnitMeasure('total distance', unit, sets => toUnit(getTotalKilometers(sets)));
}

function getMeasure(exercise, sessions) {
  if (exercise.tracking === 'cardio') {
    return getCardioMeasure(sessions);
  }
  if (exercise.tracking === 'duration') {
    return {
      label: 'longest hold',
      getValue: sets => Math.max(...sets.map(set => set.duration)),
      format: formatDuration,
      formatTick: formatDuration,
      wholeNumbers: true,
    };
  }
  if (exercise.tracking === 'weight-reps') {
    return createUnitMeasure('estimated 1-rep max', exercise.unit,
      sets => Math.round(getBestOneRepMax(sets) * 10) / 10);
  }

  const heaviestWeights = sessions.map(session => getHeaviestWeight(session.sets));
  if (heaviestWeights.some(weight => weight < 0)) {
    return createUnitMeasure('added weight, below 0 is help', exercise.unit, getHeaviestWeight);
  }
  if (heaviestWeights.some(weight => weight > 0)) {
    return createUnitMeasure('added weight', exercise.unit, getHeaviestWeight);
  }
  return createUnitMeasure('best set', 'reps', sets => Math.max(...sets.map(set => set.reps)));
}

// Compares a session with the ones before it. sessions are sorted oldest first.
function isNewBest(exercise, sessions, session) {
  const measure = getMeasure(exercise, sessions);
  const index = sessions.findIndex(other => other.id === session.id);
  const earlierValues = sessions.slice(0, index)
    .map(earlier => measure.getValue(earlier.sets))
    .filter(value => value !== null);
  const value = measure.getValue(sessions[index].sets);
  return value !== null && earlierValues.length > 0 && value > Math.max(...earlierValues);
}

/* ---------- Guessing ---------- */

// For a new exercise that is not in the built-in list, such as "sled drag 40m".
function guessTracking(name, entryText) {
  const text = entryText.toLowerCase();
  const hasDistance = /\d\s*(?:km|k|mi|miles?|m|meters?|metres?|mph|kph)(?![a-z])/.test(text);
  const hasMinutes = /\d\s*(?:mins?|minutes?|hours?|h)(?![a-z])/.test(text);
  const hasSeconds = /\d\s*(?:s|secs?|seconds?)(?![a-z])|\d:\d\d/.test(text);
  const hasSets = /\dx|\d\s*x/.test(text);

  if (hasDistance || (hasMinutes && !hasSets)) return 'cardio';
  if (hasSeconds || hasMinutes) return 'duration';

  const isBodyweightName = /pull.?up|chin.?up|push.?up|press.?up|\bdips?\b|sit.?up|bodyweight/i.test(name);
  const saysBodyweight = /\b(?:bw|bodyweight|assisted)\b/.test(text);
  return isBodyweightName || saysBodyweight ? 'bodyweight-reps' : 'weight-reps';
}

// Only "barbell" changes anything: the page then shows which plates to load.
function guessEquipment(name, tracking) {
  if (tracking !== 'weight-reps') {
    return tracking === 'cardio' ? 'none' : 'bodyweight';
  }
  const text = name.toLowerCase();
  if (/dumbbell|\bdb\b/.test(text)) return 'dumbbell';
  if (/machine|smith/.test(text)) return 'machine';
  if (/cable/.test(text)) return 'cable';
  if (/kettlebell|\bkb\b/.test(text)) return 'kettlebell';
  if (/barbell|squat|deadlift|bench press|overhead press/.test(text)) return 'barbell';
  return 'other';
}
