from django.urls import path

from .views import (
    GrowthGoalDetailView,
    GrowthGoalListCreateView,
    GrowthTimelineView,
    ReflectionDeleteView,
    ReflectionListCreateView,
)

urlpatterns = [
    path("growth/goals", GrowthGoalListCreateView.as_view(), name="growth-goals"),
    path("growth/goals/<uuid:goal_id>", GrowthGoalDetailView.as_view(), name="growth-goal-detail"),
    path("growth/reflections", ReflectionListCreateView.as_view(), name="growth-reflections"),
    path(
        "growth/reflections/<uuid:reflection_id>",
        ReflectionDeleteView.as_view(),
        name="growth-reflection-delete",
    ),
    path("growth/timeline", GrowthTimelineView.as_view(), name="growth-timeline"),
]
