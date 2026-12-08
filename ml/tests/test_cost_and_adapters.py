import pytest
import yaml
from conftest import FAKE_KEYS, FakeTransport, anthropic_body, gemini_body

from foodsnap_ml.adapters import AnthropicAdapter, GeminiAdapter, ProviderSpec, Usage
from foodsnap_ml.cost import PriceEntry, cost_usd, load_prices
from foodsnap_ml.errors import ConfigError
from foodsnap_ml.paths import CONFIG_DIR


def test_unpriced_models_have_unknown_cost_not_zero():
    assert load_prices() == {}  # shipped prices.yaml is unfilled on purpose
    assert cost_usd(None, Usage(1000, 100)) is None


def test_priced_entry_computes_cost():
    entry = PriceEntry("anthropic", "m", 3.0, 15.0, "https://example.test/pricing", "2026-12-01")
    assert cost_usd(entry, Usage(1_000_000, 1_000_000)) == pytest.approx(18.0)


def test_price_without_source_is_rejected(tmp_path):
    path = tmp_path / "prices.yaml"
    path.write_text(
        yaml.safe_dump(
            {
                "prices": [
                    {
                        "provider": "anthropic",
                        "model": "m",
                        "input_usd_per_mtok": 1,
                        "output_usd_per_mtok": 2,
                        "source": "",
                        "retrieved_on": "",
                    }
                ]
            }
        )
    )
    from foodsnap_ml.cost import load_prices as lp

    with pytest.raises(ConfigError):
        lp(path)


def test_anthropic_request_shape_and_key_in_header_only():
    t = FakeTransport([anthropic_body('{"items": []}')])
    spec = ProviderSpec("anthropic", "anthropic-test-model", "ANTHROPIC_API_KEY", 5)
    a = AnthropicAdapter(spec, t, env=FAKE_KEYS)
    text, usage = a.complete("AAAA", "image/jpeg", "instructions")
    req = t.requests[0]
    assert req["url"].startswith("https://api.anthropic.com/")
    assert req["headers"]["x-api-key"] == FAKE_KEYS["ANTHROPIC_API_KEY"]
    assert "test-key-not-real" not in str(req["payload"])  # the key never enters the body
    assert req["payload"]["model"] == "anthropic-test-model"
    assert req["payload"]["messages"][0]["content"][0]["type"] == "image"
    assert usage.input_tokens == 1000 and text == '{"items": []}'


def test_gemini_request_shape_and_key_in_header_only():
    t = FakeTransport([gemini_body('{"items": []}')])
    spec = ProviderSpec("gemini", "gem-test", "GEMINI_API_KEY", 5)
    a = GeminiAdapter(spec, t, env=FAKE_KEYS)
    a.complete("AAAA", "image/png", "instructions")
    req = t.requests[0]
    assert "models/gem-test:generateContent" in req["url"]
    assert req["headers"]["x-goog-api-key"] == FAKE_KEYS["GEMINI_API_KEY"]
    assert "test-key-not-real" not in str(req["payload"])
    assert req["payload"]["generationConfig"]["responseMimeType"] == "application/json"


def test_missing_key_is_a_config_error_before_any_call():
    spec = ProviderSpec("anthropic", "m", "ANTHROPIC_API_KEY", 5)
    with pytest.raises(ConfigError, match="ANTHROPIC_API_KEY"):
        AnthropicAdapter(spec, FakeTransport([]), env={})


def test_missing_model_is_a_config_error():
    spec = ProviderSpec("gemini", None, "GEMINI_API_KEY", 5)
    with pytest.raises(ConfigError, match="no model ID"):
        GeminiAdapter(spec, FakeTransport([]), env=FAKE_KEYS)


def test_shipped_provider_config_has_no_gemini_model_guessed():
    cfg = yaml.safe_load((CONFIG_DIR / "providers.yaml").read_text())
    gemini = next(p for p in cfg["providers"] if p["name"] == "gemini")
    assert gemini["model"] is None
