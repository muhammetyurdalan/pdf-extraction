from django.conf import settings
from django.contrib.auth import get_user_model
from functools import wraps
from jwt import decode, ExpiredSignatureError, InvalidTokenError
from typing import Any
from core.errors import check, Error


User = get_user_model()


def get_user(context):
    return getattr(context, 'user', None)


def append_user(context, user):
    setattr(context, 'user', user)


def check_role(user, roles):
    return 'ALL' in roles or user.role in roles


async def authenticate(info):
    token = info.context.request.headers.get('authorization')
    check(token, 'ERR001')
    try:
        decoded_token = decode(
            token,
            settings.JWT_SECRET,
            algorithms=[settings.JWT_ALGORITHM],
            options={'require': ['email', 'exp']}
        )
    except ExpiredSignatureError:
        raise Error('ERR003')
    except InvalidTokenError:
        raise Error('ERR002')
    user = await User.objects.select_related('company').filter(
        email=decoded_token['email'], is_active=True
    ).afirst()
    check(user, 'ERR010')
    check(user.company_id, 'ERR029')
    append_user(info.context, user)
    return user


def permission_required(*roles):
    def wrapper(func):
        @wraps(func)
        async def wrapped(root, info, **kwargs: Any):
            user = await authenticate(info)
            check(check_role(user, roles), 'ERR001')
            return await func(root, info, **kwargs)
        return wrapped
    return wrapper
