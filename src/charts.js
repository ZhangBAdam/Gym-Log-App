// One graph per exercise. Dots are colored by how the session felt.

const CHART_HEIGHT = 170;
const CHART_MARGIN = { top: 12, right: 14, bottom: 26, left: 48 };

let shownDayCount = DEFAULT_CHART_DAYS;  // how many days the graphs show; 0 means all
let charts = [];

/* ---------- Choosing what to show ---------- */

function createChart(exercise, firstDay) {
  const sessions = getSessions(exercise);
  const measure = getMeasure(exercise, sessions);
  const points = sessions
    .filter(session => session.date >= firstDay)
    .map(session => ({ session, value: measure.getValue(session.sets) }))
    .filter(point => point.value !== null);
  return { exercise, sessions, measure, points };
}

function getChartSummary({ points, measure }) {
  if (points.length === 0) return 'Nothing in this time range.';
  if (points.length === 1) return measure.label;

  const firstPoint = points[0];
  const lastPoint = points[points.length - 1];
  const change = lastPoint.value - firstPoint.value;
  let sign = '';
  if (change > 0) sign = '+';
  if (change < 0) sign = '−';
  const changeText = `${sign}${measure.format(Math.abs(change))}`;
  return `${measure.label}, ${changeText} since ${formatShortDate(firstPoint.session.date)}`;
}

/* ---------- Building the page ---------- */

function createChartHtml(chart, isHistoryOpen) {
  const { exercise, sessions, points, measure } = chart;
  const name = escapeHtml(exercise.name);
  const summary = getChartSummary(chart);
  const latest = points.length > 0
    ? measure.format(points[points.length - 1].value)
    : '';
  const historyItems = [...sessions].reverse().map(session => {
    // Use the original session, so the text keeps the unit it was logged in.
    const original = state.sessions.find(other => other.id === session.id);
    return `<li>- <button data-workout-id="${session.workoutId}">${formatWorkoutName(session.workoutId)}</button>
      ${escapeHtml(getSessionText(original))}</li>`;
  }).join('');

  return `
    <div class="chart" data-id="${escapeHtml(exercise.id)}">
      <div class="chart-title"><h3>${name}</h3><b>${latest}</b></div>
      <svg tabindex="0" role="img" ${points.length === 0 ? 'hidden' : ''}
        aria-label="${name}: ${summary}. Use the arrow keys to read each session."></svg>
      <p class="chart-text" aria-live="polite">${summary}</p>
      <details ${isHistoryOpen ? 'open' : ''}>
        <summary>history (${sessions.length})</summary>
        <ul>${historyItems}</ul>
      </details>
    </div>`;
}

function renderCharts() {
  const hasSessions = state.sessions.length > 0;
  getElement('no-sessions').hidden = hasSessions;
  getElement('feeling-key').hidden = !hasSessions;
  getElement('ranges').hidden = !hasSessions;
  getElement('sample-note').hidden = !state.sessions.some(session => session.isSample);
  for (const button of getElement('ranges').children) {
    button.setAttribute('aria-pressed', Number(button.dataset.days) === shownDayCount);
  }

  // Remember which histories are open, because the HTML is replaced below.
  const openIds = [...document.querySelectorAll('.chart details[open]')]
    .map(details => details.closest('.chart').dataset.id);

  const firstDay = shownDayCount > 0 ? addDays(getToday(), -shownDayCount) : '';
  charts = state.exercises
    .map(exercise => createChart(exercise, firstDay))
    .filter(chart => chart.sessions.length > 0);

  getElement('charts').innerHTML = charts
    .map(chart => createChartHtml(chart, openIds.includes(chart.exercise.id)))
    .join('');
  drawAllCharts();
}

/* ---------- Drawing ---------- */

// Picks round axis numbers, such as 180, 190, 200.
function getAxisTicks(values, wholeNumbersOnly) {
  const lowest = Math.min(...values);
  const highest = Math.max(...values);
  const range = Math.max(highest - lowest, highest * 0.05, 2);

  const power = 10 ** Math.floor(Math.log10(range / 3));
  let step = [1, 2, 5, 10].map(size => size * power).find(size => range / size <= 3.01);
  if (wholeNumbersOnly) step = Math.max(1, step);

  const start = Math.floor(lowest / step) * step;
  let end = Math.ceil(highest / step) * step;
  if (end === start) end += step;

  const ticks = [];
  for (let tick = start; tick <= end + step / 100; tick += step) {
    ticks.push(roundWeight(tick));
  }
  return ticks;
}

function drawAllCharts() {
  // All graphs share the same first and last session, so they can be compared.
  const workoutIds = charts
    .flatMap(chart => chart.points.map(point => point.session.workoutId))
    .sort(compareWorkoutIds);
  const elements = getElement('charts').children;

  charts.forEach((chart, index) => {
    chart.svg = elements[index].querySelector('svg');
    chart.text = elements[index].querySelector('.chart-text');
    if (chart.points.length > 0) {
      drawChart(chart, workoutIds[0], workoutIds[workoutIds.length - 1]);
    }
  });
}

// Several sessions on one day are spread out over it, so their dots do not overlap.
function getWorkoutTime(workoutId) {
  const spacing = 6 * 60 * 60 * 1000; // six hours in milliseconds
  const startOfDay = textToDate(getWorkoutDate(workoutId)).getTime();
  return startOfDay + (getWorkoutNumber(workoutId) - 1) * spacing;
}

function drawChart(chart, firstWorkoutId, lastWorkoutId) {
  const width = chart.svg.clientWidth;
  const left = CHART_MARGIN.left;
  const right = width - CHART_MARGIN.right;
  const top = CHART_MARGIN.top;
  const bottom = CHART_HEIGHT - CHART_MARGIN.bottom;

  const ticks = getAxisTicks(chart.points.map(point => point.value), chart.measure.wholeNumbers);
  const lowest = ticks[0];
  const highest = ticks[ticks.length - 1];
  const startTime = getWorkoutTime(firstWorkoutId);
  const endTime = getWorkoutTime(lastWorkoutId);

  function getX(workoutId) {
    if (startTime === endTime) return (left + right) / 2;
    const progress = (getWorkoutTime(workoutId) - startTime) / (endTime - startTime);
    return left + 6 + progress * (right - left - 12);
  }
  function getY(value) {
    return bottom - ((value - lowest) / (highest - lowest)) * (bottom - top);
  }

  for (const point of chart.points) {
    point.x = getX(point.session.workoutId);
    point.y = getY(point.value);
  }

  const gridLines = ticks.map(tick => `
    <line x1="${left}" x2="${right}" y1="${getY(tick)}" y2="${getY(tick)}" stroke="var(--line)" />
    <text x="${left - 8}" y="${getY(tick) + 4}" text-anchor="end">${chart.measure.formatTick(tick)}</text>`);

  const labelY = CHART_HEIGHT - 6;
  const firstDay = getWorkoutDate(firstWorkoutId);
  const lastDay = getWorkoutDate(lastWorkoutId);
  const dayLabels = firstDay === lastDay
    ? `<text x="${(left + right) / 2}" y="${labelY}" text-anchor="middle">${formatShortDate(firstDay)}</text>`
    : `<text x="${left}" y="${labelY}">${formatShortDate(firstDay)}</text>
       <text x="${right}" y="${labelY}" text-anchor="end">${formatShortDate(lastDay)}</text>`;

  const linePoints = chart.points.map(point => `${point.x},${point.y}`).join(' ');
  const dots = chart.points.map(({ x, y, session }) => (session.feeling
    ? `<circle cx="${x}" cy="${y}" r="5" fill="var(--${session.feeling})" stroke="var(--background)" stroke-width="2" />`
    : `<circle cx="${x}" cy="${y}" r="4" fill="var(--background)" stroke="var(--edge)" stroke-width="2" />`));

  chart.svg.innerHTML = `
    ${gridLines.join('')}
    ${dayLabels}
    <polyline points="${linePoints}" fill="none" stroke="var(--edge)" stroke-width="2" />
    <line class="marker" y1="${top}" y2="${bottom}" stroke="var(--edge)" visibility="hidden" />
    ${dots.join('')}`;
  chart.selectedIndex = null;
}

/* ---------- Reading a point ---------- */

// Shows one session under the graph. Pass null to go back to the summary.
function selectPoint(chart, index) {
  const marker = chart.svg.querySelector('.marker');
  chart.selectedIndex = index;
  if (index === null) {
    marker.setAttribute('visibility', 'hidden');
    chart.text.textContent = getChartSummary(chart);
    return;
  }

  const { session, value, x } = chart.points[index];
  const original = state.sessions.find(other => other.id === session.id);
  marker.setAttribute('x1', x);
  marker.setAttribute('x2', x);
  marker.setAttribute('visibility', 'visible');
  chart.text.textContent = `${formatWorkoutName(session.workoutId)}: ${chart.measure.format(value)}, from ${getSessionText(original)}`;
}

function findChart(event) {
  const svg = event.target.closest('svg');
  return charts.find(chart => svg && chart.svg === svg);
}

function handleChartPointer(event) {
  const chart = findChart(event);
  if (!chart) {
    return;
  }
  const pointerX = event.clientX - chart.svg.getBoundingClientRect().left;
  const distances = chart.points.map(point => Math.abs(point.x - pointerX));
  selectPoint(chart, distances.indexOf(Math.min(...distances)));
}

function handleChartLeave(event) {
  const chart = findChart(event);
  if (chart && !chart.svg.contains(event.relatedTarget)) {
    selectPoint(chart, null);
  }
}

function handleChartKeydown(event) {
  const chart = findChart(event);
  if (!chart || !['ArrowLeft', 'ArrowRight'].includes(event.key)) {
    return;
  }
  event.preventDefault();
  const lastIndex = chart.points.length - 1;
  if (chart.selectedIndex === null) {
    selectPoint(chart, lastIndex);
    return;
  }
  const direction = event.key === 'ArrowLeft' ? -1 : 1;
  selectPoint(chart, Math.max(0, Math.min(lastIndex, chart.selectedIndex + direction)));
}

function setUpCharts() {
  const container = getElement('charts');
  container.addEventListener('pointermove', handleChartPointer);
  container.addEventListener('pointerdown', handleChartPointer);
  container.addEventListener('pointerout', handleChartLeave);
  container.addEventListener('focusout', handleChartLeave);
  container.addEventListener('keydown', handleChartKeydown);

  // Clicking a date in the history opens that session for editing.
  container.addEventListener('click', event => {
    const button = event.target.closest('[data-workout-id]');
    if (button) {
      const exerciseId = button.closest('.chart').dataset.id;
      showWorkout(button.dataset.workoutId);
      getRow(exerciseId).querySelector('.entry').focus();
    }
  });

  getElement('ranges').addEventListener('click', event => {
    if (event.target.dataset.days) {
      shownDayCount = Number(event.target.dataset.days);
      renderCharts();
    }
  });

  window.addEventListener('resize', drawAllCharts);
}
