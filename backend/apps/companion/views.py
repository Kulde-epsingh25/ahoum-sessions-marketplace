"""Strictly owner-only endpoints for the AI Companion reflection space."""

from __future__ import annotations

from django.db.models import Count
from django.utils import timezone
from rest_framework import permissions, response, status, views

from config.exceptions import AppError

from .models import Conversation, ConversationMessage, MessageRole
from .serializers import (
    ConversationDetailSerializer,
    ConversationMessageSerializer,
    ConversationSummarySerializer,
)
from .services import generate_companion_reply


class ConversationListCreateView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        qs = (
            Conversation.objects.filter(user=request.user)
            .annotate(message_count=Count("messages"))
            .order_by("-updated_at", "-created_at")
        )
        return response.Response(ConversationSummarySerializer(qs, many=True).data)

    def post(self, request):
        raw_title = str(request.data.get("title", "")).strip()
        title = raw_title[:120] if raw_title else "New reflection"
        conv = Conversation.objects.create(user=request.user, title=title)
        return response.Response(
            ConversationDetailSerializer(conv).data, status=status.HTTP_201_CREATED
        )


class ConversationDetailDeleteView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def _get_owned(self, user, conv_id) -> Conversation:
        conv = Conversation.objects.filter(pk=conv_id, user=user).first()
        if not conv:
            raise AppError("Conversation not found.", code="NOT_FOUND", status_code=404)
        return conv

    def get(self, request, conv_id):
        conv = self._get_owned(request.user, conv_id)
        return response.Response(ConversationDetailSerializer(conv).data)

    def delete(self, request, conv_id):
        conv = self._get_owned(request.user, conv_id)
        conv.delete()
        return response.Response(status=status.HTTP_204_NO_CONTENT)


class ConversationMessageCreateView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, conv_id):
        conv = Conversation.objects.filter(pk=conv_id, user=request.user).first()
        if not conv:
            raise AppError("Conversation not found.", code="NOT_FOUND", status_code=404)

        content = str(request.data.get("content", "")).strip()
        if not content:
            raise AppError("Message content cannot be empty.", code="VALIDATION_ERROR", status_code=400)
        if len(content) > 2000:
            raise AppError(
                "Please keep messages under 2,000 characters.",
                code="VALIDATION_ERROR",
                status_code=400,
            )

        user_msg = ConversationMessage.objects.create(
            conversation=conv, role=MessageRole.USER, content=content
        )

        # Auto-title first message cleanly
        if conv.title == "New reflection":
            conv.title = (content[:56] + "…") if len(content) > 56 else content

        reply = generate_companion_reply(content)
        assistant_msg = ConversationMessage.objects.create(
            conversation=conv,
            role=MessageRole.ASSISTANT,
            content=reply.content,
            provider=reply.provider,
            safety_flagged=reply.safety_flagged,
        )
        conv.updated_at = timezone.now()
        conv.save(update_fields=["title", "updated_at"])

        return response.Response(
            {
                "conversation_id": str(conv.id),
                "conversation_title": conv.title,
                "user_message": ConversationMessageSerializer(user_msg).data,
                "assistant_message": ConversationMessageSerializer(assistant_msg).data,
            },
            status=status.HTTP_201_CREATED,
        )
