from json import dumps
from strawberry.exceptions import StrawberryGraphQLError


class Error(StrawberryGraphQLError):
    """Client facing error: '{"code": "ERR0xx", ...}' (see errors.txt)."""

    def __init__(self, code, **details):
        super().__init__(dumps({'code': code, **details}, ensure_ascii=False))
        self.code = code
        self.details = details


def check(condition, code, **details):
    # Used instead of assert, which is stripped when Python runs with -O
    if not condition:
        raise Error(code, **details)
