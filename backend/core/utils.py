from datetime import timedelta
from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.db import IntegrityError
from django.utils import timezone
from jwt import encode
import strawberry as sb
from core.errors import check, Error


User = get_user_model()


def create_token(email):
    exp = timezone.now() + timedelta(days=settings.JWT_EXPIRE_DAYS)
    payload = {'email': email, 'exp': exp}
    return encode(payload, settings.JWT_SECRET, settings.JWT_ALGORITHM)


def normalize_email(email):
    return User.objects.normalize_email(email.strip()).lower()


def set_attributes(instance, data, ignored=()):
    """Writes the sent (not UNSET) input fields to the instance."""
    for attribute, value in vars(data).items():
        if attribute not in ignored and value is not sb.UNSET:
            setattr(instance, attribute, value)


def save_instance(instance, unique_code, fields=None):
    """Validates and saves all or only the given fields. Sync: wrap with s2a."""
    exclude = None
    if fields is not None:
        exclude = [f.name for f in instance._meta.fields if f.name not in fields]
    try:
        instance.full_clean(
            exclude=exclude, validate_unique=False, validate_constraints=False
        )
    except ValidationError as error:
        raise Error('ERR014', fields=list(error.message_dict))
    try:
        instance.save(update_fields=fields)
    except IntegrityError:
        raise Error(unique_code)
    return instance


def read_upload(file):
    check(file.size <= settings.UPLOAD_MAX_SIZE, 'ERR023')
    return file.read()


def get_requested_fields(info):
    return {s.name for f in info.selected_fields for s in f.selections}
