from django.urls import path

from .views import (
    AvatarUploadView,
    BecomeCreatorView,
    DevLoginView,
    EmailLoginView,
    GitHubCallbackView,
    GitHubStartView,
    GoogleCallbackView,
    GoogleStartView,
    LogoutView,
    MeView,
    RefreshView,
    RegisterView,
)

urlpatterns = [
    path("auth/google/start", GoogleStartView.as_view(), name="google-start"),
    path("auth/google/callback", GoogleCallbackView.as_view(), name="google-callback"),
    path("auth/github/start", GitHubStartView.as_view(), name="github-start"),
    path("auth/github/callback", GitHubCallbackView.as_view(), name="github-callback"),
    path("auth/register", RegisterView.as_view(), name="register"),
    path("auth/login", EmailLoginView.as_view(), name="email-login"),
    path("auth/refresh", RefreshView.as_view(), name="token-refresh"),
    path("auth/logout", LogoutView.as_view(), name="logout"),
    path("auth/dev-login", DevLoginView.as_view(), name="dev-login"),
    path("me", MeView.as_view(), name="me"),
    path("me/avatar", AvatarUploadView.as_view(), name="me-avatar"),
    path("me/become-creator", BecomeCreatorView.as_view(), name="become-creator"),
]
