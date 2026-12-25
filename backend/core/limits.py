"""Limits on how often things can be done. Counts live in the database so every server process shares them."""
import hashlib
import random
from datetime import timedelta

from django.conf import settings
from django.utils import timezone
from rest_framework.exceptions import Throttled

from .models import RateEvent

MINUTE, HOUR = 60, 3600


def client_ip(request):
    """The visitor's address. X-Forwarded-For is only believed when a known proxy sits in front,
    and then only the part that proxy added: visitors can write anything they like in the rest."""
    hops = settings.TRUSTED_PROXIES
    chain = [p.strip() for p in request.META.get('HTTP_X_FORWARDED_FOR', '').split(',') if p.strip()]
    if hops and len(chain) >= hops:
        return chain[-hops]
    return request.META.get('REMOTE_ADDR', '')


def _key(action, who):
    return hashlib.sha256(f'{action}|{who}'.encode()).hexdigest()


def _recent(key, seconds):
    return RateEvent.objects.filter(key=key, at__gt=timezone.now() - timedelta(seconds=seconds)).count()


def _record(keys):
    if random.random() < 0.01:
        RateEvent.objects.filter(at__lt=timezone.now() - timedelta(days=1)).delete()
    return [e.pk for e in RateEvent.objects.bulk_create([RateEvent(key=k) for k in keys])]


def limit(request, action, times, seconds):
    """Allow `times` of an action per `seconds`, for each account (or address, when signed out).

    The event is written before counting, so firing many requests at once can't slip past.
    """
    who = f'user{request.user.pk}' if request.user.is_authenticated else f'ip{client_ip(request)}'
    key = _key(action, who)
    if _recent(key, seconds) >= times:
        raise too_many(seconds)
    _record([key])
    if _recent(key, seconds) > times:
        raise too_many(seconds)


def allowed(action, who, times, seconds):
    """Like limit(), but answers yes or no, for things that must not reveal that they were stopped."""
    key = _key(action, who)
    _record([key])
    return _recent(key, seconds) <= times


def too_many(seconds):
    minutes = max(1, seconds // 60)
    exc = Throttled(detail=f'Too many tries. Wait {minutes} minute{"s" if minutes > 1 else ""} and try again.')
    exc.wait = seconds
    return exc


class SignInAttempt:
    """Counts wrong passwords. Successful sign-ins are taken back off the count."""

    PAIR = (10, 15 * MINUTE)      # one address guessing one account
    ACCOUNT = (100, HOUR)         # many addresses guessing one account
    ADDRESS = (100, 15 * MINUTE)  # one address guessing many accounts

    def __init__(self, ip, username):
        name = username.lower()[:200]
        self.pair, self.account, self.address = _key('pair', f'{ip}|{name}'), _key('account', name), _key('address', ip)
        self.ids = []

    def allowed(self):
        if self._over(self.pair, self.PAIR) or self._over(self.account, self.ACCOUNT) or self._over(self.address, self.ADDRESS):
            return False
        self.ids = _record([self.pair, self.account])
        return not (self._over(self.pair, self.PAIR, 1) or self._over(self.account, self.ACCOUNT, 1))

    def _over(self, key, rule, spare=0):
        times, seconds = rule
        return _recent(key, seconds) >= times + spare

    def failed(self):
        _record([self.address])

    def forget(self):
        """The owner just proved who they are, so earlier wrong tries no longer matter."""
        RateEvent.objects.filter(key__in=[self.pair, self.account]).delete()

    def succeeded(self):
        RateEvent.objects.filter(pk__in=self.ids).delete()
