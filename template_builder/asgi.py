"""ASGI config for template_builder project."""
import os
from django.core.asgi import get_asgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "template_builder.settings")
application = get_asgi_application()
