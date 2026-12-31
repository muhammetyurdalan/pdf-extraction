from base64 import b64decode
from datetime import timedelta
from json import dumps, loads
from unittest.mock import patch
from django.conf import settings
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TransactionTestCase
from django.utils import timezone
from jwt import encode
import xlrd
from core import excel
from core.models import User, Vat
from core.tests.invoices import make_invoice
from core.utils import create_token


PASSWORD = 'Cok-gizli-1'
VAT = {
    'invoiceDate': '2026-02-03', 'invoiceNumber': 'ABC2026000000001',
    'sellerName': 'Işıldar İzolasyon A.Ş.', 'sellerTaxNumber': '0123456789',
    'goodsDescription': 'Boru', 'goodsQuantity': '1 Adet',
    'netAmount': '100.50', 'vatAmount': '20.10', 'nonWithheldVatAmount': '10.05',
    'withheldVatAmount': '10.05', 'deductedVatAmount': '20.10', 'period': '202602',
}
CREATE = 'mutation($data: CreateVat!) { createVat(data: $data) { id createdBy { name } } }'
UPDATE = 'mutation($data: UpdateVat!) { updateVat(data: $data) { id sellerName netAmount } }'
DELETE = 'mutation($ids: [ID!]!) { deleteVats(ids: $ids) { success } }'
VATS = '''query($filters: VatFilter, $ordering: [VatOrder!], $pagination: OffsetPaginationInput) {
  vats(filters: $filters, ordering: $ordering, pagination: $pagination) {
    count totals { netAmount deductedVatAmount } vats { invoiceNumber sellerName netAmount }
  } }'''
EXPORT = 'query($filters: VatFilter) { exportVats(filters: $filters) { name content } }'
IMPORT_PDF = '''mutation($data: ImportPdf!) {
  importPdf(data: $data) { warnings vat { id invoiceNumber period createdBy { name } } } }'''
IMPORT_EXCEL = '''mutation($data: ImportExcel!) {
  importExcel(data: $data) { createdCount skippedCount } }'''
CREATE_USER = 'mutation($data: CreateUser!) { createUser(data: $data) { id email role } }'
UPDATE_USER = '''mutation($data: UpdateAdminUser!) {
  updateAdminUser(data: $data) { id role isActive } }'''


class SchemaTest(TransactionTestCase):
    def setUp(self):
        self.users = {
            role: User.objects.create_user(
                f'{role.lower()}@test.com', PASSWORD,
                role=role, first_name=role, last_name='Test'
            ) for role in ('ADMIN', 'MANAGER', 'ACCOUNTANT')
        }

    def headers(self, role):
        if not role:
            return {}
        return {'authorization': create_token(self.users[role].email)}

    def query(self, query, role='ACCOUNTANT', headers=None, **variables):
        response = self.client.post(
            '/api/graphql/', {'query': query, 'variables': variables},
            content_type='application/json', headers=headers or self.headers(role)
        )
        self.assertEqual(response.status_code, 200, response.content)
        return response.json()

    def upload(self, query, content, name, **data):
        response = self.client.post('/api/graphql/', {
            'operations': dumps({
                'query': query, 'variables': {'data': {'file': None, **data}}
            }),
            'map': dumps({'0': ['variables.data.file']}),
            '0': SimpleUploadedFile(name, content),
        }, headers=self.headers('ACCOUNTANT'))
        self.assertEqual(response.status_code, 200, response.content)
        return response.json()

    def assertCode(self, code, result, **details):
        self.assertIn('errors', result, result)
        self.assertEqual(loads(result['errors'][0]['message']), {'code': code, **details})

    def data(self, result):
        self.assertNotIn('errors', result, result)
        return result['data']

    # Users

    def test_sign_in(self):
        query = 'mutation($data: SignIn!) { signIn(data: $data) { token user { email role } } }'
        email = 'ADMIN@Test.com'
        result = self.data(self.query(query, None, data={'email': email, 'password': PASSWORD}))
        self.assertEqual(result['signIn']['user'], {'email': 'admin@test.com', 'role': 'ADMIN'})
        headers = {'authorization': result['signIn']['token']}
        self.data(self.query('{ user { id } }', headers=headers))
        User.objects.filter(email='manager@test.com').update(is_active=False)
        for data in (
            {'email': email, 'password': 'wrong'},
            {'email': 'none@test.com', 'password': PASSWORD},
            {'email': 'manager@test.com', 'password': PASSWORD},
        ):
            self.assertCode('ERR010', self.query(query, None, data=data))

    def test_tokens(self):
        query = '{ user { id } }'
        payload = {'email': 'admin@test.com', 'exp': timezone.now() - timedelta(days=1)}
        expired = encode(payload, settings.JWT_SECRET, 'HS256')
        forged = encode({**payload, 'exp': 9999999999}, 'x' * 40, 'HS256')
        self.assertCode('ERR001', self.query(query, None))
        self.assertCode('ERR002', self.query(query, headers={'authorization': 'abc'}))
        self.assertCode('ERR002', self.query(query, headers={'authorization': forged}))
        self.assertCode('ERR003', self.query(query, headers={'authorization': expired}))

    def test_every_vat_endpoint_needs_sign_in(self):
        for query, variables in (
            (VATS, {}), (EXPORT, {}), ('{ vatPeriods }', {}), ('{ vat(id: 1) { id } }', {}),
            (CREATE, {'data': VAT}), (UPDATE, {'data': {'id': 1}}), (DELETE, {'ids': [1]}),
        ):
            self.assertCode('ERR001', self.query(query, None, **variables))

    def test_user_management_is_admin_only(self):
        data = {
            'email': 'New@Test.com', 'password': PASSWORD, 'role': 'MANAGER',
            'firstName': 'A', 'lastName': 'B'
        }
        for role in ('MANAGER', 'ACCOUNTANT'):
            self.assertCode('ERR001', self.query(CREATE_USER, role, data=data))
            self.assertCode('ERR001', self.query('{ users { count } }', role))
            update = {'id': self.users[role].id, 'role': 'ADMIN'}
            self.assertCode('ERR001', self.query(UPDATE_USER, role, data=update))
        created = self.data(self.query(CREATE_USER, 'ADMIN', data=data))['createUser']
        self.assertEqual(created['email'], 'new@test.com')
        self.assertCode('ERR011', self.query(CREATE_USER, 'ADMIN', data=data))
        weak = {**data, 'email': 'x@test.com', 'password': '123'}
        self.assertCode('ERR012', self.query(CREATE_USER, 'ADMIN', data=weak))
        users = self.data(self.query('{ users { count users { email isActive } } }', 'ADMIN'))
        self.assertEqual(users['users']['count'], 4)

    def test_admin_cannot_lock_itself_out(self):
        admin = self.users['ADMIN'].id
        for change in ({'isActive': False}, {'role': 'MANAGER'}):
            result = self.query(UPDATE_USER, 'ADMIN', data={'id': admin, **change})
            self.assertCode('ERR024', result)

    def test_deactivated_user_loses_access(self):
        headers = self.headers('ACCOUNTANT')
        data = {'id': self.users['ACCOUNTANT'].id, 'isActive': False}
        self.data(self.query(UPDATE_USER, 'ADMIN', data=data))
        self.assertCode('ERR010', self.query(VATS, headers=headers))

    def test_change_password(self):
        query = 'mutation($data: ChangePassword!) { changePassword(data: $data) { success } }'
        wrong = {'currentPassword': 'no', 'newPassword': 'Yeni-sifre-2'}
        self.assertCode('ERR026', self.query(query, data=wrong))
        self.data(self.query(query, data={**wrong, 'currentPassword': PASSWORD}))
        self.users['ACCOUNTANT'].refresh_from_db()
        self.assertTrue(self.users['ACCOUNTANT'].check_password('Yeni-sifre-2'))

    def test_update_own_profile(self):
        query = '''mutation($data: UpdateUser!) { updateUser(data: $data) {
          name colorScheme primaryColor surfaceColor } }'''
        User.objects.filter(email='accountant@test.com').update(first_name='')
        look = {'colorScheme': 'DARK', 'primaryColor': '#1F6FEB', 'surfaceColor': '#0F2741'}
        result = self.data(self.query(query, data=look))['updateUser']
        self.assertEqual(result, {'name': ' Test', **look})
        result = self.data(self.query(query, data={'firstName': 'Ayşe'}))['updateUser']
        self.assertEqual(result, {'name': 'Ayşe Test', **look})
        for data, field in (
            ({'firstName': ''}, 'first_name'), ({'lastName': None}, 'last_name'),
            ({'primaryColor': 'red;}'}, 'primary_color'),
        ):
            self.assertCode('ERR014', self.query(query, data=data), fields=[field])
        self.assertCode('ERR001', self.query(query, None, data=look))
        # The role cannot be changed here
        self.assertIn('errors', self.query(query, data={'role': 'ADMIN'}))

    # Vats

    def test_create_update_delete(self):
        vat = self.data(self.query(CREATE, data=VAT))['createVat']
        self.assertEqual(vat['createdBy']['name'], 'ACCOUNTANT Test')
        self.assertCode('ERR015', self.query(CREATE, data=VAT))
        update = {'id': vat['id'], 'netAmount': '99.99'}
        self.assertEqual(
            self.data(self.query(UPDATE, data=update))['updateVat'],
            {'id': vat['id'], 'sellerName': VAT['sellerName'], 'netAmount': '99.99'}
        )
        self.assertCode('ERR013', self.query(UPDATE, data={'id': 999999}))
        self.assertCode('ERR001', self.query(DELETE, ids=[vat['id']]))
        self.data(self.query(DELETE, 'MANAGER', ids=[vat['id']]))
        self.assertFalse(Vat.objects.exists())

    def test_validation(self):
        data = {**VAT, 'sellerTaxNumber': '12', 'period': '202613', 'netAmount': '-1'}
        self.assertCode(
            'ERR014', self.query(CREATE, data=data),
            fields=['seller_tax_number', 'net_amount', 'period']
        )

    def test_list(self):
        for i, period in enumerate(('202601', '202602', '202602')):
            data = {**VAT, 'invoiceNumber': f'N{i}', 'period': period, 'netAmount': f'{i}.10'}
            self.data(self.query(CREATE, data=data))
        result = self.data(self.query(
            VATS, filters={'period': {'exact': '202602'}},
            ordering=[{'netAmount': 'DESC'}], pagination={'limit': 1}
        ))['vats']
        self.assertEqual(result['count'], 2)
        self.assertEqual(result['totals'], {'netAmount': '3.20', 'deductedVatAmount': '40.20'})
        self.assertEqual([vat['invoiceNumber'] for vat in result['vats']], ['N2'])
        periods = self.data(self.query('{ vatPeriods }'))['vatPeriods']
        self.assertEqual(periods, ['202602', '202601'])

    def test_search_ignores_turkish_case(self):
        self.data(self.query(CREATE, data=VAT))
        for search, count in (
            ('ışıldar', 1), ('IŞILDAR', 1), ('isildar iz', 1), ('izolasyon', 1),
            ('0123', 1), ('a.ş.', 1), ('a+ş', 0), ('(', 0), ('  ', 1),
        ):
            result = self.data(self.query(VATS, filters={'search': search}))
            self.assertEqual(result['vats']['count'], count, search)

    # Import / export

    def test_import_pdf(self):
        content = make_invoice()
        result = self.data(self.upload(IMPORT_PDF, content, 'a.pdf', period='202604'))
        self.assertEqual(result['importPdf']['warnings'], [])
        self.assertEqual(result['importPdf']['vat']['period'], '202604')
        self.assertCode('ERR015', self.upload(IMPORT_PDF, content, 'a.pdf'))
        self.assertCode('ERR017', self.upload(IMPORT_PDF, b'x', 'a.pdf'))
        with self.settings(UPLOAD_MAX_SIZE=10):
            self.assertCode('ERR023', self.upload(IMPORT_PDF, content, 'a.pdf'))
        self.assertEqual(Vat.objects.count(), 1)

    def test_import_incomplete_pdf(self):
        content = make_invoice(number='-', totals=[['Hesaplanan KDV(%20)', '200,00 TL']])
        fields = ['invoice_number', 'net_amount']
        self.assertCode(
            'ERR016', self.upload(IMPORT_PDF, content, 'a.pdf'), fields=fields, warnings=[]
        )
        self.assertFalse(Vat.objects.exists())
        # Two rows without a number are not duplicates of each other
        for _ in range(2):
            result = self.upload(IMPORT_PDF, content, 'a.pdf', allowMissing=True)
            vat = self.data(result)['importPdf']['vat']
        self.assertEqual(Vat.objects.count(), 2)
        self.data(self.query(CREATE, data=VAT))
        for incomplete, count in ((True, 2), (False, 1)):
            result = self.data(self.query(VATS, filters={'incomplete': incomplete}))
            self.assertEqual(result['vats']['count'], count)
        file = self.data(self.query(EXPORT))['exportVats']
        self.assertTrue(b64decode(file['content']))
        # Can be completed step by step, but a filled field cannot be emptied
        self.data(self.query(UPDATE, data={'id': vat['id'], 'netAmount': '1000'}))
        for data in ({'netAmount': None}, {'sellerName': ''}):
            result = self.query(UPDATE, data={'id': vat['id'], **data})
            self.assertEqual(loads(result['errors'][0]['message'])['code'], 'ERR014')

    def test_create_needs_every_required_field(self):
        data = {**VAT, 'invoiceNumber': '', 'period': ''}
        self.assertCode(
            'ERR014', self.query(CREATE, data=data), fields=['invoice_number', 'period']
        )

    def test_filters(self):
        for i in range(3):
            self.data(self.query(CREATE, data={
                **VAT, 'invoiceNumber': f'N{i}', 'netAmount': f'{i}00', 'sellerName': f'S{i}',
                'sellerTaxNumber': f'123456789{i}', 'invoiceDate': f'2026-02-0{i + 1}',
                'withheldVatAmount': str(i),
            }))
        for filters, count in (
            ({'invoiceDate': {'gte': '2026-02-02', 'lte': '2026-02-03'}}, 2),
            ({'netAmount': {'gte': '100', 'lte': '100'}}, 1),
            ({'vatAmount': {'gt': '20.10'}}, 0),
            ({'sellerTaxNumber': {'inList': ['1234567890', '1234567892']}}, 2),
            ({'period': {'inList': ['202602']}}, 3),
            ({'withheld': True}, 2), ({'withheld': False}, 1),
        ):
            result = self.data(self.query(VATS, filters=filters))
            self.assertEqual(result['vats']['count'], count, filters)
        result = self.data(self.query(VATS, ordering=[{'invoiceDate': 'DESC_NULLS_LAST'}]))
        self.assertEqual([v['invoiceNumber'] for v in result['vats']['vats']], ['N2', 'N1', 'N0'])
        sellers = self.data(self.query('{ vatSellers { name taxNumber } }'))['vatSellers']
        self.assertEqual(sellers[0], {'name': 'S0', 'taxNumber': '1234567890'})
        self.assertCode('ERR001', self.query('{ vatSellers { name } }', None))

    def test_excel_round_trip(self):
        self.data(self.query(CREATE, data={**VAT, 'goodsDescription': 'x' * 150}))
        self.data(self.query(CREATE, data={**VAT, 'invoiceNumber': 'N2'}))
        file = self.data(self.query(EXPORT))['exportVats']
        self.assertEqual(file['name'], 'donem(202602202602)-indirilecek.xls')
        content = b64decode(file['content'])
        sheet = xlrd.open_workbook(file_contents=content).sheet_by_index(0)
        self.assertEqual(sheet.row_values(3)[1:], [
            1.0, '03.02.2026', '', 'ABC2026000000001', 'Işıldar İzolasyon A.Ş.',
            '0123456789', 'x' * 100, '1 Adet', 100.5, 20.1, '10.05', '10.05', '20.10',
            '', '202602'
        ])
        Vat.objects.filter(invoice_number='N2').delete()
        result = self.data(self.upload(IMPORT_EXCEL, content, 'a.xls'))
        self.assertEqual(result['importExcel'], {'createdCount': 1, 'skippedCount': 1})

    def test_invalid_excel(self):
        self.assertCode('ERR020', self.upload(IMPORT_EXCEL, b'x', 'a.xls'))
        self.data(self.query(CREATE, data=VAT))
        Vat.objects.update(seller_tax_number='1')
        content = excel.write_vats(Vat.objects.all())
        self.assertCode(
            'ERR022', self.upload(IMPORT_EXCEL, content, 'a.xls'),
            row=4, fields=['seller_tax_number']
        )
        with patch.object(excel, 'INDEX_HEADER', 'x'), patch.object(
            excel, 'HEADERS', ['x'] + excel.HEADERS[1:]
        ):
            content = excel.write_vats([])
        self.assertCode('ERR021', self.upload(IMPORT_EXCEL, content, 'a.xls'))

    def test_unexpected_errors_are_masked(self):
        with patch('core.schemas.vat.get_totals', side_effect=RuntimeError('secret')):
            result = self.query(VATS)
        self.assertNotIn('secret', dumps(result))
