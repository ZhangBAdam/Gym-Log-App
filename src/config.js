// Values you may want to change, kept in one place.

const STORAGE_KEY = 'lift-log-v2';
const OLD_STORAGE_KEY = 'lift-log-v1';

// Largest values the app accepts. They catch typing mistakes and damaged backups.
const LIMITS = {
  nameLength: 40,
  weight: 2000,
  helpWeight: 500,
  reps: 200,
  sets: 20,
  setsPerLine: 40,
  minStep: 0.25,
  maxStep: 100,
  barWeight: 100,
  seconds: 24 * 60 * 60,
  distance: 100000, // meters are the smallest unit
  speed: 200,
  incline: 100,
  resistance: 1000,
};

// The built-in exercises. The path starts from the folder of index.html.
const CATALOG_PATH = 'data/exercises.json';
const CHOICES_PER_PAGE = 12;

// Used for new exercises, before you set a goal.
const DEFAULT_GOAL = { sets: 3, minReps: 8, maxReps: 12 };
const DEFAULT_EQUIPMENT = {
  lb: { step: 5, barWeight: 45 },
  kg: { step: 2.5, barWeight: 20 },
};

// The first session sets the goal: 3x8 becomes 3x8-11 with a range of 3.
const DEFAULT_REP_RANGE = 3;

// How much longer to go next time. An easy session counts double.
const HOLD_STEP_SECONDS = 5;
const CARDIO_STEP = 0.05;

// Browsers keep about 5 MB per site, so a larger backup could not be saved anyway.
const MAX_BACKUP_BYTES = 5 * 1024 * 1024;

const SESSIONS_PER_PAGE = 7;

const DEFAULT_CHART_DAYS = 90;

const MESSAGE_MILLISECONDS = 5000;
const UNDO_MILLISECONDS = 9000;
