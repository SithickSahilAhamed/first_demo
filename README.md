# InfraPulse

InfraPulse tracks infrastructure work from tender award to inspection and handover. The demo follows a contractor on a Chennai underground fibre project.

## Watch the workflow

[Download the narrated video (MP4, 2 min 3 sec)](https://github.com/SithickSahilAhamed/first_demo/raw/refs/heads/main/qa-evidence/InfraPulse-Workflow.mp4) · [English subtitles](qa-evidence/InfraPulse-Workflow.srt)

The walkthrough uses a recorded QA assignment. Five synthetic images passed the quality checks, while the AI assessment of the work remained indeterminate. The video follows the engineer's retest, billing for 40 metres and recorded handover. The payment is simulated and the parent project remains active.

## Run locally

- Start with the [Windows development prerequisites and QA setup](docs/sprints/S01/SETUP.md).
- See the [single-example demo guide](docs/ONE_DEMO.md) for the four demo roles and local launch commands. The interactive example starts with an unaccepted assignment. It requires the prepared SQL Server fixture and local QA configuration described in the guide.
- Read the [role guide](docs/ROLE_QUICK_GUIDE.md), [language guide](docs/LANGUAGES.md) and [QA test results](docs/sprints/FourDay/TEST_RESULTS.md).

The repository contains Angular frontend code in [frontend](frontend), the ASP.NET Core API and EF Core migrations in [backend](backend), and the Python FastAPI and OpenCV service in [ai-service](ai-service). Use SQL Server 2022 for local persistence. Database files, private credentials, model weights and raw QA captures are excluded.
