from rest_framework import serializers

from .models import GrowthGoal, Reflection


class GrowthGoalSerializer(serializers.ModelSerializer):
    class Meta:
        model = GrowthGoal
        fields = ["id", "title", "archived", "created_at"]
        read_only_fields = ["id", "created_at"]


class ReflectionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Reflection
        fields = ["id", "prompt", "body", "created_at", "updated_at"]
        read_only_fields = ["id", "created_at", "updated_at"]
