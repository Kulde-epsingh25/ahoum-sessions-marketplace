from django.urls import path

from .views import MarkNotificationReadView, MyNotificationsView

urlpatterns = [
    path("me/notifications", MyNotificationsView.as_view(), name="my-notifications"),
    path("me/notifications/<uuid:notification_id>/read", MarkNotificationReadView.as_view(), name="notification-read"),
]
