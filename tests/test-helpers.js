// Compares values and lists the results on tests.html.

// The tests share browser storage with the app, so saving here would replace your real log.
saveState = () => {};

const results = [];
let failedCount = 0;

// Puts object fields in alphabetical order, so only their values are compared.
function toComparableText(value) {
  return JSON.stringify(value, (key, item) => {
    const isPlainObject = item !== null && typeof item === 'object' && !Array.isArray(item);
    return isPlainObject ? Object.fromEntries(Object.entries(item).sort()) : item;
  });
}

// Compares two values and records whether they match.
function check(name, actual, expected) {
  const passed = toComparableText(actual) === toComparableText(expected);
  if (passed) {
    results.push(`PASS ${name}`);
  } else {
    failedCount += 1;
    results.push(`FAIL ${name}\n  expected ${JSON.stringify(expected)}\n  but got  ${JSON.stringify(actual)}`);
  }
}

// Call this after the last test.
function showResults() {
  const passedCount = results.length - failedCount;
  document.title = failedCount === 0 ? 'All tests passed' : `Tests failed: ${failedCount}`;
  document.getElementById('results').textContent = `${results.join('\n')}\n\n${passedCount} of ${results.length} passed`;
}
