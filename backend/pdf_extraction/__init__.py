from os import environ


def set_default_settings():
    # Vercel sets VERCEL=1 at build time and at runtime. Without this a missing
    # DJANGO_SETTINGS_MODULE would publish the site with DEBUG=True.
    name = 'prod' if environ.get('VERCEL') else 'local'
    environ.setdefault('DJANGO_SETTINGS_MODULE', f'pdf_extraction.settings.{name}')
