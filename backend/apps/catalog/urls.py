from django.urls import path

from .views import (
    CreatorCancelView,
    CreatorImageUploadView,
    CreatorPublishView,
    CreatorSessionBookingsView,
    CreatorSessionDetailView,
    CreatorSessionListCreateView,
    PublicSessionDetailView,
    PublicSessionListView,
)

urlpatterns = [
    path("sessions", PublicSessionListView.as_view(), name="session-list"),
    path("sessions/<uuid:session_id>", PublicSessionDetailView.as_view(), name="session-detail"),
    path("creator/sessions", CreatorSessionListCreateView.as_view(), name="creator-sessions"),
    path("creator/sessions/<uuid:session_id>", CreatorSessionDetailView.as_view(), name="creator-session-detail"),
    path("creator/sessions/<uuid:session_id>/publish", CreatorPublishView.as_view(), name="creator-session-publish"),
    path("creator/sessions/<uuid:session_id>/cancel", CreatorCancelView.as_view(), name="creator-session-cancel"),
    path("creator/sessions/<uuid:session_id>/image", CreatorImageUploadView.as_view(), name="creator-session-image"),
    path("creator/sessions/<uuid:session_id>/bookings", CreatorSessionBookingsView.as_view(), name="creator-session-bookings"),
]
