import hashlib

from django.db import migrations


def carry_over(apps, schema_editor):
    """Keep people signed in, replacing the readable keys with fingerprints, and note down agreed prices."""
    Booking, LoginToken = apps.get_model('core', 'Booking'), apps.get_model('core', 'LoginToken')
    for b in Booking.objects.filter(package__isnull=False).select_related('package'):
        b.package_name, b.package_price = b.package.name, b.package.price
        b.save(update_fields=['package_name', 'package_price'])
    db = schema_editor.connection
    if 'authtoken_token' in db.introspection.table_names():
        with db.cursor() as c:
            c.execute('SELECT key, user_id FROM authtoken_token')
            LoginToken.objects.bulk_create(
                [LoginToken(user_id=uid, digest=hashlib.sha256(key.encode()).hexdigest()) for key, uid in c.fetchall()])
            c.execute('DELETE FROM authtoken_token')


class Migration(migrations.Migration):
    dependencies = [('core', '0003_security')]
    operations = [migrations.RunPython(carry_over, migrations.RunPython.noop)]
