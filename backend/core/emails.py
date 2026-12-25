import logging
from threading import Thread

from django.conf import settings
from django.contrib.auth.tokens import default_token_generator
from django.core.mail import send_mail
from django.db import connection
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode

log = logging.getLogger('django.request')


def in_background(work):
    """Doesn't keep the visitor waiting: a slower reply would give away which accounts exist."""
    def run():
        try:
            work()
        except Exception:
            log.exception('An email could not be sent')
        finally:
            connection.close()  # this thread's own database connection

    if settings.EMAIL_IN_BACKGROUND:
        Thread(target=run).start()
    else:
        work()


def send(subject, body, to):
    send_mail(subject, body, settings.DEFAULT_FROM_EMAIL, [to])


def send_reset_link(user):
    # After the #, so the link never shows up in server logs. The address comes from settings, not from the visitor.
    key = f'{urlsafe_base64_encode(force_bytes(user.pk))}.{default_token_generator.make_token(user)}'
    send('Reset your fovi password', f"""Hi {user.username},

Someone asked to reset the password for your fovi account. To choose a new one, open this link within an hour:

{settings.SITE_ORIGINS[0]}/reset-password#{key}

If it wasn't you, ignore this email. Your password stays the same.
""", user.email)


def send_changed_notice(user, what, to):
    if to:
        in_background(lambda: send(f'Your fovi {what} was changed', f"""Hi {user.username},

The {what} for your fovi account was just changed.

If it wasn't you, reset your password now: {settings.SITE_ORIGINS[0]}/forgot-password
""", to))
