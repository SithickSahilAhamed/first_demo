# Seed and reproducibility

InfraPulse-Migrated • Sprint 06 • 15 December 2026 • Isolated demonstration on SQL Server 2022

DemoDataSeeder builds synthetic users, parties, projects, package prices, map boundaries, illustrative permits, bookings and a staged sequence under an explicit QA flag. It submits assignments, acceptances, starts, deliveries and shifts through DispatchService.Apply in a serializable transaction. The initial deterministic date is stored with the local configuration. IDs and offsets reproduce the scenario. Salts, signing keys and credentials are intentionally random.

The second invocation against the populated database returned “Dataset already installed. No changes.” The Reset mode created a separate catalog and preserved the earlier catalog. The account guide shows the granted projects and synthetic aliases. None of the initial booking references assert real permit authority. The printed SQL counts include the subsequent browser actions.

SQL record|Count
---|---
organisations|6
departments|12
projects|20
users|63
vendors|25
zones|116
equipment|61
material deliveries|110
workers|100
packages|43
assignments|249
dependencies|135
milestones|500
shift submissions|438
returned|19
confirmed|400
notifications|2005
audit events|1584
scope changes|1
evidence|0
inspection reviews|0
measurements|0
payment requests|0
transactions|0

The checkout started at e95201a with local changes. This is an isolated QA implementation. Live starts remain closed. Sprint 05 site code and a spatial migration arrived during the run. The demonstration uses its own segment package and booking data, without an approved live work-order snapshot, issuing-authority permit or full production spatial decision. No production readiness claim follows from these tests.

There is no independent technical release, receiving-party approval, certification, claim or settlement result in this dataset. Zero records at those stages are deliberate. No financial instruction, message or site image was sent externally.
