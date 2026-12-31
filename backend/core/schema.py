from json import load
from pathlib import Path
from strawberry import Schema
from strawberry.exceptions import StrawberryGraphQLError
from strawberry.extensions import MaskErrors, QueryDepthLimiter, SchemaExtension
from strawberry.tools import merge_types
from strawberry.utils.str_converters import to_snake_case
from strawberry_django.optimizer import DjangoOptimizerExtension
from core.decorators import get_user
from core.schemas.user import Query as user_query
from core.schemas.user import Mutation as user_mutation
from core.schemas.vat import Query as vat_query
from core.schemas.vat import Mutation as vat_mutation


queries = (
    user_query,
    vat_query,
)

mutations = (
    user_mutation,
    vat_mutation,
)


Query = merge_types('Query', queries)
Mutation = merge_types('Mutation', mutations)

with open(Path(__file__).resolve().parent / 'permissions.json') as file:
    PERMISSIONS = load(file)

MAX_QUERY_DEPTH = 10


class PermissionExtension(SchemaExtension):
    def resolve(self, _next, root, info, *args, **kwargs):
        user = get_user(info.context)
        model_name = root.__class__.__name__
        field_name = to_snake_case(info.field_name)
        permissions = PERMISSIONS.get(model_name, {}).get(field_name, [])
        if permissions and not (
            user and ('ALL' in permissions or user.role in permissions)
        ):
            return None
        return _next(root, info, *args, **kwargs)


def should_mask_error(error):
    # Only our own errors and GraphQL syntax/validation errors reach the client
    original = error.original_error
    return original is not None and not isinstance(original, StrawberryGraphQLError)


class LoggedSchema(Schema):
    def process_errors(self, errors, execution_context=None):
        # Client facing errors are expected, only log the unexpected ones
        errors = [error for error in errors if should_mask_error(error)]
        if errors:
            super().process_errors(errors, execution_context)


schema = LoggedSchema(
    query=Query,
    mutation=Mutation,
    extensions=[
        PermissionExtension,
        DjangoOptimizerExtension,
        lambda: QueryDepthLimiter(max_depth=MAX_QUERY_DEPTH),
        lambda: MaskErrors(should_mask_error=should_mask_error),
    ]
)
