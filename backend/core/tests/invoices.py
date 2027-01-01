"""Synthetic invoice PDFs, so that no real invoice is kept in the repo."""
from io import BytesIO
from os.path import dirname, join
import reportlab
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas
from reportlab.platypus import Table


pdfmetrics.registerFont(
    TTFont('Vera', join(dirname(reportlab.__file__), 'fonts', 'Vera.ttf'))
)
STYLE = [('FONT', (0, 0), (-1, -1), 'Vera', 7), ('GRID', (0, 0), (-1, -1), 0.5, colors.black)]
# Column lines in the header only, the items share one box
OPEN_STYLE = [
    STYLE[0], ('GRID', (0, 0), (-1, 0), 0.5, colors.black),
    ('BOX', (0, 1), (-1, -1), 0.5, colors.black), ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
]
SELLER = [
    'ÖRNEK İNŞAAT MALZEMELERİ SANAYİ', 'VE TİCARET LTD. ŞTİ.',
    'ÇİÇEK MAH. 5. SOK. No: 1', 'Vergi Dairesi: KEPEZ', 'VKN: 1234567890'
]
BUYER = ['SAYIN', 'ALICI A.Ş.', 'Vergi Dairesi: MURATPAŞA', 'VKN: 9999999999']
ITEMS = [
    ['Sıra No', 'Mal Hizmet', 'Miktar', 'Birim Fiyat', 'KDV Oranı', 'Mal Hizmet Tutarı'],
    ['1', 'ŞAP BETONU', '10 M3', '50,00 TL', '%20,00', '500,00 TL'],
    ['2', 'IŞIK ARMATÜRÜ', '1.000 Adet', '0,50 TL', '%20,00', '500,00 TL'],
]
TOTALS = [
    ['Mal Hizmet Toplam Tutarı', '1.000,00 TL'],
    ['Toplam İskonto', '0,00 TL'],
    ['Hesaplanan KDV(%20)', '200,00 TL'],
    ['Vergiler Dahil Toplam Tutar', '1.200,00 TL'],
    ['Ödenecek Tutar', '1.200,00 TL'],
]


def make_invoice(
    number='ABC2026000000001', date='05-03-2026', kind='SATIS',
    seller=SELLER, totals=TOTALS, items=ITEMS, item_style=STYLE
):
    output = BytesIO()
    canvas = Canvas(output, pagesize=A4)
    canvas.setFont('Vera', 8)
    for i, line in enumerate(seller):
        canvas.drawString(40, 800 - i * 11, line)
    for i, line in enumerate(BUYER):
        canvas.drawString(40, 700 - i * 11, line)
    meta = [['Fatura Tipi:', kind], ['Fatura No:', number], ['Fatura Tarihi:', date]]
    for data, x, y, style in (
        (meta, 380, 640, STYLE), (items, 40, 520, item_style), (totals, 330, 380, STYLE)
    ):
        table = Table(data, style=style)
        table.wrapOn(canvas, 500, 500)
        table.drawOn(canvas, x, y)
    canvas.save()
    return output.getvalue()


def make_blank():
    output = BytesIO()
    canvas = Canvas(output, pagesize=A4)
    canvas.rect(50, 50, 100, 100, fill=1)
    canvas.save()
    return output.getvalue()
