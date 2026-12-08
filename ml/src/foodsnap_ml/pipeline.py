"""Identification with one repair retry, a fallback provider, caching and cost tracking.

Pipeline stage: image bytes in, typed items out. It never sees other stages' internals.
Only successful outcomes are cached. Failures are recorded, never cached.
"""

import time
from collections.abc import Callable
from dataclasses import asdict, dataclass, field
from typing import Any

from .adapters import VlmAdapter
from .cache import ResultCache, cache_key
from .cost import PriceEntry, cost_usd
from .errors import FoodSnapMLError, TransportError
from .images import sha256_hex, sniff_mime, to_base64
from .schema_check import validate_json_text

ValidateFn = Callable[[str], tuple[dict | None, list[str]]]


@dataclass
class Attempt:
    provider: str
    model: str | None
    ok: bool
    repair: bool
    error: str | None
    latency_ms: float
    input_tokens: int | None
    output_tokens: int | None
    cost_usd: float | None


@dataclass
class IdentifyOutcome:
    status: str  # "ok", "failed" or "rejected"
    image_sha256: str
    prompt_version: str
    schema_version: str
    provider: str | None = None
    model: str | None = None
    items: list[dict[str, Any]] = field(default_factory=list)
    attempts: list[Attempt] = field(default_factory=list)
    cache_hit: bool = False
    total_cost_usd: float | None = None
    error: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


class Identifier:
    def __init__(
        self,
        adapters: list[VlmAdapter],
        prompt_text: str,
        prompt_version: str,
        schema_version: str,
        cache: ResultCache,
        prices: dict[tuple[str, str], PriceEntry],
        validate: ValidateFn | None = None,
        clock: Callable[[], float] = time.perf_counter,
    ) -> None:
        if not adapters:
            raise FoodSnapMLError("at least one adapter is required")
        self._adapters = adapters
        self._prompt = prompt_text
        self._prompt_version = prompt_version
        self._schema_version = schema_version
        self._cache = cache
        self._prices = prices
        self._validate = validate or (lambda text: validate_json_text(text, schema_version))
        self._clock = clock

    def identify(self, image: bytes) -> IdentifyOutcome:
        image_sha = sha256_hex(image)
        base = dict(
            image_sha256=image_sha,
            prompt_version=self._prompt_version,
            schema_version=self._schema_version,
        )
        mime = sniff_mime(image)
        if mime is None:
            return IdentifyOutcome(status="rejected", error="unsupported image: use JPEG, PNG or WebP", **base)

        outcome = IdentifyOutcome(status="failed", error="no provider produced a valid result", **base)
        b64 = to_base64(image)
        for adapter in self._adapters:
            spec = adapter.spec
            key = cache_key(image_sha, spec.name, spec.model, self._prompt_version, self._schema_version)
            cached = self._cache.get(key)
            if cached is not None:
                cached["cache_hit"] = True
                cached["attempts"] = [Attempt(**a) for a in cached.get("attempts", [])]
                return IdentifyOutcome(**cached)

            items, ok = self._run_provider(adapter, b64, mime, outcome)
            if ok and items is not None:
                outcome.status = "ok"
                outcome.error = None
                outcome.provider = spec.name
                outcome.model = spec.model
                outcome.items = items
                outcome.total_cost_usd = _sum_costs(outcome.attempts)
                self._cache.put(key, outcome.to_dict())
                return outcome
        return outcome

    def _run_provider(self, adapter, b64, mime, outcome) -> tuple[list[dict] | None, bool]:
        spec = adapter.spec
        text, items, errors = self._call(adapter, b64, mime, outcome, repair=False)
        if items is not None:
            return items, True
        if errors is None:  # transport or config failure: no repair possible
            return None, False
        text, items, errors = self._call(adapter, b64, mime, outcome, repair=True, previous=text, errors=errors)
        if items is not None:
            return items, True
        if errors is None:  # transport failure during repair: keep its message
            return None, False
        outcome.error = f"{spec.name}: invalid response after repair: {'; '.join(errors or ['unknown'])[:300]}"
        return None, False

    def _call(self, adapter, b64, mime, outcome, repair, previous=None, errors=None):
        spec = adapter.spec
        note = None
        if repair:
            note = (
                "Your previous answer failed validation with these errors: "
                + "; ".join(errors or [])[:800]
                + ". Return corrected JSON only, matching the schema."
            )
        start = self._clock()
        try:
            text, usage = adapter.complete(b64, mime, self._prompt, previous=previous, repair_note=note)
        except (FoodSnapMLError, TransportError) as exc:
            outcome.attempts.append(_attempt(spec, False, repair, str(exc), start, self._clock, None, None, None))
            outcome.error = f"{spec.name}: {exc}"
            return None, None, None
        cost = cost_usd(self._prices.get((spec.name, spec.model or "")), usage)
        parsed, errs = self._validate(text)
        outcome.attempts.append(
            _attempt(
                spec,
                parsed is not None,
                repair,
                None if parsed is not None else "; ".join(errs)[:300],
                start,
                self._clock,
                usage.input_tokens,
                usage.output_tokens,
                cost,
            )
        )
        if parsed is not None:
            return text, parsed["items"], None
        return text, None, errs


def _attempt(spec, ok, repair, error, start, clock, in_tok, out_tok, cost) -> Attempt:
    return Attempt(
        provider=spec.name,
        model=spec.model,
        ok=ok,
        repair=repair,
        error=error,
        latency_ms=round((clock() - start) * 1000, 2),
        input_tokens=in_tok,
        output_tokens=out_tok,
        cost_usd=cost,
    )


def _sum_costs(attempts: list[Attempt]) -> float | None:
    if not attempts:
        return 0.0
    costs = [a.cost_usd for a in attempts]
    if any(c is None for c in costs):
        return None  # at least one call has unknown cost
    return round(sum(costs), 8)
