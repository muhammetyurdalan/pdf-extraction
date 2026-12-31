from base64 import b64decode
from django.db import IntegrityError
from django.test import Client
import xlrd
from core.models import Company, User, Vat
from core.schema import schema
from core.tests import base
from core.tests.invoices import make_invoice
from core.utils import create_token


REGISTER = '''mutation($data: RegisterCompany!) { registerCompany(data: $data) {
  token user { email role company { name taxNumber } } } }'''
UPDATE_COMPANY = '''mutation($data: UpdateCompany!) {
  updateCompany(data: $data) { name taxNumber } }'''
FORM = {
    'companyName': ' Yeni Ltd. ', 'taxNumber': '2222222222', 'firstName': 'Ayşe',
    'lastName': 'Kaya', 'email': 'Ayse@Yeni.com', 'password': base.PASSWORD,
}


class CompanyTest(base.ApiTestCase):
    """
    Two companies with the same data. A new endpoint must be added to ISOLATED
    (with a test here) or to NO_COMPANY_DATA, otherwise test_every_endpoint fails.
    """
    ISOLATED = {
        'users', 'vat', 'vats', 'vat_periods', 'vat_sellers', 'export_vats',
        'update_company', 'create_user', 'update_admin_user', 'create_vat',
        'update_vat', 'delete_vats', 'import_pdf', 'import_excel',
    }
    # Work on the signed in user itself, or before sign in
    NO_COMPANY_DATA = {
        'user', 'update_user', 'change_password', 'sign_in', 'register_company'
    }

    def setUp(self):
        super().setUp()
        self.other = Company.objects.create(name='Diğer', tax_number='3333333333')
        self.stranger = User.objects.create_user(
            'stranger@test.com', base.PASSWORD, company=self.other, role='ADMIN',
            first_name='Yabancı', last_name='Test'
        )
        self.secret = Vat.objects.create(
            company=self.other, created_by=self.stranger, invoice_date='2025-01-01',
            invoice_number='GIZLI1', seller_name='Gizli Satıcı',
            seller_tax_number='9999999999', net_amount=777, vat_amount=1,
            non_withheld_vat_amount=0, deducted_vat_amount=1, period='202501'
        )

    def test_every_endpoint_is_classified(self):
        fields = {
            field.python_name
            for name in ('Query', 'Mutation')
            for field in schema.get_type_by_name(name).fields
        }
        self.assertEqual(fields, self.ISOLATED | self.NO_COMPANY_DATA)

    def test_reads(self):
        own = self.data(self.query(base.CREATE, data=base.VAT))['createVat']
        query = 'query($id: ID!) { vat(id: $id) { invoiceNumber } }'
        self.assertIsNone(self.data(self.query(query, 'ADMIN', id=self.secret.id))['vat'])
        self.assertIsNotNone(self.data(self.query(query, 'ADMIN', id=own['id']))['vat'])
        vats = self.data(self.query(base.VATS, 'ADMIN'))['vats']
        self.assertEqual(vats['count'], 1)
        self.assertEqual(vats['totals']['netAmount'], '100.50')
        self.assertEqual(len(vats['vats']), 1)
        # OR must not widen the company
        filters = {
            'period': {'exact': '202602'}, 'OR': {'period': {'exact': '202501'}}
        }
        vats = self.data(self.query(base.VATS, 'ADMIN', filters=filters))['vats']
        self.assertEqual([v['invoiceNumber'] for v in vats['vats']], ['ABC2026000000001'])
        content = self.data(self.query(base.EXPORT, 'ADMIN', filters=filters))
        sheet = xlrd.open_workbook(
            file_contents=b64decode(content['exportVats']['content'])
        ).sheet_by_index(0)
        self.assertNotIn('GIZLI1', str([sheet.row_values(i) for i in range(sheet.nrows)]))
        result = self.data(self.query('{ vatPeriods vatSellers { taxNumber } }', 'ADMIN'))
        self.assertEqual(result, {
            'vatPeriods': ['202602'], 'vatSellers': [{'taxNumber': '0123456789'}]
        })
        users = self.data(self.query('{ users { count users { email } } }', 'ADMIN'))
        self.assertEqual(users['users']['count'], 3)
        self.assertNotIn({'email': 'stranger@test.com'}, users['users']['users'])

    def test_writes(self):
        update = {'id': self.secret.id, 'netAmount': '1.00'}
        self.assertCode('ERR013', self.query(base.UPDATE, 'ADMIN', data=update))
        self.data(self.query(base.DELETE, 'ADMIN', ids=[self.secret.id]))
        self.secret.refresh_from_db()
        self.assertEqual(self.secret.net_amount, 777)
        takeover = {'id': self.stranger.id, 'password': 'Ele-gecirdim-1'}
        self.assertCode('ERR013', self.query(base.UPDATE_USER, 'ADMIN', data=takeover))
        self.stranger.refresh_from_db()
        self.assertTrue(self.stranger.check_password(base.PASSWORD))

    def test_new_rows_get_the_company_of_the_user(self):
        # The same invoice may exist once in every company
        headers = {'authorization': create_token(self.stranger.email)}
        self.data(self.query(base.CREATE, headers=headers, data=base.VAT))
        self.data(self.query(base.CREATE, data=base.VAT))
        self.assertCode('ERR015', self.query(base.CREATE, data=base.VAT))
        self.data(self.upload(base.IMPORT_PDF, make_invoice(), 'a.pdf'))
        self.assertEqual(self.other.vats.count(), 2)
        self.assertEqual(self.company.vats.count(), 2)
        data = {
            'email': 'n@test.com', 'password': base.PASSWORD, 'role': 'ADMIN',
            'firstName': 'A', 'lastName': 'B'
        }
        self.data(self.query(base.CREATE_USER, 'ADMIN', data=data))
        user = User.objects.get(email='n@test.com')
        self.assertEqual(user.company, self.company)
        self.assertFalse(user.is_superuser)

    def test_excel_import_ignores_other_companies(self):
        headers = {'authorization': create_token(self.stranger.email)}
        file = self.data(self.query(base.EXPORT, headers=headers))['exportVats']['content']
        result = self.data(self.upload(base.IMPORT_EXCEL, b64decode(file), 'a.xls'))
        self.assertEqual(
            result['importExcel'], {'createdCount': 1, 'skippedCount': 0}
        )
        self.assertEqual(self.company.vats.get().created_by, self.users['ACCOUNTANT'])
        self.assertEqual(self.other.vats.count(), 1)

    def test_register(self):
        result = self.data(self.query(REGISTER, None, data=FORM))['registerCompany']
        self.assertEqual(result['user'], {
            'email': 'ayse@yeni.com', 'role': 'ADMIN',
            'company': {'name': 'Yeni Ltd.', 'taxNumber': '2222222222'}
        })
        vats = self.data(self.query(
            base.VATS, headers={'authorization': result['token']}
        ))['vats']
        self.assertEqual(vats['count'], 0)
        user = User.objects.get(email='ayse@yeni.com')
        self.assertFalse(user.is_superuser)
        companies = Company.objects.count()
        for change, code, details in (
            ({'email': 'b@b.com'}, 'ERR028', {}),
            ({'taxNumber': '4444444444'}, 'ERR011', {}),
            ({'taxNumber': '4444444444', 'email': 'c@b.com', 'password': '1'}, 'ERR012', {}),
            ({'taxNumber': '12'}, 'ERR014', {'fields': ['tax_number']}),
            ({'taxNumber': ' '}, 'ERR014', {'fields': ['tax_number']}),
            ({'companyName': ' '}, 'ERR014', {'fields': ['name']}),
        ):
            result = self.query(REGISTER, None, data={**FORM, **change})
            self.assertCode(code, result, **details)
        # A failed registration leaves no empty company behind
        self.assertEqual(Company.objects.count(), companies)

    def test_update_company(self):
        data = {'name': 'Yeni Ad', 'taxNumber': '5555555555'}
        for role in ('MANAGER', 'ACCOUNTANT'):
            self.assertCode('ERR001', self.query(UPDATE_COMPANY, role, data=data))
        self.data(self.query(UPDATE_COMPANY, 'ADMIN', data=data))
        self.other.refresh_from_db()
        self.assertEqual(self.other.name, 'Diğer')
        taken = {**data, 'taxNumber': self.other.tax_number}
        self.assertCode('ERR028', self.query(UPDATE_COMPANY, 'ADMIN', data=taken))

    def test_django_admin_is_for_superusers_only(self):
        owner = User.objects.create_superuser('owner@test.com', base.PASSWORD)
        for user, status in ((self.users['ADMIN'], 302), (owner, 200)):
            client = Client()
            client.force_login(user)
            for page in ('', 'core/vat/', 'core/user/', 'core/company/', 'core/user/add/'):
                response = client.get(f'/api/admin/{page}')
                self.assertEqual(response.status_code, status, page)
        sign_in = 'mutation($data: SignIn!) { signIn(data: $data) { token } }'
        data = {'email': owner.email, 'password': base.PASSWORD}
        self.assertCode('ERR029', self.query(sign_in, None, data=data))

    def test_database_refuses_rows_without_company(self):
        with self.assertRaises(IntegrityError):
            Vat.objects.create(invoice_number='X')

