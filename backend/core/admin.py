from django import forms
from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from django.contrib.auth.forms import ReadOnlyPasswordHashField
from django.contrib.auth.models import Group
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from core.models import Company, User, Vat


class UserCreateForm(forms.ModelForm):
    password1 = forms.CharField(label='Şifre', widget=forms.PasswordInput)
    password2 = forms.CharField(label='Şifre (tekrar)', widget=forms.PasswordInput)

    class Meta:
        model = User
        fields = ['email', 'company', 'role', 'first_name', 'last_name']

    def clean_email(self):
        return User.objects.normalize_email(self.cleaned_data['email']).lower()

    def clean_password2(self):
        password1 = self.cleaned_data.get('password1')
        password2 = self.cleaned_data.get('password2')
        if password1 != password2:
            raise ValidationError('Şifreler eşleşmiyor')
        validate_password(password2)
        return password2

    def save(self, commit=True):
        user = super().save(commit=False)
        user.set_password(self.cleaned_data['password1'])
        if commit:
            user.save()
        return user


class UserUpdateForm(forms.ModelForm):
    password = ReadOnlyPasswordHashField(label='Şifre')

    class Meta:
        model = User
        fields = [
            'email', 'password', 'company', 'role', 'first_name', 'last_name',
            'is_active', 'is_superuser'
        ]

    def clean_email(self):
        return User.objects.normalize_email(self.cleaned_data['email']).lower()


class UserAdmin(BaseUserAdmin):
    form = UserUpdateForm
    add_form = UserCreateForm
    list_display = ['id', 'email', 'company', 'role', 'first_name', 'last_name', 'is_active']
    list_filter = ['company', 'role', 'is_active']
    fieldsets = [(None, {'fields': UserUpdateForm.Meta.fields})]
    add_fieldsets = [
        (
            None,
            {
                'classes': ['wide'],
                'fields': UserCreateForm.Meta.fields + ['password1', 'password2'],
            },
        )
    ]
    search_fields = ['email', 'first_name', 'last_name']
    ordering = ['email']
    filter_horizontal = []


admin.site.register(User, UserAdmin)
admin.site.unregister(Group)


@admin.register(Company)
class CompanyAdmin(admin.ModelAdmin):
    list_display = ['name', 'tax_number', 'created_at']
    search_fields = ['name', 'tax_number']


@admin.register(Vat)
class VatAdmin(admin.ModelAdmin):
    list_display = [
        'company', 'invoice_date', 'invoice_number', 'seller_name', 'net_amount',
        'vat_amount', 'period'
    ]
    list_filter = ['company', 'period']
    search_fields = ['invoice_number', 'seller_name', 'seller_tax_number']
    raw_id_fields = ['company', 'created_by']
