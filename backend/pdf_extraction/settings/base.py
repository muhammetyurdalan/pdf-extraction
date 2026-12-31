from dotenv import load_dotenv
from os import environ
from pathlib import Path


# Path Settings

BASE_DIR = Path(__file__).resolve().parent.parent.parent
load_dotenv(BASE_DIR / '.env')


def env(key, default=None):
    return environ.get(key) or default


def env_list(key, default=''):
    return [item.strip() for item in env(key, default).split(',') if item.strip()]


# Security Settings

SECRET_KEY = env('SECRET_KEY')
JWT_SECRET = env('JWT_SECRET', SECRET_KEY)
JWT_ALGORITHM = 'HS256'
JWT_EXPIRE_DAYS = 14

DEBUG = False
ALLOWED_HOSTS = env_list('ALLOWED_HOSTS')


# Application Definition

AUTH_USER_MODEL = 'core.User'
DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'
ROOT_URLCONF = 'pdf_extraction.urls'
ASGI_APPLICATION = 'pdf_extraction.asgi.application'

INSTALLED_APPS = [
    'django.contrib.auth',
    'django.contrib.admin',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'whitenoise.runserver_nostatic',
    'django.contrib.staticfiles',
    'strawberry_django',
    'health_check',
    'core',
]

MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
    'whitenoise.middleware.WhiteNoiseMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]


# Files

# Vercel Functions reject request bodies over 4.5 MB
UPLOAD_MAX_SIZE = 4 * 1024 * 1024
PDF_MAX_PAGES = 30


# Password Validation

VALIDATORS = 'django.contrib.auth.password_validation'
AUTH_PASSWORD_VALIDATORS = [
    {'NAME': f'{VALIDATORS}.UserAttributeSimilarityValidator'},
    {'NAME': f'{VALIDATORS}.MinimumLengthValidator'},
    {'NAME': f'{VALIDATORS}.CommonPasswordValidator'},
    {'NAME': f'{VALIDATORS}.NumericPasswordValidator'},
]


# Internationalization

LANGUAGE_CODE = 'tr'
TIME_ZONE = 'Europe/Istanbul'
USE_I18N = True
USE_TZ = True


# Static Files (only the Django admin uses them; WhiteNoise serves them)

STATIC_URL = '/api/static/'
WHITENOISE_USE_FINDERS = True


# Strawberry Django

STRAWBERRY_DJANGO = {
    'MAP_AUTO_ID_AS_GLOBAL_ID': False,
    'PAGINATION_DEFAULT_LIMIT': 100,
    'PAGINATION_MAX_LIMIT': 200,
}


# Logging

LOGGING = {
    'version': 1,
    'disable_existing_loggers': False,
    'formatters': {
        'console': {
            'format': '%(asctime)s %(name)-12s %(levelname)-8s %(message)s'
        },
    },
    'handlers': {
        'console': {
            'class': 'logging.StreamHandler',
            'formatter': 'console'
        },
    },
    'root': {'level': 'INFO', 'handlers': ['console']},
    # pdfminer reports every malformed font as a warning
    'loggers': {'pdfminer': {'level': 'ERROR'}},
}
