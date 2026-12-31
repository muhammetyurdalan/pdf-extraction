import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("core", "0006_first_company"),
    ]

    operations = [
        migrations.AlterField(
            model_name="vat",
            name="company",
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.PROTECT,
                related_name="vats",
                to="core.company",
                verbose_name="Kurum",
            ),
        ),
    ]
