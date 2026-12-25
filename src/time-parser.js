/*
  Reads typed lines for exercises measured in time or distance.

    parseDurationEntry   holds, such as "3x45s hard" or "25lb 3x1:00"
    parseCardioEntry     cardio, such as "20min 3km incline 2 easy"

  Each step takes the text it understands out of the line. Words that are left become
  the note, and numbers that are left are reported as a mistake.
*/

const UNKNOWN_WORDS_TO_SKIP = [...FILLER_WORDS, 'in', 'on', 'each', 'pace', 'speed', 'time', 'set', 'sets'];

// Finds the pattern in line.text, removes it, and returns the match (or null).
function takeFromLine(line, pattern) {
  const match = line.text.match(pattern);
  if (match) {
    line.text = line.text.replace(match[0], ' ');
  }
  return match;
}

// Writes every time as seconds: "1:30", "90 s" and "1min30s" all become "90sec".
function replaceTimes(text) {
  return text
    .replace(/(\d+):(\d{2})(?::(\d{2}))?(?!\d)/g, (match, first, second, third) => {
      const seconds = third === undefined
        ? Number(first) * 60 + Number(second)
        : Number(first) * 3600 + Number(second) * 60 + Number(third);
      return `${seconds}sec `;
    })
    // In "1m30s" the m means minutes. On its own, it means meters in a cardio line.
    .replace(/(\d)m(?=\d{1,2}\s*s)/g, '$1min')
    .replace(
      /(?:(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)(?![a-z])\s*)?(?:(\d+(?:\.\d+)?)\s*(?:minutes?|mins?)(?![a-z])\s*)?(?:(\d+(?:\.\d+)?)\s*(?:seconds?|secs?|s)(?![a-z]))?/g,
      (match, hours, minutes, seconds) => {
        if (!match) return match;
        const total = Number(hours || 0) * 3600 + Number(minutes || 0) * 60 + Number(seconds || 0);
        return `${Math.round(total)}sec `;
      },
    );
}

// Finishes reading: turns leftover words into a note, and rejects leftover numbers.
function readLeftovers(text, example) {
  const unknown = text.match(/[\d.]*\d[a-z]*|(?<![a-z])x(?![a-z])/);
  if (unknown) {
    return { error: `Not sure what “${unknown[0]}” means. Try ${example}.` };
  }
  const words = text.match(/[a-z'’]+/g) || [];
  return { note: words.filter(word => !UNKNOWN_WORDS_TO_SKIP.includes(word)).join(' ') };
}

function readFeelingAndEffort(text) {
  const { feeling, remainingText } = readFeeling(text);
  const effort = readAtSignEffort(cleanUpText(remainingText));
  return { feeling: feeling || effort.feeling, line: { text: effort.text } };
}

/* ---------- Holds ---------- */

// Returns a list of seconds, one per set.
function readHoldTimes(line) {
  const timeFirst = takeFromLine(line, /(\d+)sec\s*x\s*(\d+)(?!\d|\s*sec)/); // "45s x 3"
  const setsFirst = timeFirst ? null : takeFromLine(line, /(\d+)\s*x\s*(\d+)(?:\s*sec)?(?!\d)/); // "3x45s"

  const times = [];
  let time = takeFromLine(line, /(\d+)(?:\s*sec)?(?![\d.])/);
  while (time) {
    times.push(Number(time[1]));
    time = takeFromLine(line, /(\d+)(?:\s*sec)?(?![\d.])/);
  }
  if (!timeFirst && !setsFirst) {
    return { times };
  }

  const setCount = Number(timeFirst ? timeFirst[2] : setsFirst[1]);
  const seconds = Number(timeFirst ? timeFirst[1] : setsFirst[2]);
  if (setCount < 1 || setCount > LIMITS.sets) {
    return { error: `Sets should be a whole number from 1 to ${LIMITS.sets}.` };
  }
  if (times.length === 0) {
    return { times: Array(setCount).fill(seconds) };
  }
  if (times.length !== setCount - 1) {
    return { error: `That is ${setCount} sets but ${times.length + 1} times.` };
  }
  return { times: [seconds, ...times] }; // "3x45s, 40s, 30s"
}

function parseDurationEntry(text, options) {
  const { feeling, line } = readFeelingAndEffort(text);
  line.text = line.text.replace(/^\s*-/, ' ').replace(/\bbw\b/g, ' ');

  const weightMatch = takeFromLine(line, /\+?(\d+(?:\.\d+)?)(lb|kg)/);
  line.text = replaceTimes(line.text.replace(/(\d)\s*m(?![a-z])/g, '$1min'));

  const { times, error } = readHoldTimes(line);
  if (error) return { error };
  const { note, error: leftoverError } = readLeftovers(line.text, '3x45s');
  if (leftoverError) return { error: leftoverError };
  if (times.length === 0) return { error: 'Add a time, like 3x45s.' };

  const sets = times.map(duration => {
    const set = { duration };
    if (weightMatch) set.weight = Number(weightMatch[1]);
    return set;
  });
  if (!sets.every(set => isValidSet(set, 'duration'))) {
    return { error: 'Times should be from 1 second to 24 hours.' };
  }
  return { sets, unit: weightMatch ? weightMatch[2] : options.unit, feeling, note };
}

/* ---------- Cardio ---------- */

function readDistanceUnit(text) {
  if (text.startsWith('k')) return 'km';
  if (text.startsWith('mi')) return 'mi';
  return 'm';
}

// Reads "10km/h", "6 mph", "speed 6", or a pace such as "5:30/km".
function readSpeed(line, defaultUnit) {
  const pace = takeFromLine(line, /(\d+):(\d{2})\s*(?:min)?\s*(?:\/|per )\s*(km|mi)(?:les?)?(?![a-z])/);
  if (pace) {
    const secondsPerUnit = Number(pace[1]) * 60 + Number(pace[2]);
    return { speed: roundWeight(3600 / secondsPerUnit), speedUnit: `${pace[3]}/h` };
  }
  const speed = takeFromLine(line, /(\d+(?:\.\d+)?)\s*(km\s*\/\s*h|kmh|kph|mi\s*\/\s*h|mph)(?:r|our)?(?![a-z])/);
  if (speed) {
    return { speed: Number(speed[1]), speedUnit: speed[2].startsWith('k') ? 'km/h' : 'mi/h' };
  }
  const bareSpeed = takeFromLine(line, /speed\s*(\d+(?:\.\d+)?)(?![\d.]*\s*[a-z:])/);
  if (bareSpeed) {
    return { speed: Number(bareSpeed[1]), speedUnit: defaultUnit === 'lb' ? 'mi/h' : 'km/h' };
  }
  return {};
}

function readIncline(line) {
  const match = takeFromLine(line, /(?:incline|grade)\s*(?:of\s*)?(\d+(?:\.\d+)?)\s*%?/)
    || takeFromLine(line, /(\d+(?:\.\d+)?)\s*(?:%\s*(?:incline|grade)?|(?:incline|grade))/);
  return match ? { incline: Number(match[1]) } : {};
}

function readResistance(line) {
  const match = takeFromLine(line, /(?:resistance|level|lvl)\s*(?:of\s*)?(\d+(?:\.\d+)?)/)
    || takeFromLine(line, /(\d+(?:\.\d+)?)\s*resistance/);
  return match ? { resistance: Number(match[1]) } : {};
}

function readDistance(line) {
  const match = takeFromLine(line, /(\d+(?:\.\d+)?)\s*(kilomet(?:er|re)s?|km|k|miles?|mi|met(?:er|re)s?|m)(?![a-z])/);
  return match ? { distance: Number(match[1]), distanceUnit: readDistanceUnit(match[2]) } : {};
}

function readCardioTime(line) {
  line.text = replaceTimes(line.text);
  const match = takeFromLine(line, /(\d+)sec/);
  return match ? { duration: Number(match[1]) } : {};
}

function parseCardioEntry(text, options) {
  const { feeling, line } = readFeelingAndEffort(text);

  // "5x400m" is five intervals. Pace and speed are read first, because they contain times.
  const intervals = takeFromLine(line, /(\d+)\s*x\s*(?=\d)/);
  const setCount = intervals ? Number(intervals[1]) : 1;
  if (setCount < 1 || setCount > LIMITS.sets) {
    return { error: `Intervals should be a whole number from 1 to ${LIMITS.sets}.` };
  }
  const set = {
    ...readSpeed(line, options.unit),
    ...readIncline(line),
    ...readResistance(line),
    ...readCardioTime(line),
    ...readDistance(line),
  };

  const { note, error } = readLeftovers(line.text, '20min 3km');
  if (error) return { error };
  if (set.duration === undefined && set.distance === undefined) {
    return { error: 'Add a time or a distance, like 20min 3km.' };
  }
  if (!isValidSet(set, 'cardio')) {
    return { error: 'One of those numbers is too small or too large.' };
  }
  return { sets: Array.from({ length: setCount }, () => ({ ...set })), unit: options.unit, feeling, note };
}
