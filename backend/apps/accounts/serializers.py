"""Account serializers (role is strictly read-only in profile updates — P11)."""

from rest_framework import serializers

from .models import User


class UserProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["id", "email", "name", "avatar_url", "role", "created_at"]
        read_only_fields = ["id", "email", "role", "created_at"]
