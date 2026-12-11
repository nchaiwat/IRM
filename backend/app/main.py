"""
IRM — Incoming Raw Material System
FastAPI Application Entry Point
"""

import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.init_db import seed_data
from app.services.scheduler import start_scheduler, stop_scheduler
from app.utils.request_context import current_request_ip, extract_first_ip
from app.routers import (
    auth_matrix_router,
    auth_router,
    auth_v1_router,
    calendar_router,
    groups_router,
    history_router,
    items_router,
    menus_router,
    operation_router,
    settings_router,
    supplier_portal_router,
    suppliers_router,
    users_router,
    logs_router,
    dashboard_router,
    sap_router,
    qms_integration_router,
    receiving_checklist_router,
    central_management_router,
    sso_router,
    telegram_router,
    ai_copilot_router,
    system_blueprint_router,
)

settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan context manager for startup and shutdown events."""
    print(f"🚀 Starting {settings.APP_NAME} Backend (Env: {settings.APP_ENV})...")
    try:
        await asyncio.wait_for(seed_data(), timeout=15.0)
    except Exception as e:
        print(f"⚠️ Warning: Auto-seed on startup failed or skipped: {e}")
    try:
        start_scheduler()
    except Exception as e:
        print(f"⚠️ Warning: Scheduler startup failed: {e}")
    yield
    try:
        stop_scheduler()
    except Exception as e:
        print(f"⚠️ Warning: Scheduler shutdown failed: {e}")
    print(f"🛑 Shutting down {settings.APP_NAME} Backend...")


app = FastAPI(
    title=settings.APP_NAME,
    description="Incoming Raw Material (IRM) Backend API",
    version="1.0.0",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
)

# CORS Middleware
origins = [
    settings.FRONTEND_URL,
    "https://irm.windowasia.com",
    "http://irm.windowasia.com",
    "http://localhost",
    "http://localhost:3000",
    "http://localhost:3001",
    "http://127.0.0.1:3000",
    "http://127.0.0.1:3001",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Session-Expired", "X-CIAM-Framework-Version", "X-Challenge-Expired", "Retry-After"],
)


@app.middleware("http")
async def capture_request_ip_context(request, call_next):
    """Capture first-hop client IP into ContextVar for mandatory audit logging."""
    token = current_request_ip.set(extract_first_ip(request))
    try:
        return await call_next(request)
    finally:
        current_request_ip.reset(token)


@app.middleware("http")
async def add_anti_cache_headers(request, call_next):
    """Ensure all API endpoints instruct browsers and proxies not to cache responses."""
    response = await call_next(request)
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
        response.headers["Pragma"] = "no-cache"
        response.headers["Expires"] = "0"
    return response


# Include Routers
app.include_router(auth_router)
app.include_router(auth_v1_router)
app.include_router(users_router)
app.include_router(groups_router)
app.include_router(menus_router)
app.include_router(auth_matrix_router)
app.include_router(ai_copilot_router)
app.include_router(settings_router)
app.include_router(operation_router)
app.include_router(calendar_router)
app.include_router(items_router)
app.include_router(suppliers_router)
app.include_router(history_router)
app.include_router(supplier_portal_router)
app.include_router(logs_router)
app.include_router(dashboard_router)
app.include_router(sap_router)
app.include_router(qms_integration_router)
app.include_router(receiving_checklist_router)
app.include_router(central_management_router)
app.include_router(sso_router)
app.include_router(telegram_router)
app.include_router(system_blueprint_router)


@app.get("/", tags=["Health"])
async def root():
    return {
        "app": settings.APP_NAME,
        "version": "1.0.0",
        "status": "online",
        "docs": "/docs",
    }


@app.get("/api/health", tags=["Health"])
async def health_check():
    return {"status": "healthy"}
