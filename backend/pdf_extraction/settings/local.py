from dj_database_url import parse
from pdf_extraction.settings.base import *


# Security Settings

DEBUG = True
SECRET_KEY = SECRET_KEY or 'local-only-secret-key-never-used-in-production'
JWT_SECRET = JWT_SECRET or SECRET_KEY
ALLOWED_HOSTS = ['127.0.0.1', 'localhost']


# Databases: SQLite unless DATABASE_URL is set

DATABASES = {
    'default': parse(env('DATABASE_URL', f'sqlite:///{BASE_DIR / "db.sqlite3"}'))
}
