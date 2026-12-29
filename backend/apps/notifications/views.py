from django.utils import timezone
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from config.exceptions import AppError

from .models import Notification


class MyNotificationsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        rows = Notification.objects.filter(user=request.user)[:50]
        return Response(
            [
                {
                    "id": str(n.id),
                    "kind": n.kind,
                    "title": n.title,
                    "body": n.body,
                    "read_at": n.read_at,
                    "created_at": n.created_at,
                }
                for n in rows
            ]
        )


class MarkNotificationReadView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, notification_id):
        notif = Notification.objects.filter(pk=notification_id, user=request.user).first()
        if not notif:
            raise AppError("Notification not found.", code="NOT_FOUND", status_code=404)
        if not notif.read_at:
            notif.read_at = timezone.now()
            notif.save(update_fields=["read_at"])
        return Response({"id": str(notif.id), "read_at": notif.read_at})
