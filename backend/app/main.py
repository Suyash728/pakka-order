"""FastAPI application for Pakka Order.

Every response, including errors, conforms strictly to openapi.yaml Envelope:
{
  "success": bool,
  "data": ... or null,
  "error": { "code": string, "message": string } or null
}
"""

from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv

# Load env files before importing routes
load_dotenv(Path(__file__).resolve().parents[2] / ".env.local")
load_dotenv()

from fastapi import FastAPI, Request  # noqa: E402
from fastapi.exceptions import RequestValidationError  # noqa: E402
from fastapi.middleware.cors import CORSMiddleware  # noqa: E402
from fastapi.responses import JSONResponse  # noqa: E402
from slowapi import Limiter  # noqa: E402
from slowapi.errors import RateLimitExceeded  # noqa: E402
from slowapi.util import get_remote_address  # noqa: E402
from starlette.exceptions import HTTPException as StarletteHTTPException  # noqa: E402

from app.routers import brief, demo, health, orders, returns  # noqa: E402
from app.schemas import ApiError, ApiErrorCode, Envelope  # noqa: E402

limiter = Limiter(key_func=get_remote_address)
app = FastAPI(title="Pakka Order API", version="1.0.0")
app.state.limiter = limiter


def _cors_origins() -> list[str]:
    raw = os.environ.get("CORS_ORIGINS") or os.environ.get(
        "ALLOWED_ORIGINS", "http://localhost:3000,http://localhost:3100"
    )
    origins = [o.strip() for o in raw.split(",") if o.strip() and o.strip() != "*"]
    if "http://localhost:3000" not in origins:
        origins.append("http://localhost:3000")
    if "http://localhost:3100" not in origins:
        origins.append("http://localhost:3100")
    return origins


app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins(),
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)

SECURITY_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "X-Frame-Options": "DENY",
}


@app.middleware("http")
async def apply_security_headers(request: Request, call_next):
    response = await call_next(request)
    for k, v in SECURITY_HEADERS.items():
        response.headers.setdefault(k, v)
    return response


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(_: Request, exc: RequestValidationError) -> JSONResponse:
    first = exc.errors()[0] if exc.errors() else {}
    loc = ".".join(str(p) for p in first.get("loc", ()) if p != "body")
    msg = f"{loc}: {first.get('msg', 'validation error')}".strip(": ")
    envelope = Envelope(
        success=False,
        data=None,
        error=ApiError(code=ApiErrorCode.VALIDATION_ERROR, message=msg),
    )
    return JSONResponse(status_code=422, content=envelope.model_dump())


@app.exception_handler(RateLimitExceeded)
async def rate_limit_handler(_: Request, exc: RateLimitExceeded) -> JSONResponse:
    envelope = Envelope(
        success=False,
        data=None,
        error=ApiError(
            code=ApiErrorCode.RATE_LIMITED,
            message=f"Rate limit exceeded: {exc.detail}",
        ),
    )
    return JSONResponse(status_code=429, content=envelope.model_dump())


@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(_: Request, exc: StarletteHTTPException) -> JSONResponse:
    code_map = {
        404: ApiErrorCode.ORDER_NOT_FOUND,
        409: ApiErrorCode.INVALID_STATE,
        410: ApiErrorCode.CHALLENGE_EXPIRED,
        413: ApiErrorCode.FILE_TOO_LARGE,
        415: ApiErrorCode.UNSUPPORTED_TYPE,
        422: ApiErrorCode.VALIDATION_ERROR,
        429: ApiErrorCode.RATE_LIMITED,
        503: ApiErrorCode.MODELS_UNAVAILABLE,
    }
    error_code = code_map.get(exc.status_code, ApiErrorCode.INTERNAL)
    envelope = Envelope(
        success=False,
        data=None,
        error=ApiError(code=error_code, message=str(exc.detail)),
    )
    return JSONResponse(status_code=exc.status_code, content=envelope.model_dump())


# Include routers
app.include_router(health.router)
app.include_router(demo.router)
app.include_router(orders.router)
app.include_router(returns.router)
app.include_router(brief.router)
