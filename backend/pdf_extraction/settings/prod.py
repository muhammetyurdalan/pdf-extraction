from django.core.exceptions import ImproperlyConfigured
from dj_database_url import parse
from pdf_extraction.settings.base import *


missing = [key for key in ('SECRET_KEY', 'DATABASE_URL') if not env(key)]
if missing:
    raise ImproperlyConfigured(f'Missing environment variables: {", ".join(missing)}')


# Security Settings

VERCEL_HOSTS = [
    env(key) for key in (
        'VERCEL_URL', 'VERCEL_BRANCH_URL', 'VERCEL_PROJECT_PRODUCTION_URL'
    ) if env(key)
]
ALLOWED_HOSTS = ALLOWED_HOSTS + VERCEL_HOSTS
CSRF_TRUSTED_ORIGINS = [f'https://{host}' for host in ALLOWED_HOSTS]
SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True


# Databases

# Serverless instances must not hold connections open, and transaction poolers
# (Neon, Supabase, PgBouncer) do not support server side cursors.
DATABASES = {
    'default': {
        **parse(env('DATABASE_URL'), conn_max_age=0),
        'DISABLE_SERVER_SIDE_CURSORS': True,
    }
}
