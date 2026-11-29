"""3-tier LLM router for Pakka Order.

Roles:
- explain: Groq -> Gemini -> vLLM (3 s timeout)
- copy: Groq -> Gemini -> vLLM (3 s timeout)
- vision: Gemini -> Gemini -> vLLM (10 s timeout)

All calls route through private seam `_provider_call(role, tier, prompt, **kwargs)`
so tests can patch it with `fake_llm`.
"""

from __future__ import annotations

import asyncio
import base64
import hashlib
import json
import os
import time
from typing import Any

from pydantic import BaseModel, ValidationError

from app.schemas import Tier
from app.services import cache, trace

ROLE_TIERS: dict[str, list[tuple[str, str, float]]] = {
    "explain": [
        ("groq", os.environ.get("GROQ_EXPLAIN_MODEL", "openai/gpt-oss-120b"), 3.0),
        ("gemini", os.environ.get("GEMINI_EXPLAIN_MODEL", "gemini-3.5-flash-lite"), 3.0),
        ("local", os.environ.get("VLLM_MODEL", "nvidia/Qwen2.5-VL-7B-Instruct-NVFP4"), 3.0),
    ],
    "copy": [
        ("groq", os.environ.get("GROQ_COPY_MODEL", "openai/gpt-oss-20b"), 3.0),
        ("gemini", os.environ.get("GEMINI_COPY_MODEL", "gemini-3.5-flash-lite"), 3.0),
        ("local", os.environ.get("VLLM_MODEL", "nvidia/Qwen2.5-VL-7B-Instruct-NVFP4"), 3.0),
    ],
    "vision": [
        ("gemini", os.environ.get("GEMINI_HERO_MODEL", "gemini-3.8-flash"), 10.0),
        ("gemini", os.environ.get("GEMINI_VISION_MODEL", "gemini-3.5-flash-lite"), 10.0),
        ("local", os.environ.get("VLLM_MODEL", "nvidia/Qwen2.5-VL-7B-Instruct-NVFP4"), 10.0),
    ],
}


async def _provider_call(role: str, tier: str, prompt: str, **kwargs) -> dict[str, Any]:
    """Single seam for provider execution. Can be monkeypatched in tests."""
    from openai import AsyncOpenAI

    is_privacy = os.environ.get("PRIVACY_MODE", "").lower() in ("1", "true", "yes")
    if is_privacy and tier != "local":
        raise RuntimeError("Privacy mode enabled: cloud provider prohibited")

    if tier == "groq":
        api_key = os.environ.get("GROQ_API_KEY", "")
        if not api_key:
            raise RuntimeError("GROQ_API_KEY not configured")
        client = AsyncOpenAI(
            base_url="https://api.groq.com/openai/v1", api_key=api_key, timeout=3.0
        )
        model = kwargs.get("model", "openai/gpt-oss-120b")
    elif tier == "gemini":
        api_key = os.environ.get("GEMINI_API_KEY", "")
        if not api_key:
            raise RuntimeError("GEMINI_API_KEY not configured")
        client = AsyncOpenAI(
            base_url="https://generativelanguage.googleapis.com/v1beta/openai/",
            api_key=api_key,
            timeout=kwargs.get("timeout", 10.0),
        )
        model = kwargs.get("model", "gemini-3.5-flash-lite")
    elif tier == "local":
        base_url = os.environ.get("VLLM_BASE_URL", "http://localhost:8000/v1")
        client = AsyncOpenAI(
            base_url=base_url, api_key="EMPTY", timeout=kwargs.get("timeout", 10.0)
        )
        model = kwargs.get("model", "nvidia/Qwen2.5-VL-7B-Instruct-NVFP4")
    else:
        raise ValueError(f"Unknown tier: {tier}")

    images: list[tuple[bytes, str]] = kwargs.get("images") or []
    if images:
        content: list[dict[str, Any]] = [{"type": "text", "text": prompt}]
        for data, mime in images:
            b64 = base64.b64encode(data).decode("ascii")
            content.append({"type": "image_url", "image_url": {"url": f"data:{mime};base64,{b64}"}})
        messages = [{"role": "user", "content": content}]
    else:
        messages = [{"role": "user", "content": prompt}]
    resp = await client.chat.completions.create(
        model=model,
        messages=messages,
        response_format={"type": "json_object"} if kwargs.get("json_mode", True) else None,
    )
    content = resp.choices[0].message.content or "{}"
    return json.loads(content)


async def call_llm[T: BaseModel](
    role: str,
    prompt: str,
    response_model: type[T],
    order_id: str = "SYSTEM",
    node: str = "llm",
    **kwargs,
) -> tuple[T, Tier, int]:
    """Execute LLM call with 3-tier fallback and TTL cache."""
    normalized_input = " ".join(prompt.split())
    images = kwargs.get("images") or []
    if images:
        # Images are part of the input: the same prompt with different photos must never hit cache.
        digest = hashlib.sha256(b"".join(data for data, _ in images)).hexdigest()
        normalized_input = f"{normalized_input} IMAGES={digest}"
    cached_key = cache.cache_key(role, "any", normalized_input)
    cached_data = cache.cache_get(cached_key)
    if cached_data is not None:
        try:
            validated = response_model.model_validate(cached_data)
            trace.emit(
                order_id=order_id,
                node=node,
                status="cached",
                tier=Tier.cache,
                summary=f"{role} cache hit",
            )
            return validated, Tier.cache, 0
        except ValidationError:
            pass

    tiers_config = ROLE_TIERS.get(role, ROLE_TIERS["explain"])
    if os.environ.get("PRIVACY_MODE", "").lower() in ("1", "true", "yes"):
        tiers_config = [t for t in tiers_config if t[0] == "local"]

    last_error: Exception | None = None

    for tier_name, model_name, timeout_secs in tiers_config:
        tier_enum = Tier(tier_name)
        for attempt in range(2):
            start_t = time.perf_counter()
            try:
                call_coro = _provider_call(
                    role, tier_name, prompt, model=model_name, timeout=timeout_secs, **kwargs
                )
                raw_dict = await asyncio.wait_for(call_coro, timeout=timeout_secs)
                ms = int((time.perf_counter() - start_t) * 1000)
                validated = response_model.model_validate(raw_dict)
                trace.emit(
                    order_id=order_id,
                    node=node,
                    status="ok" if tier_name == tiers_config[0][0] else "fallback",
                    tier=tier_enum,
                    model=model_name,
                    ms=ms,
                    summary=f"{node} · {tier_name} · {model_name} · {ms}ms",
                )
                cache.cache_put(cached_key, validated.model_dump())
                return validated, tier_enum, ms

            except (ValidationError, json.JSONDecodeError) as val_err:
                ms = int((time.perf_counter() - start_t) * 1000)
                last_error = val_err
                if attempt == 0:
                    trace.emit(
                        order_id=order_id,
                        node=node,
                        status="retry",
                        tier=tier_enum,
                        model=model_name,
                        ms=ms,
                        summary=f"{role} schema validation error, retrying tier {tier_name}",
                    )
                    continue
                else:
                    trace.emit(
                        order_id=order_id,
                        node=node,
                        status="fallback",
                        tier=tier_enum,
                        model=model_name,
                        ms=ms,
                        summary=f"{role} tier {tier_name} failed twice, trying next tier",
                    )
                    break
            except Exception as exc:
                ms = int((time.perf_counter() - start_t) * 1000)
                last_error = exc
                trace.emit(
                    order_id=order_id,
                    node=node,
                    status="fallback",
                    tier=tier_enum,
                    model=model_name,
                    ms=ms,
                    summary=f"{role} tier {tier_name} failed: {type(exc).__name__}",
                )
                break

    raise RuntimeError(f"All model tiers failed for role {role}: {last_error}")
