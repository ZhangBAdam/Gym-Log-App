/*
  Turns a typed line of weight and reps into data. Holds and cardio are read in
  time-parser.js, and tracking.js picks the right one. For example, "20lb 3x8 hard" becomes:

    {
      sets: [{ weight: 20, reps: 8 }, { weight: 20, reps: 8 }, { weight: 20, reps: 8 }],
      unit: 'lb',
      feeling: 'hard',
      note: '',
    }

  This uses fixed rules, not AI, so it is instant and works offline.

  The steps are:
    1. readFeeling     finds words like "easy" or "hard"
    2. cleanUpText     makes spellings the same ("20 pounds" -> "20lb")
    3. readTokens      collects the numbers, and joins ones with an x between them
    4. buildSetGroups  decides which numbers are weights, sets and reps
    5. expandGroups    turns "3x8" into three sets of 8, and checks the values
*/

const FEELINGS = ['easy', 'good', 'hard', 'max'];

/* ---------- Step 1: feeling ---------- */

const INTENSITY_WORD = '(?:(?:very|really|too|so|pretty|kinda|super|quite) )?';

// The order matters: "not hard" must be found before "hard".
const FEELING_PATTERNS = [
  { feeling: 'max', words: `${INTENSITY_WORD}(?:(?:to |til |till |until )?failure|failed|max(?:ed)?(?: out| effort)?|brutal|all out)` },
  { feeling: 'good', words: 'not (?:too |that |so )?(?:hard|bad|heavy|tough)' },
  { feeling: 'good', words: `just right|${INTENSITY_WORD}(?:good|okay|ok|fine|moderate|medium|solid)` },
  { feeling: 'hard', words: 'not (?:too |that |so )?easy' },
  { feeling: 'hard', words: `${INTENSITY_WORD}(?:hard|tough|heavy|difficult|challenging)` },
  { feeling: 'easy', words: `${INTENSITY_WORD}(?:easy|light)` },
];

// RPE is a common 1 to 10 effort score.
function rpeToFeeling(rpe) {
  if (rpe <= 6) return 'easy';
  if (rpe <= 8) return 'good';
  if (rpe < 10) return 'hard';
  return 'max';
}

// Returns the feeling, plus the text with feeling words replaced by spaces.
// If there are several feelings, the last one in the line is used.
function readFeeling(text) {
  let remainingText = text.toLowerCase();
  let feeling = null;
  let feelingPosition = -1;

  function takeOut(pattern, getFeeling) {
    for (const match of [...remainingText.matchAll(pattern)]) {
      if (match.index > feelingPosition) {
        feelingPosition = match.index;
        feeling = getFeeling(match);
      }
    }
    remainingText = remainingText.replace(pattern, match => ' '.repeat(match.length));
  }

  takeOut(/@?\s*\brpe\s*:?\s*(\d+(?:\.\d)?)/g, match => rpeToFeeling(Number(match[1]))); // "rpe 8"
  takeOut(/(\d+(?:\.\d)?)\s*rpe\b/g, match => rpeToFeeling(Number(match[1])));           // "8 rpe"
  for (const { feeling: name, words } of FEELING_PATTERNS) {
    takeOut(new RegExp(`\\b(?:${words})\\b`, 'g'), () => name);
  }

  return { feeling, remainingText };
}

// Swaps the feeling in a line. Used by the easy / good / hard / max buttons.
function replaceFeeling(text, newFeeling) {
  const { remainingText } = readFeeling(text);

  // Copy from the original text so capital letters are kept.
  let result = '';
  for (let i = 0; i < text.length; i++) {
    result += remainingText[i] === ' ' ? ' ' : text[i];
  }
  result = result
    .replace(/\b(felt|feels|feeling)\b/gi, '')
    .replace(/\s+/g, ' ')
    .replace(/[\s,]+$/, '')
    .trim();

  return newFeeling ? `${result} ${newFeeling}` : result;
}

/* ---------- Step 2: clean up ---------- */

function cleanUpText(text) {
  return text
    .replace(/[×*]/g, 'x')
    .replace(/(\d)\s*(?:pounds?|lbs?|#)(?![a-z])/g, '$1lb')
    .replace(/(\d)\s*(?:kilograms?|kilos?|kgs?)(?![a-z])/g, '$1kg')
    .replace(/\b(?:bodyweight|body weight)\b/g, 'bw')
    // "22,5kg" -> "22.5kg"
    .replace(/(^|[^\d,x.])(\d+),(\d{1,2})(?=kg)/g, '$1$2.$3')
    // "3 sets of 8" -> "3x8"
    .replace(/(\d+)\s*sets?\s*(?:of|x|at|@)?\s*(?=\d+(?!\d|\.|kg|lb))/g, '$1x');
}

// "@8" means RPE 8 when the line already has a weight or time. Otherwise it is a weight.
function readAtSignEffort(text) {
  const hasMeasurement = /\d(?:lb|kg)|bw|\d{2,}\s*x|:\d|\d\s*(?:s|sec|min|h|km|k|mi|m)(?![a-z])/.test(text);
  if (!hasMeasurement) {
    return { feeling: null, text };
  }

  let feeling = null;
  const newText = text.replace(/@\s*(\d+(?:\.\d)?)(?!\d|\.|:|\s*(?:x|lb|kg|km|k|mph|mi|min|m|s|h)(?![a-z]))/g, (match, number) => {
    const rpe = Number(number);
    if (rpe < 5 || rpe > 10) {
      return match;
    }
    feeling = rpeToFeeling(rpe);
    return ' ';
  });
  return { feeling, text: newText };
}

/* ---------- Step 3: numbers ---------- */

const FILLER_WORDS = ['at', 'for', 'of', 'with', 'by', 'and', 'then', 'the', 'a', 'felt', 'feels', 'feeling', 'was', 'it', 'reps', 'rep'];

function isNumberToken(token) {
  return token !== undefined && /^\.?\d/.test(token);
}

/*
  Splits the text into chains of numbers. "20lb 3x8" becomes two chains:
    { numbers: [{ value: 20, unit: 'lb' }] }
    { numbers: [{ value: 3, unit: null }, { value: 8, unit: null }] }
  Words that mean nothing to the app are kept as a note.
*/
function readTokens(text) {
  const tokens = text.match(/(?:\d+(?:\.\d+)?|\.\d+)(?:lb|kg)?|bw(?![a-z])|x(?![a-z])|[a-z'’]+|\S/g) || [];
  const chains = [];
  const noteWords = [];
  let separator = '';
  let joinToLast = false;

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];

    if (isNumberToken(token)) {
      const unitMatch = token.match(/lb|kg/);
      const number = { value: parseFloat(token), unit: unitMatch ? unitMatch[0] : null };
      if (joinToLast) {
        chains[chains.length - 1].numbers.push(number);
      } else {
        chains.push({ numbers: [number], separator });
      }
      joinToLast = false;
      separator = '';
    } else if (token === 'bw') {
      chains.push({ numbers: [{ value: 0, unit: 'bw' }], separator });
      separator = '';
    } else if (token === 'x') {
      if (chains.length === 0 || !isNumberToken(tokens[i + 1])) {
        return { error: 'Finish the sets and reps, like 3x8.' };
      }
      joinToLast = true;
    } else if (token === '-' && isNumberToken(tokens[i - 1]) && isNumberToken(tokens[i + 1])) {
      return { error: 'Type the reps you did, like 3x8 or 8,8,7.' };
    } else if (token === 'set' || token === 'sets') {
      return { error: 'Try sets and reps like 3x8.' };
    } else if (/^[a-z'’]+$/.test(token)) {
      if (!FILLER_WORDS.includes(token)) {
        noteWords.push(token);
      }
    } else if (/^[,/;&+@]$/.test(token)) {
      separator = token;
    } else if (!/^[-.!?()":]$/.test(token)) {
      return { error: `Not sure what “${token}” means. Try 20lb 3x8.` };
    }
  }

  return { chains, note: noteWords.join(' ') };
}

/* ---------- Step 4: weights, sets and reps ---------- */

// Does the line start with a weight ("20 3x8") rather than end with one ("3x8 20")?
function startsWithWeight(chains, hasUnits) {
  const [firstChain, ...otherChains] = chains;
  if (!firstChain || firstChain.numbers.length > 1) {
    return false;
  }
  const first = firstChain.numbers[0];
  if (first.unit) return true;
  if (hasUnits) return false;
  if (otherChains.some(chain => chain.numbers.length > 1)) return true;

  // Only plain numbers, such as "100 8 8 7". A much bigger first number is a weight.
  const otherValues = otherChains.map(chain => chain.numbers[0].value);
  return otherValues.length > 0
    && (first.value > 30 || first.value > 2 * Math.max(...otherValues));
}

// A group is one weight with its sets, such as 20lb 3x8. The weight is null if unknown.
function createGroup(weight, setCount, reps) {
  return { weight, setCount, reps: [reps] };
}

// Two numbers with an x: "3x8", "135x5" or "8x20lb".
function readPair(first, second, currentWeight, hasUnits, weightComesFirst, toWeight) {
  if (first.unit) return createGroup(toWeight(first), 1, second.value);
  if (second.unit) return createGroup(toWeight(second), 1, first.value);

  const weightIsUnknown = !hasUnits && !weightComesFirst;
  if (weightIsUnknown && first.value > 10) return createGroup(first.value, 1, second.value);
  if (weightIsUnknown && second.value > 50) return createGroup(second.value, 1, first.value);

  return createGroup(weightComesFirst ? currentWeight : null, first.value, second.value);
}

// Three numbers with x's: "20x3x8" or "3x8x20".
function readTriple(first, second, third, toWeight) {
  const weightIsLast = third.unit || (!first.unit && third.value > first.value);
  if (weightIsLast) {
    return createGroup(toWeight(third), first.value, second.value);
  }
  return createGroup(toWeight(first), second.value, third.value);
}

function buildSetGroups(chains, unit) {
  const hasUnits = chains.some(chain => chain.numbers.some(number => number.unit));
  const weightComesFirst = startsWithWeight(chains, hasUnits);
  const groups = [];
  let currentWeight = null;

  function toWeight(number) {
    const needsConverting = number.unit === 'lb' || number.unit === 'kg';
    return needsConverting ? convertWeight(number.value, number.unit, unit) : number.value;
  }

  for (let i = 0; i < chains.length; i++) {
    const { numbers, separator } = chains[i];
    const [first, second, third] = numbers;
    const lastGroup = groups[groups.length - 1];

    if (numbers.length > 3) {
      return { error: 'Too many x’s in a row. Try 20lb 3x8.' };
    }
    if (numbers.length === 3) {
      groups.push(readTriple(first, second, third, toWeight));
      continue;
    }
    if (numbers.length === 2) {
      groups.push(readPair(first, second, currentWeight, hasUnits, weightComesFirst, toWeight));
      continue;
    }

    // One number on its own is either a weight or a rep count.
    const isListedRep = separator === ',' || separator === '/';
    const isWeightAfterSets = !hasUnits && !weightComesFirst && !isListedRep
      && lastGroup && lastGroup.setCount > 1 && lastGroup.weight === null;
    const isWeight = first.unit || (i === 0 && weightComesFirst) || isWeightAfterSets;

    if (isWeight) {
      currentWeight = toWeight(first);
      if (!weightComesFirst) {
        // "3x8 20lb": this weight belongs to the sets already read.
        for (const group of groups) {
          if (group.weight === null) group.weight = currentWeight;
        }
      }
    } else if (lastGroup && lastGroup.setCount > 1) {
      lastGroup.reps.push(first.value); // the ",8,7" in "3x8,8,7"
    } else {
      groups.push(createGroup(weightComesFirst ? currentWeight : null, 1, first.value));
    }
  }

  return { groups };
}

/* ---------- Step 5: final list of sets ---------- */

function expandGroups(groups, unit, options) {
  const sets = [];
  let previousWeight = null;
  let usedLastWeight = false;

  for (const group of groups) {
    let weight = group.weight;
    if (weight === null) weight = previousWeight;
    if (weight === null && options.isBodyweight) weight = 0;
    if (weight === null && options.lastWeight !== null) {
      weight = convertWeight(options.lastWeight, options.unit, unit);
      usedLastWeight = true;
    }
    if (weight === null) {
      return { error: 'Add a weight, like 20lb 3x8, or bw for bodyweight.' };
    }
    if (weight > LIMITS.weight) {
      return { error: `That weight is over ${formatNumber(LIMITS.weight)}.` };
    }
    previousWeight = weight;

    if (!Number.isInteger(group.setCount) || group.setCount < 1 || group.setCount > LIMITS.sets) {
      return { error: `Sets should be a whole number from 1 to ${LIMITS.sets}.` };
    }
    if (group.reps.length > 1 && group.reps.length !== group.setCount) {
      return { error: `That is ${group.setCount} sets but ${group.reps.length} rep counts.` };
    }

    for (let i = 0; i < group.setCount; i++) {
      const reps = group.reps.length > 1 ? group.reps[i] : group.reps[0];
      if (!Number.isInteger(reps) || reps < 1 || reps > LIMITS.reps) {
        return { error: `Reps should be whole numbers from 1 to ${LIMITS.reps}.` };
      }
      sets.push({ weight: roundWeight(weight), reps });
    }
  }

  if (sets.length === 0) return { error: 'Add sets and reps, like 3x8.' };
  if (sets.length > LIMITS.setsPerLine) return { error: `That is more than ${LIMITS.setsPerLine} sets.` };
  return { sets, usedLastWeight };
}

/*
  Reads a whole line. Returns the result, or { error }, or { isEmpty: true }.
  options:
    unit          unit to use when none is typed ('lb' or 'kg')
    lastWeight    weight to use when none is typed, or null
    isBodyweight  true for exercises such as pull-ups
*/
function parseEntry(text, options) {
  if (!text.trim()) {
    return { isEmpty: true };
  }

  const { feeling, remainingText } = readFeeling(text);
  const effort = readAtSignEffort(cleanUpText(remainingText));

  const { chains, note, error: tokenError } = readTokens(effort.text);
  if (tokenError) return { error: tokenError };

  const typedUnit = chains
    .flatMap(chain => chain.numbers)
    .map(number => number.unit)
    .find(numberUnit => numberUnit === 'lb' || numberUnit === 'kg');
  const unit = typedUnit || options.unit;

  const { groups, error: groupError } = buildSetGroups(chains, unit);
  if (groupError) return { error: groupError };

  const { sets, usedLastWeight, error: setError } = expandGroups(groups, unit, options);
  if (setError) return { error: setError };

  return { sets, unit, feeling: feeling || effort.feeling, note, usedLastWeight };
}

/* ---------- Writing sets back as text ---------- */

// Puts neighbouring sets with the same weight together.
function groupByWeight(sets) {
  const groups = [];
  for (const { weight, reps } of sets) {
    const lastGroup = groups[groups.length - 1];
    if (lastGroup && lastGroup.weight === weight) {
      lastGroup.reps.push(reps);
    } else {
      groups.push({ weight, reps: [reps] });
    }
  }
  return groups;
}

function allEqual(list) {
  return list.every(item => item === list[0]);
}

// The opposite of parseEntry: turns sets back into text like "20lb 3x8".
function formatSets(sets, unit) {
  return groupByWeight(sets).map(({ weight, reps }) => {
    let weightText = `${weight}${unit}`;
    if (weight === 0) weightText = 'bw';
    if (weight < 0) weightText = `assisted ${-weight}${unit}`;
    const repsText = allEqual(reps) ? `${reps.length}x${reps[0]}` : reps.join(',');
    return `${weightText} ${repsText}`;
  }).join(', ');
}

/* ---------- Exercise name in a line ---------- */

// Words that belong to the number after them, as in "treadmill incline 2 20min".
const ENTRY_START = '(?:(?:assisted|weighted|incline|grade|speed|resistance|level|lvl)\\s+)?[+]?\\d';

// "lat pulldown 50kg 3x10" -> { name: 'lat pulldown', entry: '50kg 3x10' }
function splitNameFromLine(line) {
  const text = line.replace(/^[\s*•-]+/, '');
  let match = text.match(new RegExp(`^(.*?)[\\s:,-]*((?:${ENTRY_START}|\\bbw\\b|\\bbodyweight\\b).*)$`, 'i'));

  // "bodyweight squat 3x10": here "bodyweight" is part of the name.
  if (match && !match[1]) {
    match = text.match(new RegExp(`^(\\D*?)[\\s:,-]*(${ENTRY_START}.*)$`, 'i'));
  }
  if (!match) {
    return { name: text.replace(/[\s:]+$/, ''), entry: '' };
  }

  // In "pull-up -30lb 3x8", the minus sign means help, so it stays with the weight.
  const [, name, entry] = match;
  const hasMinusSign = /\s-$/.test(text.slice(0, text.length - entry.length));
  return { name: name.trim(), entry: hasMinusSign ? `-${entry}` : entry };
}
