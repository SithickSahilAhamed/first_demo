# Language selection

Use the language menu on the login page, in the workspace header or in public services. English is the default. हिन्दी and தமிழ் are the other choices. The browser stores the language on the current site under `infrapulse.language`. Selection persists across logins on that browser, including shared devices.

The Angular renderer uses `frontend/src/i18n/messages.js` for registered UI phrases and `language.js` for exact matching, counts and labels. Unrecognized text falls back to its source. Use `translate:'no'` for verbatim text and explicit values for form options. The photo guide uses `pages/crew.js`. The standalone offline page reads the same preference from `frontend/public/field/reader.js`. No external translation service is used.

On the single-example demo run `node tests/languages.mjs` for sign-in, selection persistence, role navigation, public pages and search. Set UX_SNAPSHOTS to 1 to save screenshots. Run `node tests/draft-languages.mjs` to exercise offline language selection and locking, and `node tests/one-demo.mjs` to check the four default English role logins before advancing the demo assignment.

The translations cover common navigation, role instructions, main dashboard and selected operational screens. Some detailed forms, server messages and third-party labels remain in English. Source documents and stored data are not rewritten. Native-speaker review is still recommended.
