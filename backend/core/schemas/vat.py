from asgiref.sync import sync_to_async as s2a
from base64 import b64encode
from django.db import IntegrityError, transaction
from django.db.models import Max, Sum
import strawberry as sb
import strawberry_django as sbd
from strawberry import Info
from strawberry_django.pagination import OffsetPaginationInput
from typing import List, Optional
from core import excel, extractors, inputs, outputs, utils
from core.decorators import permission_required
from core.errors import check, Error
from core.models import Vat, ZERO


manager = Vat.objects
TOTAL_FIELDS = [
    'net_amount', 'vat_amount', 'non_withheld_vat_amount',
    'withheld_vat_amount', 'deducted_vat_amount'
]


async def get_totals(vats):
    sums = {field: Sum(field, default=ZERO) for field in TOTAL_FIELDS}
    totals = await vats.order_by().aaggregate(**sums)
    # SQLite returns sums with extra decimal places
    return outputs.VatTotals(**{k: v.quantize(ZERO) for k, v in totals.items()})


@sb.type
class Query:
    @sbd.field(description='ALL')
    @permission_required('ALL')
    async def vat(root, info: Info, id: sb.ID) -> Optional[outputs.Vat]:
        vats = manager.of(info.context.user).select_related('created_by')
        return await vats.filter(pk=id).afirst()

    @sbd.field(description='ALL')
    @permission_required('ALL')
    async def vats(
        root, info: Info,
        filters: Optional[outputs.VatFilter] = sb.UNSET,
        ordering: Optional[List[outputs.VatOrder]] = sb.UNSET,
        pagination: Optional[OffsetPaginationInput] = sb.UNSET
    ) -> outputs.VatsPaginated:
        vats = manager.of(info.context.user)
        if filters:
            vats = sbd.filters.apply(filters, vats, info)
        requested = utils.get_requested_fields(info)
        count = await vats.acount() if 'count' in requested else None
        totals = await get_totals(vats) if 'totals' in requested else None
        if ordering:
            vats = sbd.ordering.apply_ordering(
                outputs.VatOrder, ordering, info, vats
            )
        if pagination:
            vats = sbd.pagination.apply(pagination, vats)
        return outputs.VatsPaginated(vats=vats, count=count, totals=totals)

    @sb.field(description='ALL. Periods that have records, newest first')
    @permission_required('ALL')
    async def vat_periods(root, info: Info) -> List[str]:
        periods = manager.of(info.context.user).exclude(period='').order_by('-period')
        periods = periods.values_list('period', flat=True)
        return [period async for period in periods.distinct()]

    @sb.field(description='ALL. Sellers that have records, by name')
    @permission_required('ALL')
    async def vat_sellers(root, info: Info) -> List[outputs.Seller]:
        sellers = manager.of(info.context.user).exclude(seller_tax_number='').order_by()
        sellers = sellers.values_list('seller_tax_number').annotate(name=Max('seller_name'))
        return [
            outputs.Seller(name=name, tax_number=number)
            async for number, name in sellers.order_by('name')
        ]

    @sb.field(description='ALL. All matching records in the .xls list format')
    @permission_required('ALL')
    async def export_vats(
        root, info: Info,
        filters: Optional[outputs.VatFilter] = sb.UNSET
    ) -> outputs.FileResponse:
        vats = manager.of(info.context.user)
        if filters:
            vats = sbd.filters.apply(filters, vats, info)
        return await s2a(export)(vats)


def export(vats):
    vats = list(vats[:excel.MAX_ROWS + 1])
    check(len(vats) <= excel.MAX_ROWS, 'ERR025')
    name = 'indirilecek.xls'
    if vats:
        periods = {vat.period for vat in vats if vat.period}
        # Same name pattern as the original list
        if periods:
            name = f'donem({min(periods)}{max(periods)})-indirilecek.xls'
    content = b64encode(excel.write_vats(vats)).decode()
    return outputs.FileResponse(name=name, content=content)


def import_invoice(data, user):
    content = utils.read_upload(data.file)
    invoice = extractors.extract_invoice(
        content, data.period or None, bool(data.allow_missing)
    )
    vat = Vat(**invoice.fields, company=user.company, created_by=user)
    return utils.save_instance(vat, 'ERR015'), invoice.warnings


def get_key(vat):
    return vat.seller_tax_number, vat.invoice_series, vat.invoice_number


def import_list(data, user):
    rows = excel.read_vats(utils.read_upload(data.file))
    numbers = {vat.invoice_number for vat in rows}
    known = manager.of(user).filter(invoice_number__in=numbers)
    existing = {get_key(vat) for vat in known}
    vats = []
    for vat in rows:
        if get_key(vat) not in existing:
            existing.add(get_key(vat))
            vat.company = user.company
            vat.created_by = user
            vats.append(vat)
    try:
        with transaction.atomic():
            manager.bulk_create(vats, batch_size=500)
    except IntegrityError:               # imported by someone else meanwhile
        raise Error('ERR015')
    return outputs.ImportExcelResponse(
        created_count=len(vats), skipped_count=len(rows) - len(vats)
    )


@sb.type
class Mutation:
    @sb.mutation(description='ALL')
    @permission_required('ALL')
    async def create_vat(
        root, info: Info,
        data: inputs.CreateVat
    ) -> outputs.Vat:
        user = info.context.user
        vat = Vat(company=user.company, created_by=user)
        utils.set_attributes(vat, data)
        check(not vat.missing_fields, 'ERR014', fields=vat.missing_fields)
        return await s2a(utils.save_instance)(vat, 'ERR015')

    @sb.mutation(description='ALL')
    @permission_required('ALL')
    async def update_vat(
        root, info: Info,
        data: inputs.UpdateVat
    ) -> outputs.Vat:
        vats = manager.of(info.context.user).select_related('created_by')
        vat = await vats.filter(pk=data.id).afirst()
        check(vat, 'ERR013')
        already_missing = vat.missing_fields
        utils.set_attributes(vat, data, ignored=['id'])
        # An incomplete row may be completed step by step, but not emptied
        cleared = [f for f in vat.missing_fields if f not in already_missing]
        check(not cleared, 'ERR014', fields=cleared)
        return await s2a(utils.save_instance)(vat, 'ERR015')

    @sb.mutation(description='ADMIN, MANAGER')
    @permission_required('ADMIN', 'MANAGER')
    async def delete_vats(
        root, info: Info, ids: List[sb.ID]
    ) -> outputs.SuccessResponse:
        await manager.of(info.context.user).filter(pk__in=ids).adelete()
        return outputs.SuccessResponse(success=True)

    @sb.mutation(description='ALL')
    @permission_required('ALL')
    async def import_pdf(
        root, info: Info,
        data: inputs.ImportPdf
    ) -> outputs.ImportPdfResponse:
        vat, warnings = await s2a(import_invoice)(data, info.context.user)
        return outputs.ImportPdfResponse(vat=vat, warnings=warnings)

    @sb.mutation(description='ALL')
    @permission_required('ALL')
    async def import_excel(
        root, info: Info,
        data: inputs.ImportExcel
    ) -> outputs.ImportExcelResponse:
        return await s2a(import_list)(data, info.context.user)
