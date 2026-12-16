# SQL verification

InfraPulse-Migrated • Sprint 06 • 15 December 2026 • Isolated demonstration on SQL Server 2022

scripts/s06.sql checks the fixture marker, relationships, event ordering, grant actors, notice uniqueness, scope and the flagship budget. DBCC CHECKCONSTRAINTS runs with all constraints and no informational rows. No violation rows were returned. These checks do not cover the tables with zero activity.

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
