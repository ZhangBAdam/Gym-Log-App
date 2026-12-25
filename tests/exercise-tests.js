// Tests for tracking types, holds, cardio, custom exercises and the built-in list.

/* ---------- Reading each tracking type ---------- */

// Reads a line, then writes it back. The text shows what was understood.
function readAs(tracking, text, options = {}) {
  const entry = parseTrackedEntry(text, { tracking, unit: 'lb', lastWeight: null, ...options });
  if (entry.error) return 'error';
  if (entry.isEmpty) return 'empty';
  return [formatTrackedSets(tracking, entry.sets, entry.unit), entry.feeling, entry.note];
}

function checkTracked(tracking, text, expectedSets, feeling = null, note = '') {
  check(`${tracking} reads "${text}"`, readAs(tracking, text), [expectedSets, feeling, note]);
}

for (const text of ['3x45s', '3 x 45 sec', '3x45', '45s x 3', '45s, 45s, 45s', '3 sets of 45 seconds', '3x0:45']) {
  checkTracked('duration', text, '3x45s');
}
checkTracked('duration', '90s', '1x1:30');
checkTracked('duration', '1:30', '1x1:30');
checkTracked('duration', '1m30s', '1x1:30');
checkTracked('duration', '2x1min', '2x1min');
checkTracked('duration', '3x45s, 40s, 30s', '45s, 40s, 30s');
checkTracked('duration', '25lb 3x45s', '25lb 3x45s');
checkTracked('duration', '3x45s hard shaky', '3x45s', 'hard', 'shaky');
checkTracked('duration', '3x45s rpe 9', '3x45s', 'hard');
checkTracked('duration', '3x45s @9', '3x45s', 'hard');

checkTracked('cardio', '20min 3km', '20min 3km');
checkTracked('cardio', '3 km in 20 minutes', '20min 3km');
checkTracked('cardio', '5k 25:30', '25:30 5km');
checkTracked('cardio', '1h 10km', '1:00:00 10km');
checkTracked('cardio', '1:05:00 10km', '1:05:00 10km');
checkTracked('cardio', '2 miles', '2mi');
checkTracked('cardio', '30min', '30min');
checkTracked('cardio', '5x400m', '5x400m');
checkTracked('cardio', '20min 6mph incline 2', '20min 6mi/h incline 2');
checkTracked('cardio', '20min 10km/h 2%', '20min 10km/h incline 2');
checkTracked('cardio', '20min speed 6', '20min 6mi/h');
checkTracked('cardio', '5km 6:00/km', '5km 10km/h');
checkTracked('cardio', '15min level 8', '15min resistance 8');
checkTracked('cardio', '20min 3km easy windy', '20min 3km', 'easy', 'windy');
checkTracked('cardio', '20min rpe 9', '20min', 'hard');

checkTracked('bodyweight-reps', '3x8', 'bw 3x8');
checkTracked('bodyweight-reps', '+25lb 3x5', '25lb 3x5');
checkTracked('bodyweight-reps', 'assisted 30lb 3x8', 'assisted 30lb 3x8');
checkTracked('bodyweight-reps', '-30lb 3x8 hard', 'assisted 30lb 3x8', 'hard');
checkTracked('bodyweight-reps', '3x8 assisted 30lb', 'assisted 30lb 3x8');

const mistakesByTracking = {
  duration: ['hard', '3x', '0s', '3x45s, 40s', '99x45s', '30h'],
  cardio: ['easy', 'incline 2', '20min 3km 7', '0km', '20min speed 9999'],
  'bodyweight-reps': ['assisted', 'assisted 3x8', 'assisted 900lb 3x8'],
  'weight-reps': ['3x45s', '20min', '3km'],
};
for (const [tracking, lines] of Object.entries(mistakesByTracking)) {
  for (const text of lines) {
    check(`${tracking} rejects "${text}"`, readAs(tracking, text), 'error');
  }
}
check('an empty hold is empty', readAs('duration', ' '), 'empty');

const linesThatRoundTrip = {
  duration: ['3x45s', '25lb 2x1:30', '1min, 45s'],
  cardio: ['1:05:00 10km', '5x400m', '20min 6mi/h incline 2', '15min resistance 8'],
  'bodyweight-reps': ['bw 3x8', 'assisted 30lb 3x8', '25lb 8,8,7'],
};
for (const [tracking, lines] of Object.entries(linesThatRoundTrip)) {
  for (const text of lines) {
    checkTracked(tracking, text, text);
  }
}

check('keeps "incline 2" out of the name', splitNameFromLine('treadmill run incline 2 20min'), { name: 'treadmill run', entry: 'incline 2 20min' });
check('keeps "incline" in a name', splitNameFromLine('incline bench press 100lb 3x8'), { name: 'incline bench press', entry: '100lb 3x8' });
check('keeps "assisted" with the weight', splitNameFromLine('pull-up assisted 30lb 3x8'), { name: 'pull-up', entry: 'assisted 30lb 3x8' });
check('keeps a minus sign', splitNameFromLine('pull-up -30lb 3x8'), { name: 'pull-up', entry: '-30lb 3x8' });
check('a dash between spaces is not a minus sign', splitNameFromLine('Lat pulldown - 50kg 3x10'), { name: 'Lat pulldown', entry: '50kg 3x10' });

/* ---------- Suggestions and graphs for each tracking type ---------- */

function suggestFor(tracking, text, feeling) {
  const { sets } = parseTrackedEntry(text, { tracking, unit: 'lb', lastWeight: null });
  const lastSession = { sets, feeling };
  const suggestion = tracking === 'cardio' ? suggestMoreCardio(lastSession) : suggestLongerHold(lastSession);
  return formatTrackedSets(tracking, suggestion.sets, 'lb');
}
check('holds get 5 seconds longer', suggestFor('duration', '3x45s', 'good'), '3x50s');
check('easy holds get 10 seconds longer', suggestFor('duration', '3x45s', 'easy'), '3x55s');
check('max holds stay the same', suggestFor('duration', '3x45s', 'max'), '3x45s');
check('cardio gets 5% longer at the same pace', suggestFor('cardio', '20min 3km', null), '21min 3.2km');
check('cardio keeps the incline', suggestFor('cardio', '20min incline 2', null), '21min incline 2');
check('distance alone also grows', suggestFor('cardio', '5km', 'easy'), '5.5km');
check('max cardio stays the same', suggestFor('cardio', '20min 3.25km', 'max'), '20min 3.25km');

checkSuggestion('uses less help', [session(-30, [8, 8, 8])], ['add-weight', -27.5, [5, 5, 5]], pullUp);
checkSuggestion('stops at bodyweight before adding weight', [session(-2.5, [8, 8, 8], 'easy')], ['add-weight', 0, [5, 5, 5]], pullUp);
const missedWithHelp = session(-30, [4, 4, 4]);
checkSuggestion('uses more help after three misses', [missedWithHelp, missedWithHelp, missedWithHelp], ['reduce-weight', -32.5, [5, 5, 5]], pullUp);

function measureLast(tracking, lines) {
  const sessions = lines.map(text => parseTrackedEntry(text, { tracking, unit: 'lb', lastWeight: null }));
  const measure = getMeasure({ tracking, unit: 'lb' }, sessions);
  const value = measure.getValue(sessions[sessions.length - 1].sets);
  return [measure.label, value === null ? null : measure.format(value)];
}
check('holds show the longest one', measureLast('duration', ['3x45s, 60s, 30s']), ['longest hold', '1min']);
check('cardio shows distance', measureLast('cardio', ['20min 3km', '25min 4km']), ['total distance', '4 km']);
check('the same distance shows speed', measureLast('cardio', ['30min 5km', '25min 5km']), ['average speed', '12 km/h']);
check('cardio without distance shows time', measureLast('cardio', ['20min', '25min']), ['total time', '25 min']);
check('distance is worked out from speed', measureLast('cardio', ['30min 10km/h', '1h 10km/h']), ['total distance', '10 km']);
check('a session without distance is left out', measureLast('cardio', ['20min 3km', '20min 4km', '20min']), ['total distance', null]);
check('intervals are added up', measureLast('cardio', ['5x400m']), ['total distance', '2 km']);
check('help is shown below zero', measureLast('bodyweight-reps', ['assisted 30lb 3x8']), ['added weight, below 0 is help', '-30 lb']);
check('bodyweight shows reps', measureLast('bodyweight-reps', ['3x8']), ['best set', '8 reps']);

/* ---------- Your own exercises ---------- */

state = createNewLog();
const plankVariation = createExercise({ name: 'Weird plank', tracking: 'duration', primaryMuscles: ['abs'], equipment: '' });
state.exercises.push(plankVariation);
state.split = [{ name: 'Core', exerciseIds: [plankVariation.id] }];
check('a new hold is not a new best', logLine(plankVariation.id, '2026-12-20', '3x45s'), false);
check('a longer hold is a new best', logLine(plankVariation.id, '2026-12-21', '3x50s'), true);
check('suggests the next hold', getSuggestion(plankVariation, '2026-12-22').text, '3x55s');
check('a custom exercise is saved and reopened', readLog(JSON.stringify(state)), state);
check('it is recognized as your own', isCustomExercise(plankVariation), true);
check('a name can be taken', getNameError('weird plank') !== '', true);
check('but not by itself', getNameError('Weird plank', plankVariation), '');
check('reads its type from what it measures', getExerciseType(plankVariation), 'isometric');

const logWithWrongSets = JSON.parse(JSON.stringify(state));
logWithWrongSets.sessions[0].sets = [{ weight: 20, reps: 8 }];
check('rejects sets that do not fit the exercise', readLog(JSON.stringify(logWithWrongSets)), null);

check('guesses cardio', createExerciseFromName('sled drag', '40m').tracking, 'cardio');
check('guesses a hold', createExerciseFromName('ring support', '3x20s').tracking, 'duration');
check('guesses bodyweight', createExerciseFromName('ring push-up', '3x8').tracking, 'bodyweight-reps');
check('guesses weight', createExerciseFromName('odd machine', '40lb 3x8').tracking, 'weight-reps');

const { exercises: exercisesNow } = createNewLog();
const equipmentToKind = { barbell: 'barbell', dumbbell: 'weight', bodyweight: 'bodyweight' };
const logWithKinds = {
  ...createNewLog(),
  exercises: exercisesNow.map(({ tracking, equipment, catalogId, ...exercise }) => (
    { ...exercise, kind: equipmentToKind[equipment] }
  )),
};
check('opens logs saved before tracking types',
  readLog(JSON.stringify(logWithKinds)).exercises.map(exercise => exercise.tracking),
  exercisesNow.map(exercise => exercise.tracking));

/* ---------- Damaged or harmful backups ---------- */

function openChangedLog(changeLog) {
  const log = createNewLog();
  log.sessions = [{
    id: 'a', exerciseId: 'squat', workoutId: '2026-12-20', date: '2026-12-20',
    unit: 'lb', feeling: 'hard', sets: [{ weight: 185, reps: 5 }],
  }];
  changeLog(log);
  return readLog(JSON.stringify(log));
}

const HARMFUL_TEXT = '"><img src=x onerror=alert(1)>';
const harmfulChanges = {
  'missing drafts': log => { log.drafts = null; },
  'a draft that is not text': log => { log.drafts = { '2026-12-20|squat': { a: 1 } }; },
  'a harmful draft key': log => { log.drafts = { [HARMFUL_TEXT]: 'a' }; },
  'a harmful training day key': log => { log.workouts = { [HARMFUL_TEXT]: 'Push' }; },
  'training days as a list': log => { log.workouts = ['Push']; },
  'a harmful session id': log => { log.sessions[0].workoutId = `2026-12-20${HARMFUL_TEXT}`; },
  'a harmful feeling': log => { log.sessions[0].feeling = HARMFUL_TEXT; },
  'a harmful unit': log => { log.exercises[0].unit = HARMFUL_TEXT; },
  'a harmful goal': log => { log.exercises[0].sets = HARMFUL_TEXT; },
  'a harmful weight': log => { log.sessions[0].sets[0].weight = HARMFUL_TEXT; },
  'muscles that are not text': log => { log.exercises[0].primaryMuscles = [{}]; },
  'a date that does not exist': log => { log.sessions[0].date = log.sessions[0].workoutId = '2026-02-31'; },
};
check('opens the log before it is changed', openChangedLog(() => {}) !== null, true);
for (const [name, changeLog] of Object.entries(harmfulChanges)) {
  check(`rejects ${name}`, openChangedLog(changeLog), null);
}

/* ---------- The built-in list ---------- */

function findNameInCatalog(name) {
  const { exercise } = findOrCreateExercise(name, '', []);
  return exercise.catalogId || null;
}

function search(filters) {
  return searchExercises(catalog, { text: '', muscle: '', equipment: '', type: '', ...filters });
}

function testCatalogContents() {
  check('has at least 150 exercises', catalog.length >= 150, true);
  check('every id is different', new Set(catalog.map(exercise => exercise.id)).size, catalog.length);

  const allNames = catalog.flatMap(exercise => [exercise.name, ...exercise.aliases].map(getNameKey));
  check('no name or alias is used twice', allNames.filter((name, index) => allNames.indexOf(name) !== index), []);

  const incomplete = catalog.filter(exercise => !(
    /^[a-z0-9-]+$/.test(exercise.id)
    && exercise.name.length <= LIMITS.nameLength
    && exercise.primaryMuscles.length > 0
    && Array.isArray(exercise.secondaryMuscles)
    && exercise.equipment
    && ['strength', 'bodyweight', 'isometric', 'cardio'].includes(exercise.type)
    && Object.keys(TRACKING_TYPES).includes(exercise.tracking)
  ));
  check('every exercise is complete', incomplete, []);

  const starterIds = createNewLog().exercises.map(exercise => exercise.catalogId);
  check('the starter exercises are in the list', starterIds.filter(id => !catalog.some(item => item.id === id)), []);
}

function testCatalogLookup() {
  check('finds a name', findNameInCatalog('Lat pulldowns'), 'lat-pulldown');
  check('finds an alias', findNameInCatalog('rdl'), 'romanian-deadlift');
  check('finds another alias', findNameInCatalog('OHP'), 'overhead-press');
  check('an exact name beats a partial one', findNameInCatalog('deadlift'), 'deadlift');
  check('does not guess between several', findNameInCatalog('curl'), null);
  check('leaves unknown names to you', findNameInCatalog('my weird machine'), null);
  check('knows what a plank measures', findOrCreateExercise('plank', '', []).exercise.tracking, 'duration');
  check('knows what running measures', findOrCreateExercise('run', '', []).exercise.tracking, 'cardio');

  state = createNewLog();
  check('uses the exercise you already have', findOrCreateExercise('squat', '', state.exercises).exercise.id, 'squat');
  const renamed = { ...getExercise('squat'), name: 'My squat' };
  check('also after you rename it', findOrCreateExercise('squat', '', [renamed]).exercise, renamed);
  const onlyRomanian = [createFromCatalog(catalog.find(exercise => exercise.id === 'romanian-deadlift'))];
  check('"deadlift" is not your Romanian deadlift', findOrCreateExercise('deadlift', '', onlyRomanian).isNew, true);

  const split = parseSplit('# Day\n- rdl\n- plank\n- My own thing', state.exercises);
  check('splits can use the list', split.newExercises.map(exercise => exercise.catalogId || null), ['romanian-deadlift', 'plank', null]);
  check('a hold cannot have a reps goal', Boolean(parseSplit('# Day\n- plank 3x8', state.exercises).error), true);
}

function testCatalogSearch() {
  check('an empty search shows everything', search({}).length, catalog.length);
  check('finds part of a word', search({ text: 'pulld' }).some(exercise => exercise.id === 'lat-pulldown'), true);
  check('searches aliases', search({ text: 'skipping' }).map(exercise => exercise.id), ['jump-rope']);
  check('finds nothing for nonsense', search({ text: 'qqq' }), []);
  check('filters by equipment', search({ equipment: 'kettlebell' }).every(exercise => exercise.equipment === 'kettlebell'), true);
  check('filters by type', search({ type: 'cardio' }).every(exercise => exercise.tracking === 'cardio'), true);
  check('shows main muscles first', search({ muscle: 'triceps' })[0].primaryMuscles, ['triceps']);
  const chestDumbbell = search({ muscle: 'chest', equipment: 'dumbbell', type: 'strength', text: 'incline' });
  check('combines filters', chestDumbbell.map(exercise => exercise.id), ['incline-dumbbell-press', 'incline-dumbbell-fly']);
}

/* ---------- Offline use ---------- */

async function readFile(path) {
  const response = await fetch(path);
  return response.text();
}

// A file missing from the service worker would only be noticed without internet.
async function testOfflineFiles() {
  const page = await readFile('../index.html');
  const serviceWorker = await readFile('../service-worker.js');
  const manifest = JSON.parse(await readFile('../manifest.webmanifest'));

  const pageFiles = [...page.matchAll(/(?:src|href)="([^"#]+)"/g)].map(match => match[1]);
  const neededFiles = [...pageFiles, ...manifest.icons.map(icon => icon.src), CATALOG_PATH];
  check('every file is saved for offline use', neededFiles.filter(file => !serviceWorker.includes(`'${file}'`)), []);

  check('the page has a security policy', page.includes("script-src 'self'"), true);
  // The policy blocks these, so they would silently stop working.
  check('the page has no inline scripts or styles', page.match(/<script>|<style|\sstyle=|\son[a-z]+=/g), null);

  const savedFiles = [...serviceWorker.matchAll(/^  '([^']+)',$/gm)].map(match => match[1]);
  const responses = await Promise.all(savedFiles.map(file => fetch(`../${file}`)));
  check('every saved file exists', responses.filter(response => !response.ok).map(response => response.url), []);
}

loadCatalog('../data/exercises.json').then(async isLoaded => {
  if (isLoaded) {
    testCatalogContents();
    testCatalogLookup();
    testCatalogSearch();
    await testOfflineFiles();
  } else {
    results.push('SKIPPED the built-in list and offline use. Open this page through a local server to test it.');
  }
  showResults();
});
