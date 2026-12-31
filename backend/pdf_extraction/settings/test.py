from dj_database_url import parse
from pdf_extraction.settings.base import *


SECRET_KEY = 'test-secret-key-with-at-least-32-bytes-length'
JWT_SECRET = SECRET_KEY
ALLOWED_HOSTS = ['testserver']
PASSWORD_HASHERS = ['django.contrib.auth.hashers.MD5PasswordHasher']
DATABASES = {
    'default': parse(env('TEST_DATABASE_URL', f'sqlite:///{BASE_DIR / "test.sqlite3"}'))
}
