"""Loopback QA runner. Prerequisite setup against the real parser."""
import asyncio
import os
from pathlib import Path
import sys
import uvicorn
root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "ai-service"))
from app.main import app


async def run():
    server = uvicorn.Server(uvicorn.Config(app,host="127.0.0.1",port=8115,log_level="warning"))
    task = asyncio.create_task(server.serve())
    try:
        while not server.started and not task.done():
            await asyncio.sleep(.1)
        if not server.started:
            raise RuntimeError("FastAPI unavailable")
        node = await asyncio.create_subprocess_exec("node", "tests/s05-setup.mjs")
        if await node.wait():
            raise RuntimeError("Prerequisite setup failed")
    finally:
        server.should_exit = True
        await task

asyncio.run(run())
