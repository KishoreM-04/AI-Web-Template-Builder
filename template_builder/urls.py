"""URL configuration for template_builder project."""
from django.urls import path

from . import views

urlpatterns = [
    path("", views.index, name="index"),
    path("api/health/", views.health_check, name="health_check"),
    path("api/generate/", views.generate_template, name="generate_template"),
]
