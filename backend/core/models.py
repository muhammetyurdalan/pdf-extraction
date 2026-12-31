from decimal import Decimal
from django.contrib.auth.models import AbstractBaseUser
from django.core.validators import MinValueValidator, RegexValidator
from django.db import models
from strawberry_django.descriptors import model_property
from typing import Optional
from core import enums
from core.managers import CompanyManager, UserManager


ZERO = Decimal('0.00')
# Without these a row is incomplete. Only a PDF import may leave them empty.
REQUIRED_FIELDS = [
    'invoice_date', 'invoice_number', 'seller_name', 'seller_tax_number',
    'net_amount', 'vat_amount', 'non_withheld_vat_amount', 'withheld_vat_amount',
    'deducted_vat_amount', 'period'
]
MONEY = {
    'max_digits': 15,
    'decimal_places': 2,
    'validators': [MinValueValidator(ZERO)]
}
OPTIONAL_MONEY = {**MONEY, 'null': True, 'blank': True}

validate_tax_number = RegexValidator(r'^\d{10,11}\Z', 'VKN 10, TCKN 11 haneli olmalı')
validate_color = RegexValidator(r'^#[0-9A-F]{6}\Z', 'Renk #RRGGBB olmalı')
validate_period = RegexValidator(r'^20\d{2}(0[1-9]|1[0-2])\Z', 'Dönem YYYYAA olmalı')


class Company(models.Model):
    """A tenant. Users and VAT rows belong to exactly one."""
    name = models.CharField('Unvan', max_length=255)
    # Empty only for the company that was made for the data before companies
    tax_number = models.CharField(
        'VKN / TCKN', max_length=11, unique=True, null=True, blank=True,
        validators=[validate_tax_number]
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = 'Kurum'
        verbose_name_plural = 'Kurumlar'

    def __str__(self):
        return self.name


class User(AbstractBaseUser):
    company = models.ForeignKey(
        Company, on_delete=models.PROTECT, null=True, blank=True,
        related_name='users', verbose_name='Kurum'
    )
    # Runs the platform: may use the Django admin and sees every company there.
    # Not the same as the ADMIN role, which is the admin of one company.
    is_superuser = models.BooleanField('Platform yöneticisi', default=False)
    role = models.CharField(max_length=10, choices=enums.Role.choices)
    email = models.EmailField(max_length=100, unique=True)
    first_name = models.CharField(max_length=50)
    last_name = models.CharField(max_length=50)
    is_active = models.BooleanField(default=True)
    # Look of the site, chosen by the user
    color_scheme = models.CharField(
        max_length=5, choices=enums.ColorScheme.choices, default='LIGHT'
    )
    primary_color = models.CharField(
        max_length=7, default='#1F6FEB', validators=[validate_color]
    )
    surface_color = models.CharField(
        max_length=7, default='#0F2741', validators=[validate_color]
    )
    created_at = models.DateTimeField(auto_now_add=True)

    objects = UserManager()
    USERNAME_FIELD = 'email'
    REQUIRED_FIELDS = []

    class Meta:
        verbose_name = 'Kullanıcı'
        verbose_name_plural = 'Kullanıcılar'

    def __str__(self):
        return self.name.strip() or self.email

    def has_perm(self, perm, obj=None):
        return self.is_active and self.is_superuser

    def has_module_perms(self, app_label):
        return self.is_active and self.is_superuser

    @property
    def is_staff(self):
        return self.is_superuser

    @model_property(only=['first_name', 'last_name'])
    def name(self) -> Optional[str]:
        return f'{self.first_name} {self.last_name}'


class Vat(models.Model):
    """A row of the deductible VAT list (İndirilecek KDV Listesi)."""
    company = models.ForeignKey(
        Company, on_delete=models.PROTECT, related_name='vats', verbose_name='Kurum'
    )
    # verbose_name values are the column headers of the official Excel list
    invoice_date = models.DateField(
        'Alış Faturasının Tarihi', null=True, blank=True
    )
    invoice_series = models.CharField(
        'Alış Faturasının Serisi', max_length=10, blank=True, default=''
    )
    invoice_number = models.CharField(
        "Alış Faturasının Sıra No'su", max_length=30, blank=True
    )
    seller_name = models.CharField(
        'Satıcının Adı - Soyadı / Ünvanı', max_length=255, blank=True
    )
    seller_tax_number = models.CharField(
        'Satıcının Vergi Kimlik Numarası / TC Kimlik Numarası',
        max_length=11, blank=True, validators=[validate_tax_number]
    )
    goods_description = models.TextField(
        'Alınan Mal ve/veya Hizmetin Cinsi', blank=True, default=''
    )
    goods_quantity = models.TextField(
        'Alınan Mal ve/veya Hizmetin Miktarı', blank=True, default=''
    )
    net_amount = models.DecimalField(
        'Alınan Mal ve/veya Hizmetin KDV Hariç Tutarı', **OPTIONAL_MONEY
    )
    vat_amount = models.DecimalField("KDV'si", **OPTIONAL_MONEY)
    non_withheld_vat_amount = models.DecimalField(
        'Tevkifatlı Faturanın Tevkifata Tabi Olmayan Ve Bu Dönemde İndirilen Kdv Tutarı',
        **OPTIONAL_MONEY
    )
    withheld_vat_amount = models.DecimalField(
        '2 Nolu Beyannamede Ödenen Kdv Tutarı', default=ZERO, **MONEY
    )
    deducted_vat_amount = models.DecimalField(
        'Toplam İndirilen KDV Tutarı', **OPTIONAL_MONEY
    )
    customs_number = models.CharField(
        "GGB Tescil No'su (Alış İthalat İse)", max_length=50, blank=True, default=''
    )
    period = models.CharField(
        'Belgenin İndirim Hakkının Kullanıldığı KDV Dönemi',
        max_length=6, blank=True, validators=[validate_period]
    )
    created_by = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, blank=True, related_name='vats'
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = CompanyManager()

    class Meta:
        verbose_name = 'KDV Kaydı'
        verbose_name_plural = 'İndirilecek KDV Listesi'
        ordering = ['invoice_date', 'id']
        indexes = [models.Index(fields=['company', 'period', 'invoice_date'])]
        constraints = [
            models.UniqueConstraint(
                fields=[
                    'company', 'seller_tax_number', 'invoice_series', 'invoice_number'
                ],
                # Rows with an unread number cannot be compared
                condition=~(models.Q(seller_tax_number='') | models.Q(invoice_number='')),
                name='unique_seller_invoice'
            )
        ]

    @property
    def missing_fields(self):
        return [f for f in REQUIRED_FIELDS if getattr(self, f) in (None, '')]

    def __str__(self):
        return f'{self.invoice_number} - {self.seller_name}'
