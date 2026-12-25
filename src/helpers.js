// Numbers, dates and simple checks. Nothing here touches the page.

function createId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

// Rounds to two decimals, so 0.1 + 0.2 becomes 0.3.
function roundWeight(number) {
  return Math.round(number * 100) / 100;
}

function formatNumber(number) {
  return roundWeight(number).toLocaleString();
}

function isNumberBetween(value, min, max) {
  return typeof value === 'number' && value >= min && value <= max;
}

/* ---------- Dates ---------- */
// Days are stored as text like "2026-12-24", using the local time zone.

function dateToText(date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function textToDate(text) {
  const [year, month, day] = text.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function getToday() {
  return dateToText(new Date());
}

function addDays(dayText, amount) {
  const date = textToDate(dayText);
  date.setDate(date.getDate() + amount);
  return dateToText(date);
}

// "Dec 24", or "Dec 24, 2025" when it is not this year.
function formatShortDate(dayText) {
  const options = { month: 'short', day: 'numeric' };
  const isThisYear = dayText.slice(0, 4) === getToday().slice(0, 4);
  if (!isThisYear) {
    options.year = 'numeric';
  }
  return textToDate(dayText).toLocaleDateString(undefined, options);
}
