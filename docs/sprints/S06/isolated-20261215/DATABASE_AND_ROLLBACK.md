# Persistence and recovery

InfraPulse-Migrated • Sprint 06 • 15 December 2026 • Isolated demonstration on SQL Server 2022

DispatchShifts adds package, assignment extension, gate, milestone, shift, change, contractor, event and notice tables. FieldResources adds equipment and delivery records. A database trigger blocks updates and deletion of site_events. SQL foreign keys and unique constraints protect the references and actor operation IDs.

The demo bootstrap checks a fixed local instance, host, engine version, catalog naming convention and extended property. The dataset marker is written in the seeding transaction. On an existing installation Seed preserves business state. Reset rotates to a fresh database and archives the old local configuration. Schema downgrade and destructive rollback were not run. To restore an earlier demo, stop both servers, back up the current ignored operator configuration and restore the matching archived operator file under the same Windows identity. Verify the target before starting the matching binary.

```text
Catalog|SqlMajor
-------|--------
InfraPulse_S06_Demo_0fc0e004|16
metric|total
------|-----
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
violation|failures
---------|--------
assignment mismatch|0
invalid receipt|0
invalid edge|0
shift sequence|0
bad correction|0
wrong event grant|0
bad start|0
duplicate notice|0
over scope|0
project_code|budget|allocated|unallocated
------------|------|---------|-----------
IP-MUM-2026-001|25000000.00|21000000.00|4000000.00
ItemId|Quantity|State|AuthorId|SupervisorId|IdleMinutes
------|--------|-----|--------|------------|-----------
P01-A1-0|42.00|Returned|vijay|farah|30
P01-A1-0|40.00|Confirmed|vijay|farah|30
ActorId|Action|Version|Status
-------|------|-------|------
arun|assign|2|200
vijay|accept|3|200
vijay|start|4|200
vijay|receive|5|200
vijay|report|6|200
farah|return|7|200
vijay|report|8|200
farah|confirm|9|200
vijay|propose|10|200
sana|reject|11|200
vijay|pause|12|200
vijay|resume|13|200
role|accounts
----|--------
FIELD_ENGINEER|12
FINANCE_OFFICER|12
PLATFORM_ADMIN|2
PROJECT_MANAGER|12
VENDOR|25
```
