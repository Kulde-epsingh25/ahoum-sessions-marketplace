from django.urls import path

from .views import (
    BecomeCreatorView,
    DevLoginView,
    GoogleCallbackView,
    GoogleStartView,
    LogoutView,
    MeView,
    RefreshView,
)

urlpatterns = [
    path("auth/google/start", GoogleStartView.as_view(), name="google-start"),
    path("auth/google/callback", GoogleCallbackView.as_view(), name="google-callback"),
    path("auth/refresh", RefreshView.as_view(), name="token-refresh"),
    path("auth/logout", LogoutView.as_view(), name="logout"),
    path("auth/dev-login", DevLoginView.as_view(), name="dev-login"),
    path("me", MeView.as_view(), name="me"),
    path("me/become-creator", BecomeCreatorView.as_view(), name="become-creator"),
]
