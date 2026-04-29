from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .api_admin import router as admin_router
from .proxy import router as proxy_router
from .database import init_db
from .clickhouse_client import ch_manager
from .config import settings
from contextlib import asynccontextmanager

@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    await ch_manager.connect()
    yield
    await ch_manager.close()

app = FastAPI(title="LLM Gateway", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(admin_router)
app.include_router(proxy_router, prefix=settings.gateway_base_path)

@app.get("/health")
async def health():
    return {"status": "ok"}