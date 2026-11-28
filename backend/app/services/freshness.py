"""R6: Freshness analysis on uploaded return evidence using Pillow EXIF.

Extracts DateTimeOriginal, Software tags, and image resolution.
Soft signals only: added to reasons, never blocks alone.
Flags:
- NO_EXIF: image lacks EXIF metadata
- OLDER_THAN_CHALLENGE: DateTimeOriginal older than challenge creation time
- SOFTWARE_EDITED: Software tag present (e.g. Photoshop, GIMP)
- LOW_RESOLUTION: Width or height < 640 px
"""

from __future__ import annotations

import io
from datetime import UTC, datetime

from PIL import ExifTags, Image

from app.schemas import Freshness, FreshnessFlag


def check_freshness(image_bytes: bytes, challenge_issued_at: datetime | None = None) -> Freshness:
    flags: list[FreshnessFlag] = []
    exif_present = False
    captured_at: datetime | None = None

    try:
        with Image.open(io.BytesIO(image_bytes)) as img:
            width, height = img.size
            if width < 640 or height < 640:
                flags.append(FreshnessFlag.LOW_RESOLUTION)

            exif_raw = img.getexif()
            if exif_raw:
                exif_dict = {ExifTags.TAGS.get(k, k): v for k, v in exif_raw.items()}
                exif_present = True

                # Software tag check
                if "Software" in exif_dict:
                    flags.append(FreshnessFlag.SOFTWARE_EDITED)

                # Date time check
                date_str = exif_dict.get("DateTimeOriginal") or exif_dict.get("DateTime")
                if date_str:
                    try:
                        # Standard EXIF format: "YYYY:MM:DD HH:MM:SS"
                        parsed_dt = datetime.strptime(str(date_str), "%Y:%m:%d %H:%M:%S").replace(
                            tzinfo=UTC
                        )
                        captured_at = parsed_dt
                        if challenge_issued_at and parsed_dt < challenge_issued_at:
                            flags.append(FreshnessFlag.OLDER_THAN_CHALLENGE)
                    except Exception:
                        pass
            else:
                flags.append(FreshnessFlag.NO_EXIF)
    except Exception:
        flags.append(FreshnessFlag.NO_EXIF)

    return Freshness(
        exif_present=exif_present,
        captured_at=captured_at,
        flags=flags,
    )
