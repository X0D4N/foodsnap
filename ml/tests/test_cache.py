from conftest import JPEG, FakeAdapter, as_text, valid_items

from foodsnap_ml.cache import ResultCache, cache_key
from foodsnap_ml.images import sha256_hex
from foodsnap_ml.pipeline import Identifier


def ident(adapter, cache_dir, prompt="p1", prompt_version="identify-v1", schema="identify-v1"):
    return Identifier(
        adapters=[adapter],
        prompt_text=prompt,
        prompt_version=prompt_version,
        schema_version=schema,
        cache=ResultCache(cache_dir),
        prices={},
    )


def test_second_identical_call_is_a_cache_hit_with_no_provider_call(cache_dir):
    a = FakeAdapter("anthropic", [as_text(valid_items())])
    first = ident(a, cache_dir).identify(JPEG)
    second = ident(a, cache_dir).identify(JPEG)
    assert first.cache_hit is False and second.cache_hit is True
    assert len(a.calls) == 1
    assert second.items == first.items
    assert len(second.attempts) == len(first.attempts) == 1


def test_prompt_version_change_misses_the_cache(cache_dir):
    a = FakeAdapter("anthropic", [as_text(valid_items()), as_text(valid_items())])
    ident(a, cache_dir).identify(JPEG)
    out = ident(a, cache_dir, prompt_version="identify-v2").identify(JPEG)
    assert out.cache_hit is False and len(a.calls) == 2


def test_key_covers_provider_model_prompt_and_schema():
    base = cache_key("abc", "anthropic", "m1", "identify-v1", "identify-v1")
    assert base != cache_key("abc", "gemini", "m1", "identify-v1", "identify-v1")
    assert base != cache_key("abc", "anthropic", "m2", "identify-v1", "identify-v1")
    assert base != cache_key("abc", "anthropic", "m1", "identify-v2", "identify-v1")
    assert base != cache_key("abc", "anthropic", "m1", "identify-v1", "identify-v2")
    assert base != cache_key("abd", "anthropic", "m1", "identify-v1", "identify-v1")


def test_failed_outcomes_are_never_cached(cache_dir):
    a = FakeAdapter("anthropic", ["bad", "bad"])
    ident(a, cache_dir).identify(JPEG)
    assert not any(cache_dir.glob("*.json")) if cache_dir.exists() else True
    b = FakeAdapter("anthropic", [as_text(valid_items())])
    assert ident(b, cache_dir).identify(JPEG).cache_hit is False  # the failure did not poison the cache


def test_image_hash_is_stable():
    assert sha256_hex(JPEG) == sha256_hex(bytes(JPEG))
