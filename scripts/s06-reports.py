"""Build reports only from the local QA catalog and the captured test evidence."""
from pathlib import Path
import json, zipfile, re, subprocess, hashlib
root=Path(__file__).resolve().parents[1]
ev=root/'qa-evidence/s06'
dest=root/'docs/sprints/S06'
dest.mkdir(parents=True,exist_ok=True)
catalog=json.loads((ev/'operator.local.json').read_text())['database']
assert re.fullmatch(r'InfraPulse_S06_Demo_[0-9a-f]{8}',catalog)
def sql(name):
    return subprocess.check_output(['sqlcmd','-S',r'.\SQLEXPRESS','-E','-C','-d',catalog,'-W','-b','-s','|','-f','65001','-i',str(root/'scripts'/name)],encoding='utf8').strip()
raw=sql('s06.sql')
accounts=sql('s06-accounts.sql')
tests=json.loads((ev/'browser.json').read_text())
assert 'Planner sees 40 m confirmed, without certification' in tests and 'Independent A1 unaffected by A2 hold' in tests
assert all('|' not in name for name in tests)
counts=raw.split('metric|total')[1].split('violation|failures')[0].strip().splitlines()[1:]
bad=raw.split('violation|failures')[1].split('project_code')[0].strip().splitlines()[1:]
assert all(v.endswith('|0') for v in bad)
def table(header,rows):return header+'\n'+'|'.join(['---']*(header.count('|')+1))+'\n'+'\n'.join(rows)
inventory=table('SQL record|Count',counts)
browser='\n'.join(f'{i}. PASS — {s}' for i,s in enumerate(tests,1))
sqlblock='\n\n```text\n'+raw+'\n```\n'
permitted={'map','manager-final','mobile-return','mobile-start','blocked-paving','expired-permit','nila','arun','vijay','ravi','banu','meera','farah','iqbal','sana','neel'}|{'shift-'+str(w) for w in (1440,1024,820,768,390,320)}
shots=sorted(ev/(name+'.png') for name in permitted)
assert all(p.is_file() for p in shots)
assert not raw.split('role|accounts')[1].strip().splitlines()[-1].startswith('Table')

gallery='\n'.join('- ['+p.stem+'](evidence/'+p.name+')' for p in shots)
docs={}
def report(name,title,body):
    docs[name+'.md']=f'# {title}\n\nInfraPulse-Migrated • Sprint 06 • 15 December 2026 • Isolated demonstration on SQL Server 2022\n\n'+body.strip()+'\n'
limits="""The checkout started at e95201a with local changes. This is an isolated QA implementation. Live starts remain closed. Sprint 05 site code and a spatial migration arrived during the run. The demonstration uses its own segment package and booking data, without an approved live work-order snapshot, issuing-authority permit or full production spatial decision. No production readiness claim follows from these tests.

There is no independent technical release, receiving-party approval, certification, claim or settlement result in this dataset. Zero records at those stages are deliberate. No financial instruction, message or site image was sent externally."""
setup=r"""Use Windows PowerShell in the migrated repository. The tested machine has Windows integrated access to the local SQL Server 2022 SQLEXPRESS instance, the repository .dotnet SDK 10.0.405, restored EF dependencies, Node 22, npm packages and installed Chrome. Ports 8266 and 4266 must be free for a new launch. Keep the React reference separate.

```powershell
Set-Location "$HOME\Desktop\InfraPulse-Vendor-Work-Allocation-main\InfraPulse-Migrated"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/Sprint06.ps1 Seed
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/Sprint06.ps1 Serve
```

In a second terminal in the same directory run the web server.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/Sprint06.ps1 Web
```

Open http://127.0.0.1:4266/login and use the alias with @demo.invalid. Retrieve one credential locally in a private PowerShell window. Never include that output in a report.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/Sprint06.ps1 Password -Alias nila
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/Sprint06.ps1 Verify
```

For an untouched run, stop only those QA servers first. Run the following in place of Seed. It archives the local operator file and makes a new uniquely named database. Previous data stays intact. Then start Serve and Web again. Do not drop or reseed a shared database.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/Sprint06.ps1 Reset
```

On a fresh dataset the following changes QA business records and saves screenshots under qa-evidence/s06. Keep the same operator file and Windows user. The original seeded start windows are intentionally finite. Reset creates new relative dates.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/Sprint06.ps1 Test
python scripts/s06-reports.py
```

Do not run Test as a read-only health check. Use Verify for that. Each launch generates a new signing key. Sign in again after a restart."""
scenario="""The flagship IP-MUM-2026-001 has an approved ₹2,50,00,000 budget. Excavation ₹25 lakh, pipeline ₹60 lakh, compaction ₹30 lakh, resurfacing ₹80 lakh and restoration ₹15 lakh total ₹2,10,00,000. Unallocated funds are ₹40 lakh. Six synthetic segments have separate planned windows. A4 has an expired permit. A5 has an overlapping access area. A1–A3 retain real start gates. The requested completed predecessor states, failed compaction record and acknowledged handover await the evidence and release services.

The separate 100 m municipal project P01 uses A1 of 40 m and A2 of 60 m. Harbour Trench Services supplies the freshly enabled crew. Vijay executes A1. Banu has the paving order. Ravi represents MetroCore and tests blocked starts on the flagship. These identities keep a new contractor activation separate from the flagship's existing obligations.

Nila enables the verified firm, Arun assigns A1 and Vijay accepts and requests a start. A material receipt precedes a 42 m report with a 30-minute interruption. Farah cannot confirm it, returns it, and receives a linked 40 m correction. Farah confirms progress only. Sana rejects the proposed 12 m detour. The prior scope remains fixed. Banu's paving request fails. Arun can see the confirmed 40 m while A2 can be frozen independently."""
pending="""| Stage | Outcome | Required before retest |
|---|---|---|
| Capture, inspection and correction | Pending S07–S08 | Immutable files, GPS and time checks, exact revision and physical tests |
| Release and receiving party | Pending S09 | Separate technical signature, site clearance, objection or acknowledgement, then recheck |
| Claims | Pending S10 | Certified measurement, priced BOQ, holds and duplicate controls |
| Financial decision | Pending later finance work | Independent mandates, simulated reference, replay and reconciliation |
| Complaints and disputes | Pending | Scoped case authority and auditable holds |"""
report('PREREQUISITES','Prerequisite review',limits+"""

The open Downloads folder runs React and Express. The matching existing Angular application is in the Desktop checkout. Existing authentication, project, vendor, assignment and access models are reused. The S01–04 files and S05 prerequisite note were present. The source plan in docs/analysis/SPRINT_EXECUTION_PLAN.md identifies BR-10, BR-24a and BR-11. No separate Sprint 06 prompt naming nine reports was supplied. This set follows the earlier handoff structure and adds role and demo evidence.""")
report('IMPLEMENTATION_REPORT','What changed',"""The Angular workspace at /operations/dispatch uses the current login, bearer session and refresh flow. It loads an authorised projection, refreshes after actions and polls visible inactive forms every 30 seconds. Registry, planning, contractor, supervision, inspection planning, contract authority and finance are distinct views. Project selector, work search, segment diagram, chronology, notices, exports and correction history use persisted records.

DispatchController and DispatchService check role, duty, active grant, project, company and current version. SQL transaction locks serialise commands in the QA database. Site events and recipient notices share the transaction. Changes to scope can be rejected or recorded with written authority. An authorised proposal still blocks changed execution until revalidation. No new payable amount is calculated.

"""+limits)
report('DATABASE_AND_ROLLBACK','Persistence and recovery',"""DispatchShifts adds package, assignment extension, gate, milestone, shift, change, contractor, event and notice tables. FieldResources adds equipment and delivery records. A database trigger blocks updates and deletion of site_events. SQL foreign keys and unique constraints protect the references and actor operation IDs.

The demo bootstrap checks a fixed local instance, host, engine version, catalog naming convention and extended property. The dataset marker is written in the seeding transaction. On an existing installation Seed preserves business state. Reset rotates to a fresh database and archives the old local configuration. Schema downgrade and destructive rollback were not run. To restore an earlier demo, stop both servers, back up the current ignored operator configuration and restore the matching archived operator file under the same Windows identity. Verify the target before starting the matching binary."""+sqlblock)
report('VERIFICATION','Browser and API results',browser+'\n\n'+limits)
report('TRACEABILITY','Sprint 06 acceptance mapping',"""Rule|Evidence|Open requirement
---|---|---
M10.1|Missing predecessor and cycle denied, additional predecessor saved|Live approved schedule binding
M10.2|First stage started, expiry, conflict and missing release denied|Production permits, occupancy and accepted order integration
M10.3|Rejected starts persisted with owner and next step|Standalone explanation and full planning history
M10.4|A2 hold visible downstream, A1 unaffected|Automated signature withdrawal and authorised recovery
M24.2|Rejected detour leaves scope unchanged|Written approval through complete revalidation
M11.1|Site brief and segment switch|Live revisions and inspection links
M11.2|Interruptions, delivery, batch, crew and handover retained|Individual equipment and attendance allocation
M11.3|Pause race, replay, resume and unchanged measurement count|Full site decision recovery
M11.4|42 m returned and 40 m confirmed with both revisions|Multiple supervisor rota and delegated reassignment""")
report('MOBILE_MATRIX','Responsive evidence',"""Shift detail was checked for document overflow in Chrome at 1440, 1024, 820, 768, 390 and 320 pixels. The contractor browser performed the primary workflow at 390 pixels. These are viewport simulations. Physical device, offline capture and assistive technology certification remain untested.

"""+gallery)
report('ACCESS_AND_AUDIT','Access and accountability',"""The QA environment exposes login, refresh, logout, health and the site controller. The original protected write surface stays unavailable in this environment. The site policy additionally requires QA mode and explicit demo configuration. Per-command checks use a current project or registry mandate, actor, action, duty and vendor. Managers require a planning reference to add edges. The site rehearsal uses its own mandate checks and does not test the legacy step-up flow.

Successful commands create an event with grant, revision, digest, server timestamp, correlation and actor. Rejected starts produce 422 events. Other rejected writes do not create success records. Reads of notifications update the recipient's read timestamp. Replays require the same actor, request content and current grant. The history export is limited to the projection. Delegation expiry during open forms, audit tamper tests and full production route coverage remain outstanding.""")
report('HANDOFF','Operator handoff',setup+'\n\n'+limits)
report('KNOWN_ISSUES','Open issues and retests',"""The first run timed out with ten simultaneous browser contexts. Tests now close unused contexts and retain separate authenticated identities. A legacy verification URL matcher intercepted new commands. It was narrowed for the isolated site endpoints. The test harness now follows access-token rotation after reload. The second seed initially stopped on a concurrent model change. A separate build output and the matching spatial migration allowed another run.

The command lock serialises the entire QA workspace. The service reads the demo contention set in memory. Production would need scoped indexed geometry, per-resource locks and paginated projections. The map is a relative plot of fictional coordinates. Registration verification, permit issuance, positive release, shift evidence, technical and financial decisions remain incomplete. The approval register is read-only. No synthetic score has been treated as a measurement or sign-off.

"""+pending)
sprint=list(docs)
assert len(sprint)==9
matrix="""The percentage below is verified demonstration coverage of the requested feature list, not production completion. Each numbered feature is worth one point. A point requires the named exercise on a real authenticated page or API with an observed result. A partial, inferred or untested outcome earns zero. A dashboard point covers the demonstrated landing page only. Missing widgets are listed separately.

Role|Feature numbers exercised successfully|Verified / requested|Coverage
---|---|---|---
Administrator|1 registry dashboard|1 / 15|6.7%
Project manager|1 assigned dashboard, 6 geographical segment selection, 8 allocation, 15 daily progress|4 / 20|20.0%
Vendor|1 dashboard, 5 assigned work, 9 start request, 12 daily reporting|4 / 28|14.3%
Field engineer|1 inspection planning dashboard|1 / 22|4.5%
Finance officer|1 dashboard, 2 project financial overview|2 / 22|9.1%
Total|12 individually credited exercises|12 / 107|11.2%

Supervisor review is a separate mandate, so its success earns no technical-approval credit. Activation, acceptance and material receipts were tested, but their paired suspension, rejection or broader resource-management requirements are incomplete. The map plots fictional coordinates only. The dashboard set is incomplete across all roles."""
roles="""Role|Existing surface|New, fixed or verified here|Still missing or deferred
---|---|---|---
Platform administrator|Users, parties, vendors, project registry, audit|Nila enabled a verified firm with recorded authority. Added organisation and user lists, registry counts, suspension hold and history export.|Registration proof, role editing, onboarding, account changes, suspension and export retests, complete platform health
Project manager|Projects, extents, packages, work orders, assignment detail|Arun assigned work, followed progress, linked a predecessor and held a segment. Fixed command routing for the rehearsal. Added map selector and booking edits.|Tie changes to issued order and live permit services, validated hold release, detailed risk and cost reports
Vendor|My Work, evidence, corrective actions, workers|Vijay accepted and started work, entered delivery and shift, corrected a return, requested variation and resumed. Ravi and Banu received blocked reasons.|Full workforce allocation, supporting files, GPS history, handover and claims
Field engineer|Quality inspection, human review, corrective actions|Meera sees planned checks. Farah has a separate supervisor grant and returned a discrepancy. Review does not certify work.|Evidence revisions, signed laboratory checks, independent technical decision and review timers
Finance officer|Milestones, payment requests and simulation modules|Iqbal and Neel see scoped budget and allocation with distinct account duties. No payment endpoint is enabled in the demo.|Certified quantities, duplicate screening, retention, independent authorisation, disputes and reconciliation"""
screen="""The common route is /operations/dispatch. Angular uses frontend/src/field/workspace.ts, workspace.html and workspace.css, guarded by siteGuard and the existing session. The normal login is /login. Selected tabs, detail and forms stay within this route. Each page reads GET /api/v1/site. Writes use POST /api/v1/site/commands/{verb}. Inbox read uses POST /api/v1/site/notices/{id}/read.

Role and screenshot|Screen and actions|Tables and authority
---|---|---
[Nila](evidence/nila.png)|Vendor registry, accounts, organisations, projects, activity, enable and suspend|users, access_parties, vendors, contractor_profiles, platform ADMIN and Registry duty
[Arun](evidence/arun.png)|Dispatch, PIN search and [segment view](evidence/map.png), assign, reschedule, link and freeze|projects, work_zones, site_packages, dispatch_items, stage_gates, work_assignments, MANAGE and Planner
[Vijay](evidence/mobile-start.png), [Ravi](evidence/expired-permit.png), [Banu](evidence/blocked-paving.png)|My work, site brief, accept, decline, start, receive, report, pause, resume, propose|project_vendors, plant_units, site_deliveries, crew_shifts, site_milestones, SUBMIT and active own firm
[Meera](evidence/meera.png), [Farah](evidence/farah.png)|Inspection planning for inspector, shift review with return and confirm for supervisor|site_milestones, crew_shifts, REVIEW with separate duties
[Iqbal](evidence/iqbal.png), [Neel](evidence/neel.png)|Budget and approval registers, read-only|projects, site_packages, FINANCE with Accounts or Approver
[Sana](evidence/sana.png)|Change request history, reject or record written authority|scope_changes, MANAGE and Contract officer

The shared event and inbox tables are site_events and site_notices. Access comes from access_grants. Existing screens outside the QA projection have not been reverified. Screenshots refer to the evidence subfolder."""
report('ROLE_WISE_FEATURE_COMPLETION_MATRIX','Verified role coverage',matrix+'\n\n'+roles)
report('ROLE_PERMISSION_VALIDATION_REPORT','Permission checks',screen+'\n\n'+browser+'\n\n'+limits)
report('END_TO_END_WORKFLOW_REPORT','What reached the next user',scenario+'\n\n'+pending+'\n\n'+browser)
report('ROLE_WISE_SCREEN_INVENTORY','Workspace inventory',screen+'\n\n'+roles)
report('BUSINESS_RULE_VALIDATION_REPORT','Decision checks',"""The device never supplies an actor, approved budget, technical signature or settlement amount for a dispatch command. The server rereads active grants, party, current task and version. Direct denials, blocked starts, grant separation and replay were exercised. Changing a planning date does not remove a stage dependency. The last point was checked by code inspection only.

The ₹80,000 gross, ₹4,000 illustrative retention and ₹76,000 net example is a future test vector. No certified or settled amount was derived from the shift report.

"""+browser+'\n\n'+pending)
report('REMAINING_ROLE_WISE_TASKS','Retests and incomplete features',roles+'\n\n'+pending+'\n\n'+limits)
primary=list(docs)
assert len(primary)==15
report('DEMO_DATA_INVENTORY','Demonstration inventory',inventory+"""

Suggested future volumes are 500 evidence revisions, 150 inspections, 50 corrective actions, 75 invoices, 50 simulated payments and 25 disputes. None are counted as complete here. The 500 site milestones are planning checks linked to activities. They are not certified billing milestones. The assignment count includes work in progress. Confirmed daily reports are not releases.""")
report('DEMO_USER_ACCESS_GUIDE','Synthetic accounts',"""The email is the alias followed by @demo.invalid. The setup guide describes local credential retrieval. The aliases nila, arun, vijay, ravi, banu, farah, meera, sana, iqbal and neel were tested in separate browser contexts. Project IDs are local keys. The platform registry spans all organisations. Vendor grants only become usable for enabled firms with assigned packages.

"""+table('Alias|Name|Role|Organisation or company|Duty or trade|Granted project keys',accounts.splitlines()[2:]))
report('ROLE_WISE_REAL_USER_TESTING','Real browser results',browser+'\n\n'+screen+'\n\n'+limits)
report('END_TO_END_DEMO_SCENARIOS','Scenario guide',scenario+'\n\n'+pending+"""

Future synthetic fixture labels, with no inference claims, include clear, blurred, low-light, duplicate, missing or wrong GPS, old timestamp, missing view, correction, absent lab report, failed test and successful reinspection. Scores 96, 91, 88 and 85 still require all checks. Scores 84.99, 78 and 62 require review. A 92 with failed compaction must stay blocked. Missing scores are indeterminate. None of these future cases was passed by seeding.""")
report('DATABASE_RELATIONSHIP_VALIDATION','SQL verification',"""scripts/s06.sql checks the fixture marker, relationships, event ordering, grant actors, notice uniqueness, scope and the flagship budget. DBCC CHECKCONSTRAINTS runs with all constraints and no informational rows. No violation rows were returned. These checks do not cover the tables with zero activity."""+sqlblock)
report('WORKFLOW_STATE_VALIDATION','State transitions',scenario+'\n\n'+browser+'\n\n'+pending)
report('DASHBOARD_DATA_VALIDATION','Dashboard evidence',"""The registry reads companies, projects and users from SQL. The finance workspace totals package allocations once per project. Project progress is the sum of supervisor-confirmed lengths divided by planned activity lengths for visible work. Returned reports do not count. The municipal A1 test verified 40 m after a 42 m return and a single correction. The SQL output below independently reconciles the flagship amounts. Inspection pass rates, settlement metrics and vendor quality ratings are unavailable without later workflows. Full visual comparison of all counters was not performed.

"""+inventory+'\n\n'+sqlblock)
report('NOTIFICATION_TESTING_REPORT','Delivery and task closure',"""The database prevents duplicate recipient and event pairs. A return created a notification for Vijay. Opening it recorded a read time and led to the correct segment. Submitting a correction resolved that notice. Farah then confirmed the replacement report. The A2 freeze was visible to the affected successor without changing A1. The session uses polling, refresh and post-action reads. No email or SMS was sent. Informational updates do not auto-close like actionable tasks. Exhaustive revocation, digest and multi-device delivery tests remain pending.

"""+table('SQL integrity check|Failures',bad))
report('DEMO_SETUP_GUIDE','Local demo operation',setup)
report('REALISTIC_DATA_SEEDING_REPORT','Seed and reproducibility',"""DemoDataSeeder builds synthetic users, parties, projects, package prices, map boundaries, illustrative permits, bookings and a staged sequence under an explicit QA flag. It submits assignments, acceptances, starts, deliveries and shifts through DispatchService.Apply in a serializable transaction. The initial deterministic date is stored with the local configuration. IDs and offsets reproduce the scenario. Salts, signing keys and credentials are intentionally random.

The second invocation against the populated database returned “Dataset already installed. No changes.” The Reset mode created a separate catalog and preserved the earlier catalog. The account guide shows the granted projects and synthetic aliases. None of the initial booking references assert real permit authority. The printed SQL counts include the subsequent browser actions.

"""+inventory+'\n\n'+limits)
assert len(docs)==25
for name,body in docs.items():
    (dest/name).write_text(body,encoding='utf8')
assert set(p.stem for p in shots)>={'map','manager-final','mobile-return','expired-permit','blocked-paving','shift-320'}
names=['InfraPulse_S06_Role_Workflow_Reports.zip','InfraPulse_Realistic_Workflow_and_Demo_Reports.zip']
for archive,files in zip(names,[primary,list(docs)]):
    target=dest/archive
    with zipfile.ZipFile(target,'w',zipfile.ZIP_DEFLATED) as z:
        for name in files:
            assert not re.search(r'Bearer ey|Password=|eyJhbGci|operator.local.json.*key=',docs[name])
            z.write(dest/name,name)
        for shot in shots:z.write(shot,'evidence/'+shot.name)
    with zipfile.ZipFile(target) as z:
        assert z.testzip() is None and set(z.namelist())==set(files)|{'evidence/'+p.name for p in shots}
        print(target.name,len(files),'reports',len(shots),'screenshots','SHA256',hashlib.sha256(target.read_bytes()).hexdigest())

