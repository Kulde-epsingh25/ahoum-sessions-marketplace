"""Hybrid ranked search for published sessions.

On PostgreSQL (production/Docker):
  Combines weighted Full-Text Search (SearchVector + SearchRank) for stemming
  with pg_trgm trigram word similarity for typos and near-word matches,
  backed by GIN indexes created in migration 0002_postgres_search_indexes.

On SQLite (local preview / unit tests without PostgreSQL):
  Uses deterministic token + prefix + difflib SequenceMatcher fuzzy scoring
  so near-word queries behave consistently across environments while keeping
  DRF pagination and stable (starts_at, id) tie-breaking intact.
"""

from __future__ import annotations

import re
from difflib import SequenceMatcher
from typing import TYPE_CHECKING

from django.db import connection
from django.db.models import Case, ExpressionWrapper, F, FloatField, IntegerField, Q, QuerySet, When

if TYPE_CHECKING:
    from .models import Session

_TOKEN_RE = re.compile(r"[a-z0-9]+")
_MIN_TOKEN_SIMILARITY = 0.58
_PG_MIN_SIMILARITY = 0.22


def _tokenize(text: str) -> list[str]:
    return _TOKEN_RE.findall(text.lower())


def _best_token_score(token: str, words: list[str]) -> float:
    """Best similarity score for one query token against a field's words."""
    if not token or not words:
        return 0.0
    best = 0.0
    for word in words:
        if word == token:
            return 1.0
        if len(token) >= 3 and (word.startswith(token) or (len(word) >= 4 and token.startswith(word))):
            best = max(best, 0.88)
            continue
        if len(token) >= 3 and token in word:
            best = max(best, 0.78)
            continue
        # Only fuzzy-compare words of vaguely similar length for speed & precision
        if abs(len(word) - len(token)) <= max(3, len(token) // 2):
            ratio = SequenceMatcher(None, token, word).ratio()
            if ratio >= _MIN_TOKEN_SIMILARITY and ratio > best:
                best = ratio
    return best


def score_text_similarity(
    query: str,
    title: str,
    description: str,
    creator_name: str = "",
) -> float:
    """Compute weighted relevance score for a query against session fields."""
    q_norm = query.strip().lower()
    if not q_norm:
        return 0.0
    tokens = _tokenize(q_norm)
    if not tokens:
        return 0.0

    title_l = title.lower()
    desc_l = description.lower()
    creator_l = creator_name.lower()

    title_words = _tokenize(title_l)
    desc_words = _tokenize(desc_l)
    creator_words = _tokenize(creator_l)

    score = 0.0
    matched_tokens = 0
    for tok in tokens:
        t_sim = _best_token_score(tok, title_words)
        d_sim = _best_token_score(tok, desc_words)
        c_sim = _best_token_score(tok, creator_words)
        field_score = max(t_sim * 2.2, d_sim * 1.1, c_sim * 1.3)
        if field_score > 0:
            matched_tokens += 1
            score += field_score

    if matched_tokens == 0:
        return 0.0

    # Phrase boosts for exact substring matches
    if q_norm in title_l:
        score += 1.5
    elif q_norm in desc_l:
        score += 0.6
    elif q_norm in creator_l:
        score += 0.8

    # Prefer results matching a higher fraction of query terms
    coverage = matched_tokens / len(tokens)
    return round(score * (0.65 + 0.35 * coverage), 4)


def _search_postgres(qs: QuerySet[Session], query: str) -> QuerySet[Session]:
    """Native PostgreSQL FTS + pg_trgm trigram ranked search."""
    from django.contrib.postgres.search import (
        SearchQuery,
        SearchRank,
        SearchVector,
        TrigramSimilarity,
        TrigramWordSimilarity,
    )

    # Exact match to the GIN functional index in 0002_postgres_search_indexes.py
    vector = (
        SearchVector("title", weight="A", config="english")
        + SearchVector("description", weight="B", config="english")
    )
    fts_query = SearchQuery(query, search_type="websearch", config="english")

    annotated = qs.annotate(
        search=vector,
        fts_rank=SearchRank(vector, fts_query),
        title_word_sim=TrigramWordSimilarity(query, "title"),
        title_sim=TrigramSimilarity("title", query),
        desc_word_sim=TrigramWordSimilarity(query, "description"),
        creator_word_sim=TrigramWordSimilarity(query, "creator__name"),
    ).annotate(
        relevance=ExpressionWrapper(
            (F("fts_rank") * 2.5)
            + (F("title_word_sim") * 1.8)
            + (F("title_sim") * 1.0)
            + (F("desc_word_sim") * 0.8)
            + (F("creator_word_sim") * 0.9),
            output_field=FloatField(),
        )
    )

    return annotated.filter(
        Q(search=fts_query)
        | Q(title_word_sim__gte=_PG_MIN_SIMILARITY)
        | Q(title_sim__gte=0.18)
        | Q(desc_word_sim__gte=_PG_MIN_SIMILARITY + 0.06)
        | Q(creator_word_sim__gte=_PG_MIN_SIMILARITY + 0.08)
        | Q(title__icontains=query)
        | Q(description__icontains=query)
        | Q(creator__name__icontains=query)
    ).order_by("-relevance", "starts_at", "id")


def _search_fallback(qs: QuerySet[Session], query: str) -> QuerySet[Session]:
    """Deterministic fuzzy similarity fallback for non-PostgreSQL backends."""
    candidates = qs.values_list("id", "title", "description", "creator__name")
    scored: list[tuple[float, object]] = []
    for pk, title, description, creator_name in candidates:
        s = score_text_similarity(query, title or "", description or "", creator_name or "")
        if s > 0:
            scored.append((s, pk))

    if not scored:
        return qs.none()

    # Higher relevance first; ties keep the queryset's original (starts_at, id) order
    scored.sort(key=lambda item: -item[0])
    ordered_ids = [pk for _, pk in scored]
    order_case = Case(
        *[When(pk=pk, then=idx) for idx, pk in enumerate(ordered_ids)],
        output_field=IntegerField(),
    )
    return qs.filter(pk__in=ordered_ids).order_by(order_case, "starts_at", "id")


def search_published_sessions(qs: QuerySet[Session], query: str) -> QuerySet[Session]:
    """Filter and rank published sessions by best similarity to query."""
    cleaned = query.strip()
    if not cleaned:
        return qs
    if connection.vendor == "postgresql":
        return _search_postgres(qs, cleaned)
    return _search_fallback(qs, cleaned)
