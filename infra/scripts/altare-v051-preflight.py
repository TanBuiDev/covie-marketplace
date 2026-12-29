#!/usr/bin/env python3
"""Read-only V051-specific release verifier; NOT an installer or migration authorization."""
from __future__ import annotations

import argparse
from dataclasses import dataclass
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
import stat
import zipfile

SQL = "BOOT-INF/classes/db/migration/future/V051__need_composer.sql"
SQL_SHA = "127f1a8378e8b4e45a672e95fda2bafbbf6a430de463ddb5a77c53277b2301e6"
ROOTS = ("BOOT-INF/classes/db/migration/", "BOOT-INF/classes/db/migration-social/")
CLASS = "BOOT-INF/classes/vn/covie/database/NeedV051OfflineMigration.class"
NAME = re.compile(r"[a-f0-9]{64}")
REV = re.compile(r"[a-f0-9]{40}")
MIGRATION = re.compile(r"V([0-9]{3})__[^/]+\.sql")


class Hold(ValueError):
    """Deliberate fail-closed hold; no application or data is modified."""


def require(good, reason):
    if not good:
        raise Hold(reason)


def sha(path: Path):
    require(not path.is_symlink() and path.is_file(), "Missing or nonregular verified input.")
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def blob(content):
    return hashlib.sha256(content).hexdigest()


@dataclass(frozen=True)
class ArtifactPair:
    prior_revision: str
    candidate_revision: str
    prior_jar: str
    candidate_jar: str
    candidate_web: str

    def validate(self):
        require(bool(REV.fullmatch(self.prior_revision)) and bool(REV.fullmatch(self.candidate_revision))
                and self.prior_revision != self.candidate_revision, "Two exact distinct Git revisions required.")
        require(all(NAME.fullmatch(x) for x in [self.prior_jar, self.candidate_jar, self.candidate_web]),
                "Missing expected independent CI artifact digest.")


def migrations(jar: Path):
    """Include companions/callbacks/other resources in both migration trees, exact bytes."""
    with zipfile.ZipFile(jar) as f:
        entries = [x for x in f.infolist() if any(
            x.filename.startswith(root) for root in ROOTS)]
        files = {}
        names = set()
        limit = 8 * 1024**2
        for entry in entries:
            name = entry.filename
            require(name not in names and "\\" not in name
                    and not any(p in ("", ".", "..") for p in name.rstrip("/").split("/")),
                    "Duplicate or ambiguous migration archive path.")
            names.add(name)
            mode = (entry.external_attr >> 16) & 0xffff
            require(not stat.S_ISLNK(mode), "Symlink in migration archive.")
            if not entry.is_dir():
                require(entry.file_size <= limit, "Unexpected migration resource size.")
                limit -= entry.file_size
                files[name] = blob(f.read(entry))
        return files


def check_bundle(active_jar: Path, bundle: Path, observed_revision: str, pair: ArtifactPair):
    pair.validate()
    require(observed_revision == pair.prior_revision, "Active revision changed.")
    require(bundle.is_dir() and not bundle.is_symlink(), "Wrong candidate directory.")
    require({p.name for p in bundle.iterdir()} == {"api.jar", "web.tgz", "SHA256SUMS"},
            "Candidate bundle must contain exactly the three CI assets; partial/previous release held.")
    require(sha(active_jar) == pair.prior_jar, "Installed API differs from approved baseline.")
    expected = {"api.jar": pair.candidate_jar, "web.tgz": pair.candidate_web}
    for name, digest in expected.items():
        artifact = bundle / name
        require(not artifact.is_symlink() and artifact.is_file() and
                0 < artifact.stat().st_size <= 180 * 1024**2, "Invalid bundle asset size or type.")
        require(sha(artifact) == digest, "CI artifact hash changed.")
    checksum = bundle / "SHA256SUMS"
    require(not checksum.is_symlink() and checksum.is_file() and checksum.stat().st_size <= 512,
            "Unsafe checksum manifest.")
    lines = checksum.read_text(encoding="ascii").splitlines()
    require(len(lines) == 2 and set(lines) == {d + "  " + f for f, d in expected.items()},
            "Checksum manifest does not match independently approved CI hashes.")

    old, new = migrations(active_jar), migrations(bundle / "api.jar")
    require(SQL not in old and new.get(SQL) == SQL_SHA
            and {k: v for k, v in new.items() if k != SQL} == old,
            "Only exact V051 SQL may be added; historical migrations and companions must be byte-identical.")
    for root in ROOTS:
        versions = []
        for name in old:
            if (root.endswith("migration/") and name.startswith(root)) or (
                    root.endswith("migration-social/") and
                    (name.startswith(root) or name.startswith(ROOTS[0] + "future/"))):
                match = MIGRATION.fullmatch(PurePosixPath(name).name)
                if match:
                    versions.append(int(match.group(1)))
        require(sorted(versions) == list(range(1, 51)), "Unknown or incomplete baseline migration lineage.")
    with zipfile.ZipFile(bundle / "api.jar") as candidate:
        require(candidate.namelist().count(CLASS) == 1, "Missing or duplicate offline migration entrypoint.")

    return {
        "prior_revision": pair.prior_revision,
        "candidate_revision": pair.candidate_revision,
        "prior_jar_sha256": pair.prior_jar,
        "candidate_jar_sha256": pair.candidate_jar,
        "candidate_web_sha256": pair.candidate_web,
        "v051_sha256": SQL_SHA,
        "historical_migration_set_sha256": blob(json.dumps(old, sort_keys=True).encode()),
        "status": "artifact-preflight-only",
    }


def recovery_action(version, exposed, enhanced_ever, candidate_verified, legacy_pair_verified):
    """Conservative recovery policy; classification only, no action performed.

    exposed means *any ordinary traffic/workers have resumed* after the snapshot.
    enhanced_ever includes unknown exposure or any enhanced data in the database.
    """
    if version not in (50, 51):
        return "hold-inspect-history-and-keep-writers-fenced"
    if enhanced_ever is not False:
        return ("keep-v051-aware-api-writes-off" if version == 51 and candidate_verified is True
                else "hold-affected-paths-and-forward-fix")
    if version == 50 and exposed is False:
        return "verify-original-v050-pair-and-resume"
    if version == 51 and candidate_verified is True:
        return "keep-v051-aware-api-writes-off"
    if version == 51 and exposed is False and legacy_pair_verified is True:
        return "verified-v050-pair-only-with-enhanced-writes-proven-never-exposed"
    return "hold-affected-paths-and-forward-fix"


def main() -> int:
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--active-jar", type=Path, required=True)
    p.add_argument("--bundle", type=Path, required=True)
    p.add_argument("--active-revision-file", type=Path, required=True)
    p.add_argument("--prior-revision", required=True)
    p.add_argument("--candidate-revision", required=True)
    p.add_argument("--prior-jar-sha256", required=True)
    p.add_argument("--candidate-jar-sha256", required=True)
    p.add_argument("--candidate-web-sha256", required=True)
    a = p.parse_args()
    try:
        require(a.active_revision_file.is_file() and not a.active_revision_file.is_symlink()
                and a.active_revision_file.stat().st_size <= 128, "Invalid active revision material.")
        print(json.dumps(check_bundle(a.active_jar, a.bundle, a.active_revision_file.read_text().strip(),
              ArtifactPair(a.prior_revision, a.candidate_revision, a.prior_jar_sha256,
                           a.candidate_jar_sha256, a.candidate_web_sha256)), sort_keys=True))
        return 0
    except (Hold, OSError, UnicodeError, zipfile.BadZipFile) as error:
        # Input filenames and command-line values may be sensitive. Only own fixed messages.
        print(str(error) if isinstance(error, Hold) else "File/archive verification failed.")
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
