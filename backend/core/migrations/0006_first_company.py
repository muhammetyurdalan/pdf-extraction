from django.db import migrations


def move_to_first_company(apps, schema_editor):
    """Everything from before companies belongs to one company."""
    Company, User, Vat = (
        apps.get_model('core', name) for name in ('Company', 'User', 'Vat')
    )
    if not (User.objects.exists() or Vat.objects.exists()):
        return
    company = Company.objects.create(name='Kurumum')
    User.objects.update(company=company)
    Vat.objects.update(company=company)
    # The Django admin was open to the ADMIN role. Only the oldest one keeps it
    owner = User.objects.filter(role='ADMIN', is_active=True).order_by('id').first()
    if owner:
        owner.is_superuser = True
        owner.save(update_fields=['is_superuser'])


class Migration(migrations.Migration):
    # On its own: PostgreSQL cannot alter a table in the transaction that filled it

    dependencies = [
        ("core", "0005_company"),
    ]

    operations = [
        migrations.RunPython(move_to_first_company, migrations.RunPython.noop),
    ]
