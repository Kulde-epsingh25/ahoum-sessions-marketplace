from django.urls import path

from .views import (
    MyPractitionerProfileView,
    PractitionerDetailView,
    PractitionerListView,
)

urlpatterns = [
    path("practitioners", PractitionerListView.as_view(), name="practitioners-list"),
    path("practitioners/<uuid:user_id>", PractitionerDetailView.as_view(), name="practitioner-detail"),
    path("me/practitioner-profile", MyPractitionerProfileView.as_view(), name="my-practitioner-profile"),
]
