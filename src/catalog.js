/*
  The built-in exercise list from data/exercises.json, and finding exercises by name.

  The catalog is read-only. When you use one of its exercises, a copy with your own goal
  is added to state.exercises, and its catalogId says where it came from.
  Exercises without a catalogId are your own.
*/

let catalog = [];

// Browsers only allow this on a web server, so it fails when index.html is opened from disk.
// Returns true if the list was loaded.
async function loadCatalog(path) {
  try {
    const response = await fetch(path);
    if (!response.ok) {
      return false;
    }
    catalog = await response.json();
    return true;
  } catch {
    return false;
  }
}

/* ---------- Names ---------- */

// "Pull-ups" -> ['pull', 'up'], so small spelling differences still match.
function getNameWords(name) {
  return name
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .split(/\s+/)
    .filter(word => word !== '')
    .map(word => (word.length > 2 && !word.endsWith('ss') ? word.replace(/s$/, '') : word));
}

// "Pull-ups", "pull up" and "pullup" all become "pullup".
function getNameKey(name) {
  return getNameWords(name).join('');
}

function findByExactName(name, exercises) {
  const key = getNameKey(name);
  return exercises.find(exercise => {
    const names = [exercise.name, ...(exercise.aliases || [])];
    return names.some(other => getNameKey(other) === key);
  }) || null;
}

// "squat" finds "Back squat", but only when exactly one exercise fits.
function findByWords(name, exercises) {
  const typedWords = getNameWords(name);
  const matches = exercises.filter(exercise => {
    const exerciseWords = getNameWords(exercise.name);
    return typedWords.every(word => exerciseWords.includes(word));
  });
  return matches.length === 1 ? matches[0] : null;
}

/* ---------- Your exercises and the catalog ---------- */

// The catalog entry for one of your exercises. Older logs have no catalogId, so names count too.
function getCatalogExercise(exercise) {
  return catalog.find(item => item.id === exercise.catalogId)
    || catalog.find(item => getNameKey(item.name) === getNameKey(exercise.name));
}

function isCustomExercise(exercise) {
  return !exercise.catalogId && !getCatalogExercise(exercise);
}

// Your copy of a catalog exercise, or undefined if you have not used it yet.
function findMyCopy(catalogExercise, exercises) {
  return exercises.find(exercise => exercise.catalogId === catalogExercise.id)
    || exercises.find(exercise => getNameKey(exercise.name) === getNameKey(catalogExercise.name));
}

/*
  Finds the exercise for a typed name, or creates one that is not saved yet.
  Exact names and aliases win over partial matches, so "deadlift" never means
  "Romanian deadlift" just because that is the only one you have used.
  Returns { exercise, isNew }.
*/
function findOrCreateExercise(name, entryText, exercises) {
  const myExactMatch = findByExactName(name, exercises);
  if (myExactMatch) {
    return { exercise: myExactMatch, isNew: false };
  }

  const catalogMatch = findByExactName(name, catalog);
  const myMatch = catalogMatch ? findMyCopy(catalogMatch, exercises) : findByWords(name, exercises);
  if (myMatch) {
    return { exercise: myMatch, isNew: false };
  }

  const catalogChoice = catalogMatch || findByWords(name, catalog);
  if (!catalogChoice) {
    return { exercise: createExerciseFromName(name, entryText), isNew: true };
  }
  const myCopy = findMyCopy(catalogChoice, exercises);
  return myCopy
    ? { exercise: myCopy, isNew: false }
    : { exercise: createFromCatalog(catalogChoice), isNew: true };
}

/* ---------- Searching ---------- */

// Custom exercises only store what you filled in, so the type comes from the tracking.
function getExerciseType(exercise) {
  if (exercise.type) return exercise.type;
  if (exercise.tracking === 'cardio') return 'cardio';
  if (exercise.tracking === 'duration') return 'isometric';
  return exercise.tracking === 'bodyweight-reps' ? 'bodyweight' : 'strength';
}

// Your own exercises first, then the built-in ones.
function getAllChoices() {
  return [...state.exercises.filter(isCustomExercise), ...catalog];
}

function matchesSearch(exercise, searchText) {
  const names = [exercise.name, ...(exercise.aliases || [])];
  return names.some(name => {
    const words = getNameWords(name);
    const typedWords = getNameWords(searchText);
    return typedWords.every(typed => words.some(word => word.startsWith(typed)))
      || getNameKey(name).startsWith(getNameKey(searchText));
  });
}

// filters: { text, muscle, equipment, type }. An empty filter matches everything.
function searchExercises(exercises, filters) {
  const isPrimary = exercise => (exercise.primaryMuscles || []).includes(filters.muscle);
  const isSecondary = exercise => (exercise.secondaryMuscles || []).includes(filters.muscle);

  const matches = exercises.filter(exercise => (
    matchesSearch(exercise, filters.text)
    && (!filters.muscle || isPrimary(exercise) || isSecondary(exercise))
    && (!filters.equipment || exercise.equipment === filters.equipment)
    && (!filters.type || getExerciseType(exercise) === filters.type)
  ));
  if (!filters.muscle) {
    return matches;
  }
  // Exercises that mainly train the muscle come before ones that only help.
  return [...matches.filter(isPrimary), ...matches.filter(exercise => !isPrimary(exercise))];
}

// The different values to offer in a filter, in alphabetical order.
function getFilterOptions(exercises) {
  const listValues = values => [...new Set(values.filter(value => value))].sort();
  return {
    muscles: listValues(exercises.flatMap(exercise => exercise.primaryMuscles || [])),
    equipment: listValues(exercises.map(exercise => exercise.equipment)),
    types: listValues(exercises.map(getExerciseType)),
  };
}
