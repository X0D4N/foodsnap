"""Dataset manifest for our own weighed photo set. Photos stay outside git (data/raw is ignored).

Rules enforced here: one split per dish (never per image), file hashes recorded, and the
dev/external targets from the brief reported as shortfalls rather than hidden.
"""

import hashlib
from dataclasses import dataclass, field
from pathlib import Path

import yaml

from .errors import ConfigError

DEV_TARGET = 40
EXTERNAL_TARGET = 60
EXTERNAL_REGIONAL_MIN = 25
SPLITS = ("dev", "external")


@dataclass
class Photo:
    file: str
    sha256: str | None
    path: Path


@dataclass
class Dish:
    dish_id: str
    split: str
    cuisine: str
    regional: bool
    photos: list[Photo]
    items: list[dict]
    ingredients: list[str]
    allergens: list[str]


@dataclass
class Manifest:
    dishes: list[Dish]
    problems: list[str] = field(default_factory=list)

    def in_split(self, split: str) -> list[Dish]:
        return [d for d in self.dishes if d.split == split]


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def load_manifest(path: Path, raw_root: Path) -> Manifest:
    if not path.is_file():
        raise ConfigError(f"manifest not found: {path.name}")
    data = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
    dishes: list[Dish] = []
    problems: list[str] = []
    seen: set[str] = set()
    for row in data.get("dishes", []):
        dish_id = str(row["dish_id"])
        if dish_id in seen:
            problems.append(f"duplicate dish_id: {dish_id}")
        seen.add(dish_id)
        split = str(row.get("split", ""))
        if split not in SPLITS:
            problems.append(f"{dish_id}: split must be one of {SPLITS}")
        photos = []
        for ph in row.get("photos", []):
            file = str(ph["file"])
            path_on_disk = raw_root / file
            recorded = ph.get("sha256")
            if not path_on_disk.is_file():
                problems.append(f"{dish_id}: photo file missing locally: {file}")
            elif recorded and sha256_file(path_on_disk) != recorded:
                problems.append(f"{dish_id}: sha256 mismatch for {file}")
            photos.append(Photo(file=file, sha256=recorded, path=path_on_disk))
        dishes.append(
            Dish(
                dish_id=dish_id,
                split=split,
                cuisine=str(row.get("cuisine", "")),
                regional=bool(row.get("regional", False)),
                photos=photos,
                items=list(row.get("items", [])),
                ingredients=[str(i) for i in row.get("ingredients", [])],
                allergens=[str(a) for a in row.get("allergens", [])],
            )
        )
    return Manifest(dishes=dishes, problems=problems)


def coverage_report(manifest: Manifest) -> dict:
    """Counts against the brief's targets. Shortfalls are reported, never filled in."""
    dev = manifest.in_split("dev")
    ext = manifest.in_split("external")
    regional_ext = sum(1 for d in ext if d.regional)
    return {
        "dev_dishes": len(dev),
        "dev_photos": sum(len(d.photos) for d in dev),
        "dev_target": DEV_TARGET,
        "external_dishes": len(ext),
        "external_photos": sum(len(d.photos) for d in ext),
        "external_target": EXTERNAL_TARGET,
        "external_regional": regional_ext,
        "external_regional_min": EXTERNAL_REGIONAL_MIN,
        "shortfalls": [
            *(["dev photos below target"] if sum(len(d.photos) for d in dev) < DEV_TARGET else []),
            *(["external photos below target"] if sum(len(d.photos) for d in ext) < EXTERNAL_TARGET else []),
            *(["external regional dishes below minimum"] if regional_ext < EXTERNAL_REGIONAL_MIN else []),
        ],
    }
