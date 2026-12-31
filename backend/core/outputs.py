from decimal import Decimal
from django.db.models import Q
import re
import strawberry as sb
import strawberry_django as sbd
from strawberry import Info
from strawberry.permission import BasePermission, PermissionExtension
from strawberry_django.fields.types import field_type_map
from typing import Any, List, Optional
from core import enums, models
from core.decorators import get_user


for key, value in field_type_map.items():
    if 'AutoField' not in key.__name__:
        field_type_map[key] = Optional[value]


class IsAuthorized(BasePermission):
    message = 'User is not authorized to see this field.'

    def has_permission(self, source: Any, info: Info, **kwargs) -> bool:
        user = get_user(info.context)
        if not user:
            return False
        if user.id == source.id:
            return True
        return user.role == enums.Role.ADMIN and user.company_id == source.company_id


def private_email():
    extension = PermissionExtension(permissions=[IsAuthorized()], fail_silently=True)
    # The permission needs the company, load it with the field
    return sbd.field(extensions=[extension], only=['email', 'company_id'])


@sb.type
class SuccessResponse:
    success: bool


@sbd.filter_type(models.User)
class UserFilter:
    role: Optional[sbd.BaseFilterLookup[enums.Role]] = sb.UNSET
    is_active: Optional[bool] = sb.UNSET


@sbd.order_type(models.User)
class UserOrder:
    email: sb.auto
    first_name: sb.auto
    created_at: sb.auto


@sbd.type(models.Company, fields=['id', 'name', 'tax_number'])
class Company:
    pass


@sbd.type(models.User, exclude=['password', 'last_login', 'is_superuser'])
class User:
    company: Optional[Company]
    role: Optional[enums.Role]
    color_scheme: Optional[enums.ColorScheme]
    name: Optional[str]
    email: Optional[str] = private_email()


@sb.type
class UsersPaginated:
    users: Optional[List[User]]
    count: Optional[int]


@sb.type
class SignInResponse:
    user: User
    token: str


SEARCH_FIELDS = [
    'invoice_number', 'seller_name', 'seller_tax_number', 'goods_description'
]
SEARCH_CLASSES = ['iıIİ', 'sşSŞ', 'gğGĞ', 'uüUÜ', 'oöOÖ', 'cçCÇ']


def get_search_pattern(value):
    # icontains cannot match Turkish letters (i/İ, ı/I), so every such letter
    # becomes a character class: 'isildar' also finds 'Işıldar'
    pattern = ''
    for char in value.strip()[:100]:
        letters = next((c for c in SEARCH_CLASSES if char in c), None)
        pattern += f'[{letters}]' if letters else re.escape(char)
    return pattern


# Goods may be left empty by hand, but the official list expects them
EMPTY = Q()
for name in models.REQUIRED_FIELDS + ['goods_description', 'goods_quantity']:
    column = models.Vat._meta.get_field(name)
    if column.null:
        EMPTY |= Q(**{f'{name}__isnull': True})
    elif column.blank:
        EMPTY |= Q(**{name: ''})


@sbd.filter_type(models.Vat)
class VatFilter:
    period: Optional[sbd.StrFilterLookup] = sb.UNSET
    invoice_date: Optional[sbd.DateFilterLookup] = sb.UNSET
    seller_tax_number: Optional[sbd.StrFilterLookup] = sb.UNSET
    net_amount: Optional[sbd.ComparisonFilterLookup[Decimal]] = sb.UNSET
    vat_amount: Optional[sbd.ComparisonFilterLookup[Decimal]] = sb.UNSET

    @sbd.filter_field(description='Has VAT paid with the no. 2 return (tevkifat)')
    def withheld(self, value: bool, prefix: str) -> Q:
        query = Q(**{f'{prefix}withheld_vat_amount__gt': 0})
        return query if value else ~query

    @sbd.filter_field(description='A required field is empty')
    def incomplete(self, value: bool, prefix: str) -> Q:
        return EMPTY if value else ~EMPTY

    @sbd.filter_field
    def search(self, value: str, prefix: str) -> Q:
        query = Q()
        if pattern := get_search_pattern(value):
            for field in SEARCH_FIELDS:
                query |= Q(**{f'{prefix}{field}__iregex': pattern})
        return query


@sbd.order_type(models.Vat)
class VatOrder:
    id: sb.auto
    invoice_date: sb.auto
    invoice_number: sb.auto
    seller_name: sb.auto
    seller_tax_number: sb.auto
    net_amount: sb.auto
    vat_amount: sb.auto
    non_withheld_vat_amount: sb.auto
    withheld_vat_amount: sb.auto
    deducted_vat_amount: sb.auto
    period: sb.auto


@sbd.type(models.Vat, exclude=['company'])
class Vat:
    created_by: Optional[User]


@sb.type
class Seller:
    name: str
    tax_number: str


@sb.type
class VatTotals:
    net_amount: Decimal
    vat_amount: Decimal
    non_withheld_vat_amount: Decimal
    withheld_vat_amount: Decimal
    deducted_vat_amount: Decimal


@sb.type
class VatsPaginated:
    vats: Optional[List[Vat]]
    count: Optional[int]
    totals: Optional[VatTotals]


@sb.type
class ImportPdfResponse:
    vat: Vat
    warnings: List[enums.ImportWarning]


@sb.type
class ImportExcelResponse:
    created_count: int
    skipped_count: int = sb.field(description='Invoices that already exist')


@sb.type
class FileResponse:
    name: str
    content: str = sb.field(description='Base64')
