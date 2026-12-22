"""Refresh the active NFL season through week 18 without losing prior data."""
import datetime
import gzip
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]


def season_for_date(today):
    return today.year - 1 if today.month == 1 else today.year


def load(path):
    return json.loads(gzip.decompress(path.read_bytes()))


def normalized(snapshot, season):
    if snapshot.get("season") != season:
        raise ValueError("Unexpected snapshot season")
    weeks = snapshot["weeks"]
    if not isinstance(weeks, dict):
        raise ValueError("Invalid weeks data")
    weeks = {k: v for k, v in weeks.items() if 1 <= int(k) <= 18}
    for k, week in weeks.items():
        if not isinstance(week, dict) or not all(isinstance(week.get(key), dict)
                                                 for key in ("gsis", "names", "sleeper")):
            raise ValueError(f"Invalid week {k}")
    snapshot = dict(snapshot, weeks=weeks,
                    sourceWeek=min(18, int(snapshot.get("sourceWeek", 0))))
    if not any(any(week.values()) for week in weeks.values()):
        raise ValueError("Snapshot has no injury records")
    return snapshot


def ensure_no_regression(old, new):
    if new["sourceWeek"] < old["sourceWeek"]:
        raise ValueError("Source week went backwards")
    if "reserve" in old.get("coverage", "").lower() and "reserve" not in new.get("coverage", "").lower():
        raise ValueError("Weekly roster reserve coverage is missing")
    for k, week in old["weeks"].items():
        if any(week.values()) and not any(new["weeks"].get(k, {}).values()):
            raise ValueError(f"Previously populated week {k} is empty")


def comparable(snapshot):
    return {k: v for k, v in snapshot.items() if k != "generated"}


def main():
    raw = os.environ.get("REQUESTED_SEASON", "").strip()
    season = int(raw) if raw else season_for_date(datetime.datetime.now(datetime.timezone.utc).date())
    if not 2017 <= season <= datetime.date.today().year:
        raise ValueError("Invalid NFL season year")
    target = ROOT / "data" / f"injuries-{season}.json.gz"
    old = normalized(load(target), season) if target.exists() else None
    # Isolate the original generator: it may exit successfully when upstream
    # reports are unavailable, and must not touch the checked-out snapshot.
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        scripts = root / "scripts"
        scripts.mkdir()
        generator = scripts / "refresh_injuries.py"
        generator.write_bytes((ROOT / "scripts" / generator.name).read_bytes())
        subprocess.run([sys.executable, str(generator), "--seasons", str(season)], check=True)
        candidate = root / "data" / target.name
        if not candidate.exists():
            raise RuntimeError("Upstream injury data unavailable; keeping existing snapshot")
        new = normalized(load(candidate), season)
    if old:
        ensure_no_regression(old, new)
        if comparable(old) == comparable(new):
            print("No injury data changed.")
            return
    target.parent.mkdir(exist_ok=True)
    target.write_bytes(gzip.compress(json.dumps(new, separators=(",", ":"), ensure_ascii=False).encode(), mtime=0))
    print(f"Updated season {season} through source week {new['sourceWeek']} (maximum week 18)")


if __name__ == "__main__":
    main()
