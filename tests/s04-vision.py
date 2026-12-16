"""Loopback QA runner. Only the timeout probe introduces a delay."""
import asyncio
import os
from pathlib import Path
import sys
import uvicorn
root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "ai-service"))
from app.main import app

delay = Path(os.environ["S03_DIR"]) / (os.environ["S03_RUN"] + ".delay")

@app.middleware("http")
async def fault(request, call_next):
    if delay.exists() and request.url.path.endswith("extract-contract-requirements"):
        await asyncio.sleep(11)
    return await call_next(request)

async def node(*args):
    proc = await asyncio.create_subprocess_exec("node", *args)
    if await proc.wait():
        raise RuntimeError("Scenario failed")

async def run():
    server = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=8115, access_log=False, log_level="warning"))
    task = asyncio.create_task(server.serve())
    try:
        while not server.started and not task.done():
            await asyncio.sleep(.1)
        if not server.started:
            raise RuntimeError("FastAPI unavailable")
        if sys.argv[1] != "browser":
            await node("tests/s04.mjs", sys.argv[1])
        if sys.argv[2] == "True":
            await node("tests/startup.mjs", "dist/frontend/browser", "--s04", sys.argv[1])
            if sys.argv[1] != "reopen":
                await node("tests/s04.mjs", "snapshot")
    finally:
        server.should_exit = True
        await task

asyncio.run(run())
