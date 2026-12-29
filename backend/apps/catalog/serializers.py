"""Catalog serializers (P15: meeting_link is NEVER included in public serializers)."""

from rest_framework import serializers

from .models import Session, SessionCategory, SessionLocation
from .storage import public_image_url


class SessionCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = SessionCategory
        fields = ["id", "slug", "name", "description"]


class SessionLocationSerializer(serializers.ModelSerializer):
    class Meta:
        model = SessionLocation
        fields = ["display_name", "city", "region", "country_code", "public_address", "latitude", "longitude"]


class PublicSessionSerializer(serializers.ModelSerializer):
    """Public catalog/detail serializer — intentionally omits meeting_link (P15)."""

    creator_name = serializers.CharField(source="creator.name", read_only=True)
    seats_available = serializers.IntegerField(read_only=True)
    image_url = serializers.SerializerMethodField()
    category_slug = serializers.CharField(source="category.slug", read_only=True, default=None)
    category_name = serializers.CharField(source="category.name", read_only=True, default=None)
    tags = serializers.SlugRelatedField(many=True, read_only=True, slug_field="slug")
    location = SessionLocationSerializer(read_only=True)

    class Meta:
        model = Session
        fields = [
            "id",
            "creator_id",
            "creator_name",
            "title",
            "description",
            "category_slug",
            "category_name",
            "tags",
            "session_format",
            "location",
            "starts_at",
            "ends_at",
            "creator_tz",
            "capacity",
            "seats_taken",
            "seats_available",
            "price_paise",
            "cancel_cutoff_hours",
            "image_url",
            "status",
        ]
        read_only_fields = fields

    def get_image_url(self, obj: Session) -> str:
        return public_image_url(obj.image_key)


class CreatorSessionSerializer(serializers.ModelSerializer):
    """Creator-facing serializer with explicit writable fields and private meeting_link."""

    seats_available = serializers.IntegerField(read_only=True)
    image_url = serializers.SerializerMethodField()
    category_slug = serializers.SlugRelatedField(
        source="category",
        slug_field="slug",
        queryset=SessionCategory.objects.all(),
        required=False,
        allow_null=True,
    )

    class Meta:
        model = Session
        fields = [
            "id",
            "title",
            "description",
            "category_slug",
            "session_format",
            "starts_at",
            "ends_at",
            "creator_tz",
            "capacity",
            "seats_taken",
            "seats_available",
            "price_paise",
            "cancel_cutoff_hours",
            "meeting_link",
            "image_key",
            "image_url",
            "status",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "seats_taken", "seats_available", "image_key", "image_url", "status", "created_at", "updated_at"]

    def get_image_url(self, obj: Session) -> str:
        return public_image_url(obj.image_key)

    def validate(self, attrs):
        starts_at = attrs.get("starts_at", getattr(self.instance, "starts_at", None))
        ends_at = attrs.get("ends_at", getattr(self.instance, "ends_at", None))
        if starts_at and ends_at and ends_at <= starts_at:
            raise serializers.ValidationError("ends_at must be after starts_at.")
        return attrs
