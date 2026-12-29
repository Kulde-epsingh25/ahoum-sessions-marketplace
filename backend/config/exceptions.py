"""Consistent API error envelope: {"code": "...", "detail": "..."}."""

from __future__ import annotations

from rest_framework import status
from rest_framework.exceptions import APIException
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_exception_handler


class AppError(APIException):
    """Domain error with stable machine-readable code."""

    def __init__(self, detail: str, code: str = "BAD_REQUEST", status_code: int = 400):
        self.status_code = status_code
        self.default_code = code
        super().__init__(detail=detail, code=code)


def custom_exception_handler(exc, context):
    response = drf_exception_handler(exc, context)
    if response is None:
        return response

    if isinstance(exc, AppError):
        return Response(
            {"code": exc.default_code, "detail": str(exc.detail)},
            status=exc.status_code,
        )

    code_map = {
        status.HTTP_400_BAD_REQUEST: "VALIDATION_ERROR",
        status.HTTP_401_UNAUTHORIZED: "UNAUTHORIZED",
        status.HTTP_403_FORBIDDEN: "FORBIDDEN",
        status.HTTP_404_NOT_FOUND: "NOT_FOUND",
        status.HTTP_409_CONFLICT: "CONFLICT",
        status.HTTP_429_TOO_MANY_REQUESTS: "RATE_LIMITED",
    }
    code = code_map.get(response.status_code, "ERROR")
    data = response.data
    if isinstance(data, dict) and "detail" in data and len(data) == 1:
        detail = str(data["detail"])
    else:
        detail = data
    response.data = {"code": code, "detail": detail}
    return response
