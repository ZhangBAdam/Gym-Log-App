// Tests for typed lines, suggestions, splits, sessions and saved logs.

/* ---------- Suggesting the next session ---------- */

const squat = { sets: 3, minReps: 5, maxReps: 8, step: 2.5, barWeight: 20, tracking: 'weight-reps', equipment: 'barbell' };
const pullUp = { ...squat, tracking: 'bodyweight-reps', equipment: 'bodyweight' };

function session(weight, repsList, feeling = null) {
  return { sets: repsList.map(reps => ({ weight, reps })), feeling };
}

function checkSuggestion(name, sessions, expected, exercise = squat) {
  const { type, weight, reps } = suggestNext(exercise, sessions);
  check(name, [type, weight, reps], expected);
}

checkSuggestion('top of the range adds weight', [session(80, [8, 8, 8])], ['add-weight', 82.5, [5, 5, 5]]);
checkSuggestion('inside the range adds a rep', [session(80, [8, 7, 6])], ['add-reps', 80, [8, 8, 7]]);
checkSuggestion('missing sets come first', [session(80, [8, 8])], ['finish-sets', 80, [8, 8, 5]]);
checkSuggestion('bodyweight exercises add weight too', [session(0, [8, 8, 8])], ['add-weight', 2.5, [5, 5, 5]], pullUp);

const withWarmUp = { sets: [{ weight: 40, reps: 5 }, ...session(80, [8, 8, 8]).sets], feeling: null };
checkSuggestion('warm-up sets are ignored', [withWarmUp], ['add-weight', 82.5, [5, 5, 5]]);

const missedOnce = session(100, [5, 4, 4]);
checkSuggestion('two misses keep the weight', [missedOnce, missedOnce], ['add-reps', 100, [6, 5, 5]]);
checkSuggestion('three misses drop 10%', [missedOnce, missedOnce, missedOnce], ['reduce-weight', 90, [5, 5, 5]]);
checkSuggestion('misses at another weight do not count', [session(97.5, [4, 4, 4]), missedOnce, missedOnce], ['add-reps', 100, [6, 5, 5]]);
const missedBar = session(20, [4, 4, 4]);
checkSuggestion('never goes below the bar', [missedBar, missedBar, missedBar], ['add-reps', 20, [5, 5, 5]]);

checkSuggestion('easy at the top doubles the jump', [session(80, [8, 8, 8], 'easy')], ['add-weight', 85, [5, 5, 5]]);
checkSuggestion('easy inside the range adds two reps', [session(80, [5, 5, 5], 'easy')], ['add-reps', 80, [7, 7, 7]]);
checkSuggestion('hard at the top still adds weight', [session(80, [8, 8, 8], 'hard')], ['add-weight', 82.5, [5, 5, 5]]);
const maxedOut = session(80, [8, 8, 8], 'max');
checkSuggestion('max at the top repeats once', [maxedOut], ['repeat', 80, [8, 8, 8]]);
checkSuggestion('max twice still moves on', [maxedOut, maxedOut], ['add-weight', 82.5, [5, 5, 5]]);
checkSuggestion('max inside the range keeps the reps', [session(80, [6, 6, 5], 'max')], ['add-reps', 80, [6, 6, 5]]);

/* ---------- Reading typed lines ---------- */

function read(text, options = {}) {
  const entry = parseEntry(text, { unit: 'lb', lastWeight: null, isBodyweight: false, ...options });
  if (entry.error) return 'error';
  if (entry.isEmpty) return 'empty';
  return [formatSets(entry.sets, entry.unit), entry.feeling, entry.note];
}

function checkReading(text, expectedSets, feeling = null, note = '', options = {}) {
  check(`reads "${text}"`, read(text, options), [expectedSets, feeling, note]);
}

const waysToWriteTheSameThing = [
  '20lb 3x8', '20 lbs 3 x 8', '3x8 20lb', '3x8 @ 20lb', '3x8 at 20 pounds',
  '20 3x8', '3x8 20', '3x8 @ 20', '20lb 8,8,8', '20lb 8 8 8', '8,8,8 20lb',
  '20lb x 3 x 8', '20x3x8', '3x8x20', '20lb x 8, 8, 8', '3 sets of 8 at 20 lb',
  '3 sets of 8 reps with 20lb', '20LB 3×8', '- 20lb 3x8', '20lb: 3x8',
];
for (const text of waysToWriteTheSameThing) {
  checkReading(text, '20lb 3x8');
}

checkReading('20lb 3x8,8,7', '20lb 8,8,7');
checkReading('20lb 3x8/8/7', '20lb 8,8,7');
checkReading('135lb 1x5, 185lb 3x5', '135lb 1x5, 185lb 3x5');
checkReading('1x5 135lb, 3x5 185lb', '135lb 1x5, 185lb 3x5');
checkReading('135x5, 155x3', '135lb 1x5, 155lb 1x3');
checkReading('100 8 8 7', '100lb 8,8,7');
checkReading('22,5kg 3x8', '22.5kg 3x8');
checkReading('62.5kg 5x5', '62.5kg 5x5');
checkReading('3x8', 'bw 3x8', null, '', { isBodyweight: true });
checkReading('10 9 8', 'bw 10,9,8', null, '', { isBodyweight: true });
checkReading('bw+25lb 3x5', '25lb 3x5', null, '', { isBodyweight: true });
checkReading('3x8', '45lb 3x8', null, '', { lastWeight: 45 });

checkReading('20lb 3x8 hard', '20lb 3x8', 'hard');
checkReading('20lb 3x8 felt really easy', '20lb 3x8', 'easy');
checkReading('20lb 3x8 not too hard', '20lb 3x8', 'good');
checkReading('20lb 3x8 not easy', '20lb 3x8', 'hard');
checkReading('20lb 3x8 to failure', '20lb 3x8', 'max');
checkReading('20lb 3x8 @8', '20lb 3x8', 'good');
checkReading('20lb 3x8 rpe 9', '20lb 3x8', 'hard');
checkReading('20lb 3x8 hard elbow pain', '20lb 3x8', 'hard', 'elbow pain');

const linesWithMistakes = [
  '3x8', '20lb', '20lb 3x', '20lb 3x8,8', '20lb 3x8-10',
  '20lb 0x8', '9999lb 3x8', '20lb 3x8.5', 'hello',
];
for (const text of linesWithMistakes) {
  check(`rejects "${text}"`, read(text), 'error');
}
check('an empty line is empty', read('  '), 'empty');

check('replaces the feeling', replaceFeeling('20lb 3x8 felt hard', 'easy'), '20lb 3x8 easy');
check('removes the feeling', replaceFeeling('20lb 3x8 hard elbow pain', null), '20lb 3x8 elbow pain');

/* ---------- Exercise names ---------- */

check('splits the name', splitNameFromLine('- Lat pulldown: 50kg 3x10 hard'), { name: 'Lat pulldown', entry: '50kg 3x10 hard' });
check('splits bodyweight', splitNameFromLine('pull ups bw 3x8'), { name: 'pull ups', entry: 'bw 3x8' });
check('reads a name alone', splitNameFromLine('Lat pulldown'), { name: 'Lat pulldown', entry: '' });

const exercises = [{ name: 'Back squat' }, { name: 'Bench press' }, { name: 'Overhead press' }, { name: 'Pull-up' }];
function findName(name) {
  const exercise = findByExactName(name, exercises) || findByWords(name, exercises);
  return exercise ? exercise.name : null;
}
check('finds "squats"', findName('squats'), 'Back squat');
check('finds "bench"', findName('bench'), 'Bench press');
check('finds "pull ups"', findName('pull ups'), 'Pull-up');
check('finds "pullups"', findName('pullups'), 'Pull-up');
check('does not guess between two presses', findName('press'), null);
check('does not mix up squats', findName('front squat'), null);

/* ---------- Weights and saved logs ---------- */

check('plates for 102.5 kg', getPlatesPerSide(102.5, 20, 'kg'), { plates: [25, 15, 1.25], missing: 0 });
check('plates for 225 lb', getPlatesPerSide(225, 45, 'lb'), { plates: [45, 45], missing: 0 });
check('reports weight plates cannot make', getPlatesPerSide(81, 20, 'kg'), { plates: [25, 5], missing: 1 });
check('one rep is its own max', estimateOneRepMax(100, 1), 100);
check('estimates a one-rep max', estimateOneRepMax(90, 10), 120);
check('converts kg to lb', convertWeight(100, 'kg', 'lb'), 220.5);

const oldLog = {
  unit: 'kg',
  exercises: [{ id: 'squat', name: 'Back squat', kind: 'barbell', sets: 3, lo: 5, hi: 8, inc: 2.5, bar: 20 }],
  sessions: [{ id: 'a', ex: 'squat', date: '2026-12-20', unit: 'kg', sets: [{ w: 80, r: 8 }] }],
};
const upgradedLog = readLog(JSON.stringify(oldLog));
check('opens logs from the first version', upgradedLog.sessions[0].sets, [{ weight: 80, reps: 8 }]);
check('opens its own backups', readLog(JSON.stringify(createNewLog())), createNewLog());
check('rejects a file that is not a log', readLog('{"unit":"kg"}'), null);

const logBeforeSplits = createNewLog();
delete logBeforeSplits.split;
delete logBeforeSplits.workouts;
check('opens logs saved before splits', readLog(JSON.stringify(logBeforeSplits)), createNewLog());

/* ---------- Splits ---------- */

const splitText = '# Push\n- Bench press\n- Overhead press\n\n# Pull\n- Pull-up';
state = createNewLog();
state.split = parseSplit(splitText, state.exercises).days;

check('reads a split', state.split, [
  { name: 'Push', exerciseIds: ['bench', 'press'] },
  { name: 'Pull', exerciseIds: ['pullup'] },
]);
check('writes the split back as the same text', formatSplit(state.split), splitText);

const looseSplit = parseSplit('Legs:\nsquats 5x5\nsquat\nLeg curl\n# Arms\nleg curl', state.exercises);
check('creates a new exercise only once', looseSplit.newExercises.map(exercise => exercise.name), ['Leg curl']);
check('skips repeats inside a day', looseSplit.days[0].exerciseIds.length, 2);
check('reads goals', looseSplit.goals, [{ exerciseId: 'squat', text: '5x5' }]);

const splitsWithMistakes = ['- Bench press', '#\n- Bench press', '# Push\n# push', '# Push\n- Bench press 135lb'];
for (const text of splitsWithMistakes) {
  check(`rejects split ${JSON.stringify(text)}`, Boolean(parseSplit(text, state.exercises).error), true);
}

function logWorkout(date, dayName) {
  state.workouts[date] = dayName;
  state.sessions.push({ id: date, exerciseId: 'curl', workoutId: date, date, unit: 'lb', feeling: null, sets: [{ weight: 20, reps: 8 }] });
}
check('starts with the first day', getWorkoutName('2026-12-20'), 'Push');
logWorkout('2026-12-20', 'Push');
check('moves on to the next day', getWorkoutName('2026-12-21'), 'Pull');
state.workouts['2026-12-21'] = 'Pull';
check('a day without sets does not count', getWorkoutName('2026-12-22'), 'Pull');
logWorkout('2026-12-22', 'Pull');
check('starts again after the last day', getWorkoutName('2026-12-23'), 'Push');
check('also shows extra exercises you logged', getExercisesForWorkout('2026-12-20').map(exercise => exercise.id), ['bench', 'press', 'curl']);

renameWorkouts(state.split, [{ name: 'Chest' }, { name: 'Pull' }]);
check('past sessions follow a renamed day', state.workouts['2026-12-20'], 'Chest');

/* ---------- Several sessions a day ---------- */

// Types a line for an exercise, the way the page does.
function logLine(exerciseId, workoutId, text) {
  const exercise = getExercise(exerciseId);
  return saveEntry(exercise, text, parseForExercise(text, exercise, workoutId), workoutId);
}

check('sorts sessions by date, then number', ['2026-12-24-10', '2026-12-25', '2026-12-24-9', '2026-12-24'].sort(compareWorkoutIds), ['2026-12-24', '2026-12-24-9', '2026-12-24-10', '2026-12-25']);

state = createNewLog();
state.split = parseSplit(splitText, state.exercises).days;
check('a new day starts with session 1', getEmptyWorkoutId('2026-12-24'), '2026-12-24');
logLine('squat', '2026-12-24', '185lb 3x5');
check('the next new session is session 2', getEmptyWorkoutId('2026-12-24'), '2026-12-24-2');
check('the second session moves on in the split', getWorkoutName('2026-12-24-2'), 'Pull');
logLine('squat', '2026-12-24-2', '3x6');
check('both sessions are kept', getLoggedWorkoutIds(), ['2026-12-24-2', '2026-12-24']);
check('the second session reuses the weight from the first', getSession('squat', '2026-12-24-2').text, '185lb 3x6');
check('the first session is unchanged', getSession('squat', '2026-12-24').text, '185lb 3x5');
check('the latest session of the day opens first', getLatestWorkoutId('2026-12-24'), '2026-12-24-2');
check('earlier goes to the first session', getPreviousWorkoutId('2026-12-24-2'), '2026-12-24');
check('earlier goes on to the day before', getPreviousWorkoutId('2026-12-24'), '2026-12-23');
check('later goes to the second session', getNextWorkoutId('2026-12-24'), '2026-12-24-2');
state.drafts['2026-12-23-2|squat'] = '185lb 3x';
check('an unfinished line keeps its session', getLatestWorkoutId('2026-12-23'), '2026-12-23-2');
check('saves and reopens several sessions', readLog(JSON.stringify(state)).sessions, state.sessions);

const oneSessionADayLog = createNewLog();
oneSessionADayLog.sessions = [{ id: 'a', exerciseId: 'squat', date: '2026-12-20', unit: 'lb', feeling: null, sets: [{ weight: 185, reps: 5 }] }];
check('opens logs with one session a day', readLog(JSON.stringify(oneSessionADayLog)).sessions[0].workoutId, '2026-12-20');

/* ---------- Saving and exercises ---------- */

state = createNewLog();
check('the first session is not a new best', logLine('curl', '2026-12-01', '20lb 3x8'), false);
check('more weight is a new best', logLine('curl', '2026-12-02', '25lb 3x8'), true);
check('less weight is not', logLine('curl', '2026-12-03', '15lb 3x8'), false);
check('the first session sets the goal', formatGoal(getExercise('curl')), '3x8-11 +5lb');
logLine('curl', '2026-12-04', '10kg 3x8');
check('typing kg switches the exercise to kg', formatGoal(getExercise('curl')), '3x8-11 +2.5kg');
check('older weights are converted', getSessions(getExercise('curl'))[0].sets[0].weight, 9.1);

check('rejects a goal that goes down', changeGoal(getExercise('curl'), '3x12-8') !== '', true);
check('a rejected goal changes nothing', formatGoal(getExercise('curl')), '3x8-11 +2.5kg');
check('rejects an empty name', renameExercise(getExercise('curl'), '  ') !== '', true);
check('rejects a name that is taken', renameExercise(getExercise('curl'), 'back squat') !== '', true);

state.split = [{ name: 'Arms', exerciseIds: ['curl'] }];
removeExercise(getExercise('curl'));
check('removing an exercise clears its history', state.sessions, []);
check('and takes it out of the split', state.split[0].exerciseIds, []);
check('the log is still valid afterwards', isValidLog(state), true);
