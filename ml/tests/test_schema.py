from conftest import as_text, valid_items

from foodsnap_ml.schema_check import validate_json_text


def test_valid_response_passes():
    data, errors = validate_json_text(as_text(valid_items()), "identify-v1")
    assert errors == [] and data is not None


def test_negative_grams_rejected():
    bad = valid_items(grams=-5)
    data, errors = validate_json_text(as_text(bad), "identify-v1")
    assert data is None and errors


def test_missing_field_rejected():
    bad = valid_items()
    del bad["items"][0]["bbox"]
    _, errors = validate_json_text(as_text(bad), "identify-v1")
    assert any("bbox" in e for e in errors)


def test_extra_field_rejected():
    bad = valid_items()
    bad["items"][0]["calories"] = 250  # calories are never identified by the VLM
    _, errors = validate_json_text(as_text(bad), "identify-v1")
    assert errors


def test_not_json_rejected():
    data, errors = validate_json_text("Here is the JSON: {}", "identify-v1")
    assert data is None and "not valid JSON" in errors[0]


def test_empty_items_is_valid_for_non_food_photo():
    data, errors = validate_json_text('{"items": []}', "identify-v1")
    assert errors == [] and data == {"items": []}
