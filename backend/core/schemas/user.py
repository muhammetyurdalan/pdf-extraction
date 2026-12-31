from asgiref.sync import sync_to_async as s2a
from django.contrib.auth.hashers import make_password
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.db import transaction
import strawberry as sb
import strawberry_django as sbd
from strawberry import Info
from strawberry_django.pagination import OffsetPaginationInput
from typing import List, Optional
from core import enums, inputs, outputs, utils
from core.decorators import append_user, permission_required
from core.errors import check, Error
from core.models import Company


User = utils.User
manager = User.objects


@sb.type
class Query:
    @sbd.field(description='ALL')
    @permission_required('ALL')
    async def user(root, info: Info) -> outputs.User:
        return info.context.user

    @sbd.field(description='ADMIN')
    @permission_required('ADMIN')
    async def users(
        root, info: Info,
        filters: Optional[outputs.UserFilter] = sb.UNSET,
        ordering: Optional[List[outputs.UserOrder]] = sb.UNSET,
        pagination: Optional[OffsetPaginationInput] = sb.UNSET
    ) -> outputs.UsersPaginated:
        users = manager.of(info.context.user).order_by('id')
        if filters:
            users = sbd.filters.apply(filters, users, info)
        requested = utils.get_requested_fields(info)
        count = await users.acount() if 'count' in requested else None
        if ordering:
            users = sbd.ordering.apply_ordering(
                outputs.UserOrder, ordering, info, users
            )
        if pagination:
            users = sbd.pagination.apply(pagination, users)
        return outputs.UsersPaginated(users=users, count=count)


def set_password(user, password):
    try:
        validate_password(password, user)
    except ValidationError:
        raise Error('ERR012')
    user.set_password(password)


def set_company(company, name, tax_number):
    company.name = name.strip()
    company.tax_number = tax_number.strip()
    check(company.tax_number, 'ERR014', fields=['tax_number'])
    return utils.save_instance(company, 'ERR028')


@transaction.atomic
def register(data):
    """A company never stays without its first admin: all or nothing."""
    company = set_company(Company(), data.company_name, data.tax_number)
    user = User(
        company=company, role=enums.Role.ADMIN, first_name=data.first_name,
        last_name=data.last_name, email=utils.normalize_email(data.email)
    )
    set_password(user, data.password)
    return utils.save_instance(user, 'ERR011')


@sb.type
class Mutation:
    @sb.mutation(description='New company and its first admin')
    async def register_company(
        root, info: Info,
        data: inputs.RegisterCompany
    ) -> outputs.SignInResponse:
        user = await s2a(register)(data)
        append_user(info.context, user)
        return outputs.SignInResponse(user=user, token=utils.create_token(user.email))

    @sb.mutation(description='ADMIN. Own company')
    @permission_required('ADMIN')
    async def update_company(
        root, info: Info,
        data: inputs.UpdateCompany
    ) -> outputs.Company:
        company = info.context.user.company
        return await s2a(set_company)(company, data.name, data.tax_number)

    @sb.mutation
    async def sign_in(
        root, info: Info,
        data: inputs.SignIn
    ) -> outputs.SignInResponse:
        email = utils.normalize_email(data.email)
        users = manager.select_related('company')
        user = await users.filter(email=email, is_active=True).afirst()
        if not user:
            # Same hashing time as a wrong password, so that response time
            # does not reveal which emails are registered
            await s2a(make_password)(data.password)
            raise Error('ERR010')
        check(await s2a(user.check_password)(data.password), 'ERR010')
        check(user.company_id, 'ERR029')
        append_user(info.context, user)
        token = utils.create_token(user.email)
        return outputs.SignInResponse(user=user, token=token)

    @sb.mutation(description='ALL. Own name and look')
    @permission_required('ALL')
    async def update_user(
        root, info: Info,
        data: inputs.UpdateUser
    ) -> outputs.User:
        user = info.context.user
        utils.set_attributes(user, data)
        # Only what was sent: an account without a name can still change its look
        fields = [k for k, v in vars(data).items() if v is not sb.UNSET]
        return await s2a(utils.save_instance)(user, 'ERR011', fields)

    @sb.mutation(description='ALL')
    @permission_required('ALL')
    async def change_password(
        root, info: Info,
        data: inputs.ChangePassword
    ) -> outputs.SuccessResponse:
        user = info.context.user
        check(await s2a(user.check_password)(data.current_password), 'ERR026')
        await s2a(set_password)(user, data.new_password)
        await user.asave()
        return outputs.SuccessResponse(success=True)

    @sb.mutation(description='ADMIN')
    @permission_required('ADMIN')
    async def create_user(
        root, info: Info,
        data: inputs.CreateUser
    ) -> outputs.User:
        user = User(company=info.context.user.company)
        utils.set_attributes(user, data, ignored=['email', 'password'])
        user.email = utils.normalize_email(data.email)
        await s2a(set_password)(user, data.password)
        return await s2a(utils.save_instance)(user, 'ERR011')

    @sb.mutation(description='ADMIN')
    @permission_required('ADMIN')
    async def update_admin_user(
        root, info: Info,
        data: inputs.UpdateAdminUser
    ) -> outputs.User:
        users = manager.of(info.context.user).select_related('company')
        user = await users.filter(pk=data.id).afirst()
        check(user, 'ERR013')
        utils.set_attributes(user, data, ignored=['id', 'password'])
        if user.id == info.context.user.id:
            # Otherwise the last admin could lock everyone out
            check(user.is_active and user.role == enums.Role.ADMIN, 'ERR024')
        if data.password:
            await s2a(set_password)(user, data.password)
        return await s2a(utils.save_instance)(user, 'ERR011')
