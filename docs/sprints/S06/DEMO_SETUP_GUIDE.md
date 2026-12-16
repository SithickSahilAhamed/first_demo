# Local demo operation

InfraPulse-Migrated • Sprint 06 • 15 December 2026 • Isolated demonstration on SQL Server 2022

Use Windows PowerShell in the migrated repository. The tested machine has Windows integrated access to the local SQL Server 2022 SQLEXPRESS instance, the repository .dotnet SDK 10.0.405, restored EF dependencies, Node 22, npm packages and installed Chrome. Ports 8266 and 4266 must be free for a new launch. Keep the React reference separate.

```powershell
Set-Location "$HOME\Desktop\InfraPulse-Vendor-Work-Allocation-main\InfraPulse-Migrated"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/Sprint06.ps1 Seed
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/Sprint06.ps1 Serve
```

In a second terminal in the same directory run the web server.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/Sprint06.ps1 Web
```

## Site photo analysis

In a third terminal at the repository root, start FastAPI on port 8066. The repository Python virtual environment needs the packages from ai-service/requirements.txt. First launch downloads a pinned [YOLOv8n ONNX export](https://huggingface.co/salim4n/yolov8n-detect-onnx/tree/98100409491fa67f62a2e780a4efe485b86dfd0b) and verifies its SHA-256. Later launches use the local copy.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/Sprint06.ps1 Vision
```

Check http://127.0.0.1:8066/api/v1/site-photos/health. If the service is offline, retry after startup. The API saves no partial submission.

1. At http://127.0.0.1:4266/login choose a vendor with current site access and sign in. Open My work, choose an active assignment and submit a JPEG or PNG under Site photos. Only Before is available until work starts. Use sample images without private data. SQL retains originals and metadata in the demo database.
2. In a separate browser session choose Field engineer. In Inspection planning select Photos to review or open the notification. Check the image, camera metadata and overlays. Accept the photo or return it with a reason. The contractor can submit another revision after review. The comparison view shows the latest Before and After photos.
3. Managers, supervisors and administrators can see current counts in Projects. Only the assigned contractor and field inspectors can view photos.

The [YOLOv8n COCO detector](https://huggingface.co/Ultralytics/YOLOv8) reports people and selected vehicle classes at a confidence threshold of 0.35. Separate OpenCV filters mark regions relevant to the assignment. They can flag unrelated edges or miss real defects. No field-labelled validation dataset is included. Work quality remains indeterminate and all photos require human review. The service compares EXIF location and offset-aware capture time with the segment polygon, access window and recorded start. Camera tags can be missing or edited. Photo acceptance never certifies work, releases a successor or authorises payment.

Run the Python tests with `.venv\Scripts\python.exe -m pytest -q ai-service`. The browser exercise `node tests/site-photos.mjs sample.jpg replacement.jpg` needs an active P01-A1-0 assigned to Vijay and a Meera inspection grant. It writes demo evidence and a return decision when the stage is empty. Use two different sample images. On a populated demo, omit both arguments to check the existing photos and permissions.

## Operator checks

The QA selector fills a short-lived credential. For manual sign-in, retrieve one credential locally in a private PowerShell window. Never include that output in a report.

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

Do not run Test as a read-only health check. Use Verify for that. Each launch generates a new signing key. Sign in again after a restart.
