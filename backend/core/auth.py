import hashlib
import secrets
from datetime import timedelta

from django.contrib.auth.backends import ModelBackend
from django.core.exceptions import PermissionDenied
from django.utils import timezone
from rest_framework.authentication import BaseAuthentication, get_authorization_header
from rest_framework.exceptions import AuthenticationFailed

from .limits import SignInAttempt, client_ip
from .models import LoginToken

TOKEN_LIFE = timedelta(days=30)
MAX_DEVICES = 10


def _digest(raw):
    return hashlib.sha256(raw.encode()).hexdigest()


def new_token(user):
    """A key for one device. Only its fingerprint is stored, so a leaked database can't sign anyone in."""
    raw = secrets.token_urlsafe(32)
    LoginToken.objects.create(user=user, digest=_digest(raw))
    old = list(user.login_tokens.order_by('-created_at', '-pk').values_list('pk', flat=True)[MAX_DEVICES:])
    if old:
        LoginToken.objects.filter(pk__in=old).delete()
    return raw


class TokenAuthentication(BaseAuthentication):
    def authenticate(self, request):
        parts = get_authorization_header(request).split()
        if not parts or parts[0].lower() != b'token':
            return None
        if len(parts) != 2:
            raise AuthenticationFailed('Please log in again.')
        token = LoginToken.objects.select_related('user__creator_profile').filter(
            digest=_digest(parts[1].decode('latin-1')), created_at__gt=timezone.now() - TOKEN_LIFE).first()
        if not token or not token.user.is_active:
            raise AuthenticationFailed('Please log in again.')
        return token.user, token

    def authenticate_header(self, request):
        return 'Token'


class LimitedBackend(ModelBackend):
    """Checks passwords for the site and the admin page alike, and stops guessing on both."""

    def authenticate(self, request, username=None, password=None, **kwargs):
        if request is None or username is None or password is None:
            return super().authenticate(request, username=username, password=password, **kwargs)
        attempt = SignInAttempt(client_ip(request), username)
        if not attempt.allowed():
            request.sign_in_blocked = True
            raise PermissionDenied
        user = super().authenticate(request, username=username, password=password, **kwargs)
        attempt.succeeded() if user else attempt.failed()
        return user
