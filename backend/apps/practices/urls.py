from django.urls import path

from .views import (
    PracticeCompleteView,
    PracticeDetailView,
    PracticeListView,
    PracticeSaveToggleView,
)

urlpatterns = [
    path("practices", PracticeListView.as_view(), name="practices-list"),
    path("practices/<slug:slug>", PracticeDetailView.as_view(), name="practice-detail"),
    path("practices/<slug:slug>/save", PracticeSaveToggleView.as_view(), name="practice-save"),
    path("practices/<slug:slug>/complete", PracticeCompleteView.as_view(), name="practice-complete"),
]
