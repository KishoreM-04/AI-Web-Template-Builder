"""URL configuration for template_builder project."""
from django.urls import path

from . import views

urlpatterns = [
    path("", views.index, name="index"),
    path("api/generate/", views.generate_template, name="generate_template"),
]
