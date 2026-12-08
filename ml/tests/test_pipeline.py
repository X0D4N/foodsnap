from conftest import JPEG, PNG, FakeAdapter, as_text, valid_items

from foodsnap_ml.cache import ResultCache
from foodsnap_ml.errors import TransportError
from foodsnap_ml.pipeline import Identifier

PROMPT = "identify prompt"


def fake_clock():
    ticks = iter(i * 0.01 for i in range(10_000))
    return lambda: next(ticks)


def make(adapters, cache_dir, prices=None):
    return Identifier(
        adapters=adapters,
        prompt_text=PROMPT,
        prompt_version="identify-v1",
        schema_version="identify-v1",
        cache=ResultCache(cache_dir),
        prices=prices or {},
        clock=fake_clock(),
    )


def test_valid_first_try(cache_dir):
    a = FakeAdapter("anthropic", [as_text(valid_items())])
    out = make([a], cache_dir).identify(JPEG)
    assert out.status == "ok" and out.provider == "anthropic"
    assert len(out.attempts) == 1 and out.attempts[0].repair is False
    assert len(a.calls) == 1


def test_one_repair_retry_then_success(cache_dir):
    a = FakeAdapter("anthropic", ["not json", as_text(valid_items())])
    out = make([a], cache_dir).identify(JPEG)
    assert out.status == "ok"
    assert [x.repair for x in out.attempts] == [False, True]
    assert a.calls[1]["repair_note"] and "failed validation" in a.calls[1]["repair_note"]


def test_two_failures_then_fallback_provider(cache_dir):
    primary = FakeAdapter("anthropic", ["bad", "still bad"])
    fallback = FakeAdapter("gemini", [as_text(valid_items(name="Dal"))], model="gem-1")
    out = make([primary, fallback], cache_dir).identify(JPEG)
    assert out.status == "ok" and out.provider == "gemini"
    assert len(out.attempts) == 3
    assert out.attempts[-1].provider == "gemini"


def test_all_providers_fail_is_failed_not_empty_ok(cache_dir):
    a = FakeAdapter("anthropic", ["bad", "bad"])
    out = make([a], cache_dir).identify(JPEG)
    assert out.status == "failed" and out.items == [] and out.error


def test_transport_error_falls_back_without_repair(cache_dir):
    a = FakeAdapter("anthropic", [TransportError("provider returned HTTP 503")])
    b = FakeAdapter("gemini", [as_text(valid_items())], model="gem-1")
    out = make([a, b], cache_dir).identify(JPEG)
    assert out.status == "ok" and out.provider == "gemini"
    assert out.attempts[0].repair is False and "503" in out.attempts[0].error


def test_unsupported_image_rejected_before_any_call(cache_dir):
    a = FakeAdapter("anthropic", [])
    out = make([a], cache_dir).identify(b"GIF89a....")
    assert out.status == "rejected" and a.calls == []


def test_png_and_jpeg_detected(cache_dir):
    a = FakeAdapter("anthropic", [as_text(valid_items()), as_text(valid_items())])
    ident = make([a], cache_dir)
    assert ident.identify(PNG).status == "ok"
    assert ident.identify(JPEG).status == "ok"
