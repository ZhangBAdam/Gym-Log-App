# Development guidelines

This project is being developed by a first-year Biomedical Engineering student as a personal learning and portfolio project. Prioritize readable, maintainable, conventional software engineering practices over rapid feature implementation.

## Code quality

- Follow standard industry conventions for the languages and frameworks being used.
- Use descriptive variable, function and file names.
- Write small functions with clearly defined responsibilities.
- Avoid unnecessarily complex syntax, abstractions and design patterns.
- Follow DRY, KISS and separation of concerns principles without overengineering.
- Use consistent indentation, formatting and naming conventions.
- Avoid hardcoded values where configurable constants would be appropriate.
- Remove unused code, redundant comments and unnecessary dependencies.
- Write comments explaining why non-obvious decisions were made, rather than restating what the code does.

## Project architecture

- Separate UI, styling, business logic, data storage and input parsing.
- Organize files and directories according to their responsibilities.
- Avoid monolithic files, but do not create unnecessary files merely to make the project appear more sophisticated.
- Design reusable components where appropriate.
- Consider future mobile and iOS support when making architectural decisions.
- Explain and justify significant architectural decisions before implementing them.

## Testing and reliability

- Write meaningful tests for core application logic.
- Cover edge cases and invalid user inputs.
- Run existing tests after implementing changes.
- Preserve existing user data and functionality when refactoring.
- Do not claim that functionality has been tested unless it actually has.

## GitHub and documentation

- Maintain a professional README.md with project description, features, technology stack, installation instructions and project structure.
- Maintain an appropriate .gitignore.
- Never commit API keys, credentials or personal data.
- Keep changes small, logically grouped and suitable for meaningful Git commits.
- Keep documentation consistent with the actual implementation.

## Learning objectives

- Write code that a beginner developer can reasonably understand and explain.
- Explain new technologies and unfamiliar programming concepts when introducing them.
- Summarize significant changes and identify the files affected.
- Do not introduce unnecessary frameworks or dependencies.
- Do not make major technology decisions without discussing the alternatives with me.

The objective is not to disguise AI-generated code. The objective is to produce genuinely high-quality software that I understand and can independently maintain.

# Project notes

- The README describes the features and lists what each file does.
- Run the app and `tests/tests.html` through a local server (see the README). Opened directly from disk, everything works except the built-in exercise list.
- Rules and data files must not use the page (`document`, `getElement`, `showMessage`). This keeps them testable and reusable, for example in a future iOS app.
- Files are plain scripts, not ES modules, so the page still works when `index.html` is opened directly from disk. They share global names, so every function name must be unique, and new files must be added to `index.html` (and to `tests/tests.html` if tested).
- The log is stored under `STORAGE_KEY` in `src/config.js`. If its format changes, update `readLog` in `src/storage.js` so older logs still open, and add a test for it.
- `data/exercises.json` is read-only. Never change the `id` of an exercise, because saved logs refer to it. The user's own copies and custom exercises are in `state.exercises`.
- What an exercise measures is its `tracking` type. `src/tracking.js` is the one place that picks the parser, text and graph for each type.
- New files the app needs must also be added to `APP_FILES` in `service-worker.js`, or they will be missing offline. A test checks this.
- Pass any text that did not come from our own code through `escapeHtml` before putting it in HTML, or use `textContent`. The security policy in `index.html` also blocks inline scripts, inline styles and outside services.
- Tests must never save. `tests/test-helpers.js` turns `saveState` off, because the test page shares its storage with the real log.
- A "session" on the page is called a workout in the code. Its id is explained at the top of `src/sessions.js`.
