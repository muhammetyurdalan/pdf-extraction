"""Reads Turkish e-Fatura / e-Arşiv PDFs into Vat field values."""
from dataclasses import dataclass, field
from datetime import date
from decimal import Decimal
from io import BytesIO
import re
from django.conf import settings
from pdfplumber import open as open_pdf
from core.enums import ImportWarning
from core.errors import check, Error


# Character by character, so positions in the folded text match the original
FOLD = str.maketrans('İIıŞşĞğÜüÖöÇçÂâÎîÛû', 'iiissgguuooccaaiiuu')
MONEY = re.compile(r'(?<![\d.,])\d[\d.,]*[.,]\d{2}(?!\d)')
PERCENT = re.compile(r'%\s*\d+(?:[.,]\d+)?|\d+(?:[.,]\d+)?\s*%')
FOREIGN_CURRENCY = re.compile(r'\d\s*(?:usd|eur|gbp|[$€£])(?![a-z])')
INVOICE_NUMBER = r'[a-z0-9]{3}20\d{11}'
DATE = r'(\d{1,2})\s*[-./]\s*(\d{1,2})\s*[-./]\s*(20\d{2})'
ISO_DATE = r'(20\d{2})\s*[-./]\s*(\d{1,2})\s*[-./]\s*(\d{1,2})'
TAX_NUMBER = re.compile(
    r'(?:\bvkn\b|\btckn\b|\bvergi\s*(?:kimlik\s*)?(?:no|numarasi)\b'
    r'|\btc\s*kimlik\s*(?:no|numarasi)\b)[^\d\n]{0,15}(\d{10,11})(?!\d)'
)
COMPANY_SUFFIX = re.compile(
    r'(?:\bsti\b|\ba\.?\s?s\b|\bsirketi\b|\bkooperatifi\b|\bltd\b)\.?\s*$'
)
# Lines after the seller name: address and contact details
NOT_NAME = re.compile(
    r'\b(?:mah|mh|cad|cd|sok|sk|bulvari|blv|no|kat|tel|fax|faks|web|e-posta|vkn'
    r'|tckn|vergi|mersis|ticaret sicil|kapi)\b|\d{5}|[:/@]'
)
QUANTITY = re.compile(r'\d[\d.,]*\s*[^\W\d]*\.?[23]?')
# Some vendors print every '-' as an invisible soft hyphen
SOFT_HYPHEN = '\xad'
WITHHELD = 'tevkifat'
NOT_WITHHELD = r'tabi|matrah|tevkifat\s*(?:kodu|orani|sebebi)'
ROUNDING = Decimal('0.05')


def fold(text):
    return text.translate(FOLD).lower()


def clean(text):
    return ' '.join((text or '').replace(SOFT_HYPHEN, '-').split())


def parse_money(text):
    """'45.833,34' -> 45833.34. The last separator is the decimal one."""
    digits = re.sub(r'\D', '', text)
    return Decimal(f'{digits[:-2]}.{digits[-2:]}')


@dataclass
class Invoice:
    fields: dict
    warnings: list = field(default_factory=list)


def find_amounts(lines, pattern, exclude=None):
    """Last amount of every 'label ... amount' line whose label matches."""
    amounts = []
    for line in lines:
        match = re.search(pattern, line)
        if not match or (exclude and re.search(exclude, line)):
            continue
        found = MONEY.findall(PERCENT.sub(' ', line[match.end():]))
        if found:
            amounts.append(parse_money(found[-1]))
    return amounts


def find_amount(lines, pattern, exclude=None):
    amounts = find_amounts(lines, pattern, exclude)
    return amounts[0] if amounts else None


def find_number(text):
    label = r'fatura\s*(?:no|numarasi)\s*:?\s*'
    match = re.search(rf'{label}({INVOICE_NUMBER})\b', text)
    match = match or re.search(rf'\b({INVOICE_NUMBER})\b', text)
    return match and match[1].upper()


def find_date(text):
    label = r'(?:fatura|duzenle(?:n)?me)\s*tarihi\s*:?\s*'
    try:
        if match := re.search(label + ISO_DATE, text):
            return date(int(match[1]), int(match[2]), int(match[3]))
        if match := re.search(label + DATE, text):
            return date(int(match[3]), int(match[2]), int(match[1]))
    except ValueError:
        pass
    return None


def find_seller(page):
    """The seller block is the left column above the 'SAYIN' (buyer) block."""
    bottom = page.height * 0.45
    for word in page.extract_words():
        if fold(word['text']).strip(':,.') == 'sayin':
            bottom = word['top']
            break
    if bottom < 20:
        return None, None
    block = page.crop((0, 0, page.width * 0.55, bottom), strict=False)
    lines = [clean(line) for line in (block.extract_text() or '').split('\n')]
    lines = [line for line in lines if line]
    match = TAX_NUMBER.search(fold('\n'.join(lines)))
    titles = ('e-fatura', 'e-arsiv fatura', 'e-arsiv', 'fatura')
    lines = [line for line in lines if fold(line) not in titles]
    if not lines:
        return None, match and match[1]
    name = lines[0]
    # Long company names wrap to a second line
    if len(lines) > 1 and not COMPANY_SUFFIX.search(fold(name)):
        if COMPANY_SUFFIX.search(fold(lines[1])) and not NOT_NAME.search(fold(lines[1])):
            name = f'{name} {lines[1]}'
    return name[:255], match and match[1]


def find_columns(row):
    """Indexes of the description, quantity and unit columns of a header row."""
    cells = [fold(clean(cell)) for cell in row]

    def index(*patterns):
        for pattern in patterns:
            for i, cell in enumerate(cells):
                if re.search(pattern, cell) and not re.search('tutar|kod|fiyat', cell):
                    return i
        return None

    description = index('aciklama', 'mal.*hizmet|hizmet.*mal', 'malzeme|urun|hizmet|cinsi')
    quantity = index('miktar')
    if description is None or quantity is None or description == quantity:
        return None
    return description, quantity, index('^birim$|^birimi$|olcu')


def split_row(words, header, columns):
    """Rows of an item area without column lines, cut at the header's columns."""
    def column(word):
        center = (word['x0'] + word['x1']) / 2
        for i, cell in enumerate(header):
            if cell and cell[0] <= center < cell[2]:
                return i
        return None

    # Every quantity starts an item; the other cells are centred around it
    lines = {}
    for word in words:
        if column(word) == columns[1]:
            lines.setdefault(round(word['top']), []).append(word)
    tops = [
        top for top, line in sorted(lines.items())
        if QUANTITY.fullmatch(' '.join(word['text'] for word in line))
    ]
    rows = [[''] * len(header) for _ in tops]
    for word in words:
        i = column(word)
        if tops and i is not None:
            nearest = min(range(len(tops)), key=lambda n: abs(tops[n] - word['top']))
            rows[nearest][i] = f"{rows[nearest][i]} {word['text']}".strip()
    return rows


def read_tables(page):
    tables = []
    for table in page.find_tables():
        rows, header, columns = [], None, None
        for cells, row in zip(table.rows, table.extract()):
            if found := find_columns(row):
                header, columns = cells.cells, found
            elif header and row[0] and not any(row[1:]) and MONEY.search(row[0]):
                # Only the header has column lines, the items are one wide cell
                left, _, right, _ = cells.cells[0]
                if right - left > (table.bbox[2] - table.bbox[0]) * 0.9:
                    words = page.crop(cells.cells[0], strict=False).extract_words()
                    rows.extend(split_row(words, header, columns) or [row])
                    continue
            rows.append(row)
        tables.append(rows)
    return tables


def find_withheld(tables):
    """For labels that wrap, so that the amount is not on the label's line."""
    for table in tables:
        for row in table:
            cells = [fold(clean(cell)) for cell in row if clean(cell)]
            if len(cells) == 2:
                amount = find_amount([' '.join(cells)], WITHHELD, NOT_WITHHELD)
                if amount is not None:
                    return amount
    return None


def find_items(tables):
    descriptions, quantities = [], []
    columns, width = None, None
    for table in tables:
        # A table that continues on the next page may not repeat its header
        if columns and len(table[0]) != width:
            columns = None
        for row in table:
            header = find_columns(row)
            if header:
                columns, width = header, len(row)
                continue
            if not columns:
                continue
            description, quantity, unit = (
                clean(row[i]) if i is not None else '' for i in columns
            )
            if description and re.search(r'\d', quantity):
                descriptions.append(description)
                quantities.append(clean(f'{quantity} {unit}'))
    return ', '.join(descriptions), ', '.join(quantities)


def close(first, second):
    return abs(first - second) <= ROUNDING


def find_totals(lines, text, tables):
    warnings = []
    vat_label = (
        r'hesaplanan\s*(?:gercek\s*usulde\s*)?(?:kdv|k\.d\.v|katma\s*deger\s*vergisi)'
        r'|toplam\s*kdv|kdv\s*toplam'
    )
    vats = find_amounts(lines, vat_label, exclude='tevkifat|matrah')
    vat = sum(vats) if vats else None
    withheld = find_amount(lines, WITHHELD, NOT_WITHHELD)
    if withheld is None:
        withheld = find_withheld(tables)
    gross = find_amount(lines, r'(?:mal|malzeme).{0,5}hizmet\s*toplam|ara\s*toplam')
    base = find_amount(lines, r'(?:kdv|vergi)\s*matrah')
    discount = find_amount(lines, r'toplam\s*(?:iskonto|indirim)') or Decimal(0)
    inclusive = find_amount(lines, r'vergiler\s*dahil\s*toplam')

    # Vendors disagree on whether the goods total already contains the
    # discount, so the VAT inclusive total decides when it is available.
    candidates = [base, gross, gross - discount if gross is not None else None]
    candidates = [amount for amount in candidates if amount is not None]
    net = None
    if inclusive is not None and vat is not None:
        expected = [inclusive - vat, inclusive - vat + (withheld or 0)]
        for amount in candidates:
            if any(close(amount, value) for value in expected):
                net = amount
                break
    if net is None and candidates:
        net = base if base is not None else candidates[-1]
        warnings.append(ImportWarning.TOTAL_MISMATCH)

    is_withholding = re.search(r'fatura\s*tipi\s*:?\s*tevkifat', text)
    if withheld is not None and vat is not None and withheld > vat:
        withheld = None
        warnings.append(ImportWarning.TOTAL_MISMATCH)
    if is_withholding and not withheld:
        warnings.append(ImportWarning.WITHHOLDING_NOT_FOUND)
    return net, vat, withheld or Decimal('0.00'), list(dict.fromkeys(warnings))


def read_pdf(content):
    try:
        with open_pdf(BytesIO(content)) as pdf:
            pages = pdf.pages[:settings.PDF_MAX_PAGES]
            check(pages, 'ERR017')
            text = '\n'.join(page.extract_text() or '' for page in pages)
            check(text.strip(), 'ERR018')
            tables = [table for page in pages for table in read_tables(page)]
            return text, tables, find_seller(pages[0])
    except Error:
        raise
    except Exception:
        # pdfminer raises many unrelated types for broken or encrypted files
        raise Error('ERR017')


def extract_invoice(content, period=None, allow_missing=False):
    """Missing or doubtful data raises ERR016 unless allow_missing is set."""
    text, tables, (seller_name, seller_tax_number) = read_pdf(content)
    text = fold(text.replace(SOFT_HYPHEN, '-'))
    lines = text.split('\n')
    totals = [line for line in lines if re.search('toplam|odenecek|hesaplanan', line)]
    check(not any(FOREIGN_CURRENCY.search(line) for line in totals), 'ERR019')

    invoice_date = find_date(text)
    invoice_number = find_number(text)
    net, vat, withheld, warnings = find_totals(lines, text, tables)
    found = (invoice_date, invoice_number, net, vat)
    check('fatura' in text and any(v is not None for v in found), 'ERR027')
    description, quantity = find_items(tables)
    required = {
        'invoice_date': invoice_date,
        'invoice_number': invoice_number,
        'seller_name': seller_name,
        'seller_tax_number': seller_tax_number,
        'net_amount': net,
        'vat_amount': vat,
        'goods_description': description,
        'goods_quantity': quantity,
    }
    missing = [key for key, value in required.items() if value in (None, '')]
    check(
        allow_missing or not (missing or warnings),
        'ERR016', fields=missing, warnings=warnings
    )

    for key in ('invoice_number', 'seller_name', 'seller_tax_number'):
        required[key] = required[key] or ''
    if not period:
        period = f'{invoice_date:%Y%m}' if invoice_date else ''
    fields = {
        **required,
        'non_withheld_vat_amount': None if vat is None else vat - withheld,
        'withheld_vat_amount': withheld,
        'deducted_vat_amount': vat,
        'period': period,
    }
    return Invoice(fields=fields, warnings=warnings)
