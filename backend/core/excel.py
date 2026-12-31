"""Reads and writes the official 'İndirilecek KDV Listesi' .xls format."""
from datetime import datetime
from decimal import Decimal, InvalidOperation
from io import BytesIO
from django.core.exceptions import ValidationError
import xlrd
import xlwt
from core.errors import check, Error
from core.models import Vat


TITLE = 'İndirilecek KDV Listesi'
INDEX_HEADER = 'Sıra No'
FIELDS = [
    'invoice_date', 'invoice_series', 'invoice_number', 'seller_name',
    'seller_tax_number', 'goods_description', 'goods_quantity', 'net_amount',
    'vat_amount', 'non_withheld_vat_amount', 'withheld_vat_amount',
    'deducted_vat_amount', 'customs_number', 'period'
]
HEADERS = [INDEX_HEADER] + [Vat._meta.get_field(f).verbose_name for f in FIELDS]
DATE_FORMAT = '%d.%m.%Y'
HEADER_ROW = 2
FIRST_COLUMN = 1
MAX_ROWS = 65536 - HEADER_ROW - 1        # .xls sheet limit

# The original list stores these as numbers and the other amounts as text
NUMBER_FIELDS = {'net_amount', 'vat_amount'}
TEXT_AMOUNT_FIELDS = {
    'non_withheld_vat_amount', 'withheld_vat_amount', 'deducted_vat_amount'
}
# Longer texts are cut at these lengths in the original list
MAX_LENGTHS = {'goods_description': 100, 'goods_quantity': 70}

BODY = 'font: name Arial, height 200; align: vert bottom'
TITLE_STYLE = xlwt.easyxf(
    'font: name Arial, height 360; align: horiz center, vert center'
)
HEADER_STYLE = xlwt.easyxf(
    'font: name Arial, height 200, colour white;'
    'align: horiz center, vert center, wrap on;'
    'borders: left thin, right thin, top thin, bottom thin;'
    'pattern: pattern solid, fore_colour gray50'
)
INTEGER_STYLE = xlwt.easyxf(BODY, num_format_str='0')
DATE_STYLE = xlwt.easyxf(BODY, num_format_str='dd.MM.yyyy')
NUMBER_STYLE = xlwt.easyxf(BODY, num_format_str='#,##0.00')
TEXT_STYLE = xlwt.easyxf(BODY)


def get_cell(vat, field):
    value = getattr(vat, field)
    if value is None:
        return '', TEXT_STYLE
    if field == 'invoice_date':
        return value.strftime(DATE_FORMAT), DATE_STYLE
    if field == 'invoice_number':
        return value, INTEGER_STYLE
    if field in NUMBER_FIELDS:
        return float(value), NUMBER_STYLE
    if field in TEXT_AMOUNT_FIELDS:
        return f'{value:.2f}', TEXT_STYLE
    return value[:MAX_LENGTHS.get(field, 32767)], TEXT_STYLE


def write_vats(vats):
    book = xlwt.Workbook(encoding='utf-8')
    sheet = book.add_sheet(TITLE)
    sheet.write_merge(0, 1, FIRST_COLUMN, 12, TITLE, TITLE_STYLE)
    sheet.row(0).height_mismatch = True
    sheet.row(0).height = 900
    for i, header in enumerate(HEADERS, FIRST_COLUMN):
        sheet.write(HEADER_ROW, i, header, HEADER_STYLE)
    for column in range(2, 15):
        sheet.col(column).width = 3840
    for index, vat in enumerate(vats, 1):
        row = HEADER_ROW + index
        sheet.write(row, FIRST_COLUMN, index, INTEGER_STYLE)
        for i, field in enumerate(FIELDS, FIRST_COLUMN + 1):
            sheet.write(row, i, *get_cell(vat, field))
    output = BytesIO()
    book.save(output)
    return output.getvalue()


def parse_amount(value):
    if isinstance(value, float):
        return Decimal(str(round(value, 2)))
    text = value.replace('\xa0', '').replace(' ', '')
    if ',' in text:                      # 1.234,56
        text = text.replace('.', '').replace(',', '.')
    return Decimal(text or '0')


def parse_date(value, datemode):
    if isinstance(value, float):
        return xlrd.xldate_as_datetime(value, datemode).date()
    return datetime.strptime(value.strip(), DATE_FORMAT).date()


def parse_text(value):
    if isinstance(value, float):         # number typed into a text column
        return f'{value:.0f}' if value.is_integer() else str(value)
    return value.replace('\xa0', ' ').strip()


def parse_row(cells, datemode):
    fields = {}
    for field, value in zip(FIELDS, cells):
        try:
            if field == 'invoice_date':
                fields[field] = parse_date(value, datemode)
            elif field in NUMBER_FIELDS | TEXT_AMOUNT_FIELDS:
                fields[field] = parse_amount(value)
            else:
                fields[field] = parse_text(value)
        except (AttributeError, InvalidOperation, ValueError, xlrd.XLDateError):
            raise ValidationError({field: 'invalid'})
    return fields


def fold(value):
    return ' '.join(str(value).split()).casefold()


def read_vats(content):
    """Returns unsaved Vat instances, or raises for the first invalid row."""
    try:
        book = xlrd.open_workbook(file_contents=content)
        sheet = book.sheet_by_index(0)
    except Exception:
        raise Error('ERR020')
    expected = [fold(header) for header in HEADERS]
    start = None
    for row in range(min(sheet.nrows, 10)):
        values = [fold(value) for value in sheet.row_values(row)]
        if expected[0] in values:
            column = values.index(expected[0])
            if values[column:column + len(expected)] == expected:
                start = row + 1
                break
    check(start is not None, 'ERR021')

    vats = []
    for row in range(start, sheet.nrows):
        cells = sheet.row_values(row, column + 1, column + 1 + len(FIELDS))
        if not any(str(cell).strip() for cell in cells):
            continue
        try:
            vat = Vat(**parse_row(cells, book.datemode))
            # The company is set by the caller
            vat.full_clean(
                exclude=['company'], validate_unique=False, validate_constraints=False
            )
            if vat.missing_fields:
                raise ValidationError({f: 'required' for f in vat.missing_fields})
        except ValidationError as error:
            raise Error('ERR022', row=row + 1, fields=list(error.message_dict))
        vats.append(vat)
    return vats
