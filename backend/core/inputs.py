from datetime import date
from decimal import Decimal
import strawberry as sb
from strawberry.file_uploads import Upload
from typing import Optional
from core import enums


def required(description=None):
    return sb.field(description=description)


def optional(description=None):
    return sb.field(description=description, default=sb.UNSET)


@sb.input
class SignIn:
    email: str = required()
    password: str = required()


@sb.input
class RegisterCompany:
    company_name: str = required('255 chars max')
    tax_number: str = required('10 (VKN) or 11 (TCKN) digits')
    first_name: str = required('50 chars max')
    last_name: str = required('50 chars max')
    email: str = required('100 chars max')
    password: str = required('8 chars min')


@sb.input
class UpdateCompany:
    name: str = required('255 chars max')
    tax_number: str = required('10 (VKN) or 11 (TCKN) digits')


@sb.input
class CreateUser:
    email: str = required('100 chars max')
    password: str = required('8 chars min')
    role: enums.Role = required()
    first_name: str = required('50 chars max')
    last_name: str = required('50 chars max')


@sb.input
class UpdateAdminUser:
    id: sb.ID
    role: Optional[enums.Role] = optional()
    first_name: Optional[str] = optional('50 chars max')
    last_name: Optional[str] = optional('50 chars max')
    is_active: Optional[bool] = optional()
    password: Optional[str] = optional('8 chars min')


@sb.input
class UpdateUser:
    first_name: Optional[str] = optional('50 chars max')
    last_name: Optional[str] = optional('50 chars max')
    color_scheme: Optional[enums.ColorScheme] = optional()
    primary_color: Optional[str] = optional('#RRGGBB, uppercase')
    surface_color: Optional[str] = optional('#RRGGBB, uppercase')


@sb.input
class ChangePassword:
    current_password: str = required()
    new_password: str = required('8 chars min')


@sb.input
class CreateVat:
    invoice_date: date = required()
    invoice_number: str = required('30 chars max')
    seller_name: str = required('255 chars max')
    seller_tax_number: str = required('10 (VKN) or 11 (TCKN) digits')
    net_amount: Decimal = required('15.2')
    vat_amount: Decimal = required('15.2')
    non_withheld_vat_amount: Decimal = required('15.2')
    withheld_vat_amount: Decimal = required('15.2')
    deducted_vat_amount: Decimal = required('15.2')
    period: str = required('YYYYMM')
    invoice_series: Optional[str] = optional('10 chars max')
    goods_description: Optional[str] = optional()
    goods_quantity: Optional[str] = optional()
    customs_number: Optional[str] = optional('50 chars max')


@sb.input
class UpdateVat:
    id: sb.ID
    invoice_date: Optional[date] = optional()
    invoice_number: Optional[str] = optional('30 chars max')
    seller_name: Optional[str] = optional('255 chars max')
    seller_tax_number: Optional[str] = optional('10 (VKN) or 11 (TCKN) digits')
    net_amount: Optional[Decimal] = optional('15.2')
    vat_amount: Optional[Decimal] = optional('15.2')
    non_withheld_vat_amount: Optional[Decimal] = optional('15.2')
    withheld_vat_amount: Optional[Decimal] = optional('15.2')
    deducted_vat_amount: Optional[Decimal] = optional('15.2')
    period: Optional[str] = optional('YYYYMM')
    invoice_series: Optional[str] = optional('10 chars max')
    goods_description: Optional[str] = optional()
    goods_quantity: Optional[str] = optional()
    customs_number: Optional[str] = optional('50 chars max')


@sb.input
class ImportPdf:
    file: Upload = required('.pdf, 4 MB max')
    period: Optional[str] = optional('YYYYMM. Default: month of the invoice date')
    allow_missing: Optional[bool] = optional(
        'Save even if data is missing. Default: ERR016 lists what is missing'
    )


@sb.input
class ImportExcel:
    file: Upload = required('.xls in the list format, 4 MB max')
