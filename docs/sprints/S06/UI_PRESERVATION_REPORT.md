# Interface comparison

InfraPulse · Team DevSpark · 16 December 2026 · Local QA only

Angular, existing register components, forms, typography, navigation hierarchy and Leaflet remain in use. No stylesheet or dependency change appears in the source delta. Added entry points connect Work allocation, My work, assignment detail and site pages to execution and delivery. A new public route serves published notices. The separate dispatch demo remains available under its previous conditions.

## Existing page comparison
Chromium captured seven existing pages before the workflow changes and again after the production build. Each pair has the same dimensions. The counts use exact unequal pixels across channels. Background state, changing records and new actions can all affect these numbers. Header, sidebar, dialog and Leaflet areas were masked. This comparison excludes those areas. External tile loading was blocked by the harness.

| Page | Changed pixels | Compared pixels | Share |
|---|---|---|---|
| my-work | 1555 | 1075200 | 0.1446% |
| orders | 0 | 1075200 | 0.0000% |
| overview | 60 | 1075200 | 0.0056% |
| permits | 1663 | 1075200 | 0.1547% |
| reservations | 339 | 1075200 | 0.0315% |
| work-allocation | 1607 | 1075200 | 0.1495% |
| work-dependencies | 1627 | 1075200 | 0.1513% |

See comparison.csv and the matching before-* and after-* PNGs. See MOBILE_MATRIX.csv for six viewport checks and seven executed shifts. The automated limit was one CSS pixel of horizontal excess. The screenshot checks give an upper bound. A separate Walk run on port 4270 recorded zero pixels of horizontal excess at all six widths on the 40 m assignment. Enter and Space opened and closed history. At 390 px the focused delivery link opened the same assignment by keyboard and ₹76,000 persisted on browser reload. This does not establish keyboard-only focus traversal. Physical camera, complete keyboard order, screen-reader behaviour and a manual visual review of all roles remain open. Some sessions produced a 400 refresh response before sign-in. Login and subsequent navigation succeeded. Expected 422 responses appear in negative runs. No captured page exception appeared in the successful final run.

Evidence is under `qa-evidence/s06/day1/` from the project or archive root. Earlier standalone demo notes are kept separately in the working tree.
