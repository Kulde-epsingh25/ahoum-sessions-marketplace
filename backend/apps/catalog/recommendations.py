"""Weighted content-based similar-session recommendations & Haversine nearby helper.

Similarity formula:
  S(a, b) = 0.35 * C + 0.25 * T + 0.20 * D + 0.10 * F + 0.10 * P
where:
  C = category match (0 or 1)
  T = tag Jaccard overlap (0..1)
  D = title + description token/fuzzy similarity (0..1)
  F = session_format match (0 or 1)
  P = price & duration similarity (0..1)
"""

from __future__ import annotations

import math
from typing import TYPE_CHECKING

from django.db.models import QuerySet

from .search import score_text_similarity

if TYPE_CHECKING:
    from .models import Session


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Great-circle distance between two WGS-84 points in kilometers."""
    r = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlam = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlam / 2) ** 2
    return 2 * r * math.asin(min(1.0, math.sqrt(a)))


def filter_nearby_sessions(
    qs: QuerySet[Session], lat: float, lng: float, radius_km: float
) -> list[tuple[Session, float]]:
    """Filter published sessions with public coordinates within radius_km (bounding box + Haversine)."""
    lat_delta = radius_km / 111.0
    cos_lat = max(0.05, math.cos(math.radians(lat)))
    lng_delta = radius_km / (111.0 * cos_lat)

    candidates = qs.select_related("location").filter(
        location__latitude__gte=lat - lat_delta,
        location__latitude__lte=lat + lat_delta,
        location__longitude__gte=lng - lng_delta,
        location__longitude__lte=lng + lng_delta,
    )
    matches: list[tuple[Session, float]] = []
    for s in candidates:
        loc = s.location
        if loc.latitude is None or loc.longitude is None:
            continue
        dist = haversine_km(lat, lng, loc.latitude, loc.longitude)
        if dist <= radius_km:
            matches.append((s, round(dist, 2)))
    matches.sort(key=lambda item: (item[1], item[0].starts_at))
    return matches


def _price_duration_similarity(a: Session, b: Session) -> float:
    max_price = max(a.price_paise, b.price_paise, 1)
    price_sim = 1.0 if a.price_paise == b.price_paise else max(0.0, 1.0 - abs(a.price_paise - b.price_paise) / max_price)
    dur_a = max(1.0, (a.ends_at - a.starts_at).total_seconds())
    dur_b = max(1.0, (b.ends_at - b.starts_at).total_seconds())
    dur_sim = min(dur_a, dur_b) / max(dur_a, dur_b)
    return 0.5 * price_sim + 0.5 * dur_sim


def score_session_pair(target: Session, candidate: Session, target_tags: set, cand_tags: set) -> float:
    c_score = 1.0 if (target.category_id and target.category_id == candidate.category_id) else 0.0
    union = target_tags | cand_tags
    t_score = (len(target_tags & cand_tags) / len(union)) if union else 0.0
    raw_text = score_text_similarity(target.title, candidate.title, candidate.description, "")
    d_score = min(1.0, raw_text / 3.5)
    f_score = 1.0 if target.session_format == candidate.session_format else 0.0
    p_score = _price_duration_similarity(target, candidate)
    return round(0.35 * c_score + 0.25 * t_score + 0.20 * d_score + 0.10 * f_score + 0.10 * p_score, 4)


def get_similar_sessions(target: Session, candidates: QuerySet[Session], limit: int = 4) -> list[Session]:
    """Return up to `limit` most similar published sessions ordered by weighted score."""
    target_tags = set(target.tags.values_list("id", flat=True))
    scored: list[tuple[float, Session]] = []
    for cand in candidates.exclude(pk=target.id).prefetch_related("tags"):
        cand_tags = {t.id for t in cand.tags.all()}
        s = score_session_pair(target, cand, target_tags, cand_tags)
        scored.append((s, cand))
    scored.sort(key=lambda item: (-item[0], item[1].starts_at))
    return [cand for _, cand in scored[:limit]]
