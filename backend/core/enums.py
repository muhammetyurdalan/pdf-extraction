from django.db.models import TextChoices
from strawberry import enum


@enum
class Role(TextChoices):
    ADMIN = 'ADMIN', 'Yönetici'
    MANAGER = 'MANAGER', 'Müdür'
    ACCOUNTANT = 'ACCOUNTANT', 'Muhasebeci'


@enum
class ColorScheme(TextChoices):
    LIGHT = 'LIGHT', 'Açık'
    DARK = 'DARK', 'Koyu'
    AUTO = 'AUTO', 'Sistem'


@enum
class ImportWarning(TextChoices):
    # Invoice totals do not add up, amounts must be checked by hand
    TOTAL_MISMATCH = 'TOTAL_MISMATCH'
    # Withholding (tevkifat) invoice, but the withheld VAT was not found
    WITHHOLDING_NOT_FOUND = 'WITHHOLDING_NOT_FOUND'
