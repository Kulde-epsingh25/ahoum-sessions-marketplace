from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .services import receive_razorpay_webhook


class RazorpayWebhookView(APIView):
    """Durably receive and enqueue verified Razorpay webhooks for async processing."""

    permission_classes = [AllowAny]
    throttle_scope = "webhook"

    def post(self, request):
        sig = request.headers.get("X-Razorpay-Signature", "")
        event_id = request.headers.get("X-Razorpay-Event-Id", "")
        outcome = receive_razorpay_webhook(request.body, sig, event_id)
        return Response({"status": outcome}, status=200)
