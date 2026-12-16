# API and integration boundaries

InfraPulse · Team DevSpark · 16 December 2026 · Local QA only

## Existing route bindings
`GET /api/v1/execution?projectId=…` serves the scoped shift brief. `POST /api/v1/execution/{operation}` uses the existing delegation, step-up proof, revision and operation headers. The supported operations are listed below.

- Allocation uses allocate or /api/v1/work-assignments/from-reservation. The legacy date-only endpoint remains guarded. /work-assignments/validate can locate one matching reservation. The full eligibility check runs at write time.
- Sequence controls use link, revise-link, unlink, replan, freeze and clear. Project and work-type rules remain active alongside item links.
- Contractor controls use accept, reject, check, start, pause, resume and submit. The fresh decision records the current reservation, order and boundary revisions. Denied starts return an error envelope and a saved action where applicable.
- Shift controls use draft, report, correct, confirm and return. Scope decisions use quote, decline and authorise.
- `GET /api/v1/delivery` and `GET /api/v1/delivery/original` expose permitted history and protected originals. `POST /api/v1/delivery/capture` forwards photo bytes to the existing FastAPI endpoint. `POST /api/v1/delivery/record` records an explicit decision kind. Decision authorization is enforced per command. Financial rehearsal requires the QA target.
- `GET /api/v1/community`, `POST /api/v1/community` and `POST /api/v1/community/track` are deliberately public in the pilot. Tracking discloses only status. The separate demo credential handler is disabled.
- Recheck errors after reload. 403 or 404 indicates missing access or a hidden record. 409 indicates a stale, duplicate or incompatible transition. 422 covers failed business conditions. 503 covers transient failure or the test rollback. Configuration of QA services belongs in scripts/DayOne.ps1.

Evidence is under `qa-evidence/s06/day1/` from the project or archive root. Earlier standalone demo notes are kept separately in the working tree.
