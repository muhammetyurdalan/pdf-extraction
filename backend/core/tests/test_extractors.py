from datetime import date
from decimal import Decimal
from django.test import SimpleTestCase
from core.errors import Error
from core.extractors import extract_invoice
from core.tests.invoices import make_blank, make_invoice


class ExtractInvoiceTest(SimpleTestCase):
    def assertError(self, code, content):
        with self.assertRaises(Error) as context:
            extract_invoice(content)
        self.assertEqual(context.exception.code, code)
        return context.exception

    def test_all_fields(self):
        invoice = extract_invoice(make_invoice())
        self.assertEqual(invoice.warnings, [])
        self.assertEqual(invoice.fields, {
            'invoice_date': date(2026, 3, 5),
            'invoice_number': 'ABC2026000000001',
            'seller_name': 'ÖRNEK İNŞAAT MALZEMELERİ SANAYİ VE TİCARET LTD. ŞTİ.',
            'seller_tax_number': '1234567890',
            'net_amount': Decimal('1000.00'),
            'vat_amount': Decimal('200.00'),
            'goods_description': 'ŞAP BETONU, IŞIK ARMATÜRÜ',
            'goods_quantity': '10 M3, 1.000 Adet',
            'non_withheld_vat_amount': Decimal('200.00'),
            'withheld_vat_amount': Decimal('0.00'),
            'deducted_vat_amount': Decimal('200.00'),
            'period': '202603',
        })

    def test_period_override(self):
        self.assertEqual(extract_invoice(make_invoice(), '202604').fields['period'], '202604')

    def test_withholding(self):
        fields = extract_invoice(make_invoice(kind='TEVKIFAT', totals=[
            ['Mal Hizmet Toplam Tutarı', '1.000,00 TL'],
            ['Hesaplanan KDV(%20)', '200,00 TL'],
            ['KDV Tevkifat Tutarı (%50)', '100,00 TL'],
            ['Tevkifata Tabi İşlem Tutarı', '1.000,00 TL'],
            ['Vergiler Dahil Toplam Tutar', '1.200,00 TL'],
            ['Ödenecek Tutar', '1.100,00 TL'],
        ])).fields
        self.assertEqual(fields['non_withheld_vat_amount'], Decimal('100.00'))
        self.assertEqual(fields['withheld_vat_amount'], Decimal('100.00'))
        self.assertEqual(fields['deducted_vat_amount'], Decimal('200.00'))

    def test_missing_withholding_warns(self):
        content = make_invoice(kind='TEVKIFAT')
        self.assertEqual(
            self.assertError('ERR016', content).details,
            {'fields': [], 'warnings': ['WITHHOLDING_NOT_FOUND']}
        )
        invoice = extract_invoice(content, allow_missing=True)
        self.assertEqual(invoice.warnings, ['WITHHOLDING_NOT_FOUND'])

    def test_discount_and_two_vat_rates(self):
        for gross in ('1.100,00 TL', '1.000,00 TL'):   # before / after the discount
            invoice = extract_invoice(make_invoice(totals=[
                ['Mal Hizmet Toplam Tutarı', gross],
                ['Toplam İskonto', '100,00 TL'],
                ['Hesaplanan KDV(%10)', '50,00 TL'],
                ['Hesaplanan KDV(%20)', '100,00 TL'],
                ['Vergiler Dahil Toplam Tutar', '1.150,00 TL'],
            ]))
            self.assertEqual(invoice.warnings, [])
            self.assertEqual(invoice.fields['net_amount'], Decimal('1000.00'))
            self.assertEqual(invoice.fields['vat_amount'], Decimal('150.00'))

    def test_inconsistent_totals_warn(self):
        totals = [
            ['Mal Hizmet Toplam Tutarı', '1.000,00 TL'],
            ['Hesaplanan KDV(%20)', '200,00 TL'],
            ['Vergiler Dahil Toplam Tutar', '1.300,00 TL'],
        ]
        self.assertEqual(
            self.assertError('ERR016', make_invoice(totals=totals)).details['warnings'],
            ['TOTAL_MISMATCH']
        )

    def test_errors(self):
        self.assertError('ERR017', b'not a pdf')
        self.assertError('ERR018', make_blank())
        self.assertError('ERR019', make_invoice(
            totals=[[label, value.replace('TL', 'USD')] for label, value in [
                ['Mal Hizmet Toplam Tutarı', '1.000,00 TL'],
                ['Hesaplanan KDV(%20)', '200,00 TL'],
            ]]
        ))
        error = self.assertError('ERR016', make_invoice(number='-', totals=[['Not', '-']]))
        self.assertEqual(
            error.details['fields'], ['invoice_number', 'net_amount', 'vat_amount']
        )

    def test_allow_missing(self):
        content = make_invoice(
            number='-', date='-', totals=[['Hesaplanan KDV(%20)', '200,00 TL']],
            items=[['Not'], ['-']]
        )
        self.assertEqual(self.assertError('ERR016', content).details['fields'], [
            'invoice_date', 'invoice_number', 'net_amount',
            'goods_description', 'goods_quantity'
        ])
        fields = extract_invoice(content, allow_missing=True).fields
        self.assertIsNone(fields['invoice_date'])
        self.assertIsNone(fields['net_amount'])
        self.assertEqual(fields['invoice_number'], '')
        self.assertEqual(fields['period'], '')
        self.assertEqual(fields['deducted_vat_amount'], Decimal('200.00'))

    def test_other_documents_are_rejected(self):
        content = make_invoice(
            number='-', date='-', totals=[['Not', '-']], items=[['Not'], ['-']]
        )
        self.assertError('ERR027', content)
