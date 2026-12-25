# Lift log

A workout tracker that works like a markdown note. Type what you did next to an exercise, and the app turns it into weight, sets, reps and how it felt.

```
# Thursday, December 24

- Back squat       185lb 3x8 hard
- Bench press      135 8,8,7
- Pull-up          3x10 easy
```

It then suggests your next session and draws a graph for each exercise.

## Features

- **Your own split.** Create training days such as Push, Pull and Legs from your own exercises.
- **A new session every day.** Train twice? Start a second one. Look back at any past session, or continue it.
- **Built-in exercises.** Search over 200 exercises by name, muscle, equipment or type, or make your own.
- **One line per exercise.** There are no forms to fill in.
- **More than weights.** Log bodyweight exercises, holds and cardio too.
- **Feeling.** Mark each exercise as easy, good, hard or max, by typing it or clicking it.
- **Suggestions.** See what to lift next, and why.
- **Graphs.** See every exercise on one page, with dots colored by feeling.
- **On your phone.** Add it to an iPhone Home Screen and use it without internet.
- **Private.** Your log stays in your browser. There is no account and no server.

## Technology

Plain HTML, CSS and JavaScript, with no libraries or build step. The built-in exercises are in a JSON file. Graphs are drawn as SVG, and data is kept in the browser's `localStorage`.

## Getting started

There is nothing to install except a small local server. With Python installed, run this in the project folder:

```
python -m http.server 8000
```

Then open <http://localhost:8000> in a recent version of Chrome, Edge, Firefox or Safari. The app also works on GitHub Pages.

You can open `index.html` directly from disk too, but browsers do not let such a page load a JSON file. Logging and your own exercises still work, but the built-in list is missing. A page opened from disk also keeps its own log, separate from the one on the local server.

## Installing it on an iPhone

The app has to be hosted at an `https` address first, such as GitHub Pages. Then, on the iPhone:

1. Open the address in Safari.
2. Tap the share button, then **Add to Home Screen**.
3. Open Lift log from the Home Screen once while online, so it can save its files.

After that it opens without internet. When you are online, it loads the newest version by itself.

The Home Screen app keeps its own log, separate from Safari and from your computer. Use **export backup** and **import backup** to move a log across.

This is a progressive web app: a website with a manifest (its name and icons) and a service worker (a script that keeps a saved copy of its files). It is not in the App Store.

## What you can type

| You type | The app reads |
| --- | --- |
| `20lb 3x8` | 3 sets of 8 at 20 lb |
| `3x8 @ 20kg` | 3 sets of 8 at 20 kg |
| `20lb 8,8,7` | Sets of 8, 8 and 7 at 20 lb |
| `135lb 1x5, 185lb 3x5` | A warm-up set, then 3 sets of 5 |
| `3x8` | The same weight as last time, or bodyweight for exercises like pull-ups |
| `bw+25lb 3x5` | Bodyweight plus 25 lb |
| `20lb 3x8 hard` | Same as the first row, and it felt hard |
| `20lb 3x8 rpe 9` | Same, using a 1 to 10 effort score |
| `20lb 3x8 hard elbow pain` | Same, and "elbow pain" is kept as a note |

Some exercises measure something else:

| Exercise | You type | The app reads |
| --- | --- | --- |
| Pull-up | `assisted 30lb 3x8` | 30 lb of help from a band or machine |
| Plank | `3x45s` | 3 holds of 45 seconds |
| Plank | `25lb 3x1:00` | 3 holds of a minute with 25 lb |
| Running | `25:30 5km` | 5 km in 25 minutes 30 seconds |
| Running | `5x400m` | 5 intervals of 400 meters |
| Treadmill run | `20min 6mph incline 2` | Time, speed and incline |
| Stationary bike | `15min level 8` | Time and resistance |

Feelings, effort scores and notes work on all of them.

To add an exercise, use the last line: `lat pulldown 50lb 3x10`.

To edit or delete a session, change or clear its line. Use **← earlier** or click a date in the history to open another session.

## Exercises

Click **find or make an exercise** to search the built-in list and add exercises to a training day. Common short names work too, such as `rdl` or `ohp`.

If something is missing, click **make your own**. Only a name and what it measures are needed. You can edit it later, but what it measures is fixed once you have logged it.

The built-in list is in `data/exercises.json`. Each exercise looks like this:

```json
{
  "id": "lat-pulldown",
  "name": "Lat pulldown",
  "aliases": ["pulldown", "cable pulldown"],
  "primaryMuscles": ["back"],
  "secondaryMuscles": ["biceps"],
  "equipment": "cable",
  "type": "strength",
  "tracking": "weight-reps"
}
```

`tracking` is `weight-reps`, `bodyweight-reps`, `duration` or `cardio`. Do not change an `id` once it is in use, because saved logs refer to it.

## Sessions

Each day starts a new session, and lines are saved as you finish them. If you train more than once a day, click **+ new session** for a separate one.

Older sessions are listed under **Sessions**:

- Click a session to see what you did, without leaving the one you are in.
- Click **continue** to open it again. Anything you add is saved to that session.

## Your split

Click **make your own split** and write each training day as a heading, with its exercises below:

```
# Push
- Bench press
- Overhead press 3x5-8

# Pull
- Deadlift
- Pull-up
```

- You can have as many days as you like, and an exercise can be in more than one.
- A goal such as `3x5-8` is optional. Holds and cardio do not use one.
- Exercises the app does not know yet are created for you.
- Each new session opens on the next training day in your split. Click another day to switch, or **everything** to see all exercises.
- You can log an extra exercise on any day. Click **add to Push** to keep it in that day.

## How suggestions work

Exercises with reps have a goal, such as `3x5-8 +5lb`: 3 sets of 5 to 8 reps, going up 5 lb at a time. The app sets it from your first session. Click the exercise name to change it.

| Last session | Next session |
| --- | --- |
| Every set reached the top of the range | Add weight |
| The same, and it felt easy | Add twice as much weight |
| The same, and it felt max | Repeat it once, then add weight |
| Inside the range | Add 1 rep per set, 2 if easy, 0 if max |
| Below the range three times in a row | Drop about 10% |

For assisted exercises, adding weight means using less help.

Holds go up by 5 seconds a set. Cardio goes up by about 5% at the same pace. An easy session doubles the increase, and a max session repeats it.

These are simple rules, not medical or coaching advice.

## Project structure

```
index.html               The page
manifest.webmanifest     Name, colors and icons for the installed app
service-worker.js        Saves the app's files for offline use
assets/                  Icons for the browser tab and Home Screen
data/exercises.json      Built-in exercises
styles/main.css          Colors and layout

src/                     Rules and data (these never touch the page)
  config.js              Limits and default values
  helpers.js             Dates and numbers
  parser.js              Turns typed text into weight, sets, reps and feeling
  time-parser.js         The same for holds and cardio
  tracking.js            What each kind of exercise measures, and how to show it
  catalog.js             Loads and searches the built-in exercises
  progression.js         Works out the next session
  exercises.js           Exercises, goals and units
  sessions.js            Finds and saves sessions
  splits.js              Training days
  storage.js             Loads, checks and saves the log
  sample-data.js         Made-up sessions for trying the app

src/                     The page
  page-helpers.js        Finding elements and showing messages
  exercise-list.js       The list you type in
  exercise-picker.js     Finding exercises and making your own
  split-editor.js        Training day buttons and the split editor
  session-list.js        Past sessions
  charts.js              Graphs
  app.js                 Starts the app

tests/                   Tests for the rules and data
```

## Running the tests

Start the local server and open <http://localhost:8000/tests/tests.html>. The page lists each test and how many passed. Without the server, the tests for the built-in list are skipped.

## Your data

The log is saved in your browser's `localStorage`, so clearing your browser data deletes it. Use **export backup** to save a copy, and **import backup** to load it on another device.

## Security

- The app has no accounts, passwords, tracking or outside services, and it never sends your log anywhere.
- Names, notes and imported backups are treated as untrusted. Text is escaped before it is shown, and a backup is checked in full before it replaces anything.
- A Content Security Policy in `index.html` tells the browser to run only the app's own files.
- Your log and its backups are not encrypted. Anyone who can use your unlocked device can read them.
- GitHub Pages sites under the same username share browser storage, so only publish projects you trust there.

## How this was built

Built with Claude Code, an AI coding assistant. I set the requirements and made the main design decisions.

The app itself does not use AI. It reads what you type with fixed rules.
