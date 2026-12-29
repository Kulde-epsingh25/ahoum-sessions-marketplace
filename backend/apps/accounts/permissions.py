"""RBAC permission classes (P11)."""

from rest_framework.permissions import BasePermission

from .models import UserRole


class IsCreator(BasePermission):
    """Allow access only to authenticated users with role == 'creator'."""

    message = "Creator role is required for this action."

    def has_permission(self, request, view) -> bool:
        user = request.user
        return bool(user and user.is_authenticated and user.role == UserRole.CREATOR)


class IsOwner(BasePermission):
    """Object-level permission checking obj.user_id or obj.creator_id."""

    def has_object_permission(self, request, view, obj) -> bool:
        owner_id = getattr(obj, "user_id", None) or getattr(obj, "creator_id", None)
        return bool(request.user and request.user.is_authenticated and owner_id == request.user.id)
