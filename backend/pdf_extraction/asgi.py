from django.core.asgi import get_asgi_application
from pdf_extraction import set_default_settings


set_default_settings()
application = get_asgi_application()
