from django.urls import path

from .views import (
    ConversationDetailDeleteView,
    ConversationListCreateView,
    ConversationMessageCreateView,
)

urlpatterns = [
    path("companion/conversations", ConversationListCreateView.as_view(), name="companion-conversations"),
    path(
        "companion/conversations/<uuid:conv_id>",
        ConversationDetailDeleteView.as_view(),
        name="companion-conversation-detail",
    ),
    path(
        "companion/conversations/<uuid:conv_id>/messages",
        ConversationMessageCreateView.as_view(),
        name="companion-conversation-messages",
    ),
]
