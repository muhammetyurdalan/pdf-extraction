from json import dumps, loads
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TransactionTestCase
from core.models import Company, User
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


class ApiTestCase(TransactionTestCase):
    def setUp(self):
        self.company = Company.objects.create(name='Test A.Ş.', tax_number='1111111111')
        self.users = {
            role: User.objects.create_user(
                f'{role.lower()}@test.com', PASSWORD,
                company=self.company, role=role, first_name=role, last_name='Test'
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
