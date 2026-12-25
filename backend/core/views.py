import calendar
from datetime import timedelta

from django.conf import settings
from django.contrib.auth import authenticate
from django.contrib.auth.hashers import make_password
from django.contrib.auth.tokens import default_token_generator
from django.db import IntegrityError, transaction
from django.db.models import Case, Count, Exists, F, Max, OuterRef, Prefetch, Q, Subquery, When
from django.db.models.functions import Coalesce
from django.utils import timezone
from django.utils.http import urlsafe_base64_decode
from rest_framework import generics, permissions, status, viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.exceptions import APIException, NotFound, PermissionDenied, ValidationError
from rest_framework.response import Response

from .auth import new_token
from .emails import in_background, send_changed_notice, send_reset_link
from .images import prepare_photo
from .limits import HOUR, MINUTE, SignInAttempt, allowed, client_ip, limit, too_many
from .models import (AvailabilityOverride, Booking, Comment, CreatorProfile,
                     Like, Message, Package, Post, User)
from .parsers import clean_text, to_date, to_id
from .serializers import (AccountSerializer, BookingSerializer, CommentSerializer,
                          CreatorProfileSerializer, LoginSerializer,
                          MessageSerializer, NewEmailSerializer, NewPasswordSerializer,
                          PackageSerializer, PostSerializer,
                          RegisterSerializer, UserMiniSerializer)


class IsCreator(permissions.BasePermission):
    message = 'Only creators can do this.'

    def has_permission(self, request, view):
        if request.method in permissions.SAFE_METHODS:
            return True
        return request.user.is_authenticated and request.user.is_creator


def my_profile(request):
    profile = getattr(request.user, 'creator_profile', None)
    if not profile:
        raise PermissionDenied('Only creators can do this.')
    return profile


def own_account(user, request=None):
    """What people see about themselves. Nobody else gets the email address."""
    return {**UserMiniSerializer(user, context={'request': request}).data, 'email': user.email}


def auth_payload(user):
    return {'token': new_token(user), 'user': own_account(user)}


def confirm_password(request):
    """Big account changes need the password again, so a stolen login isn't enough."""
    password = request.data.get('current_password')
    if not isinstance(password, str) or not 0 < len(password) <= 128:
        raise ValidationError({'current_password': 'Enter your current password.'})
    user = authenticate(request._request, username=request.user.username, password=password)
    if getattr(request._request, 'sign_in_blocked', False):
        raise too_many(15 * MINUTE)
    if user != request.user:
        raise ValidationError({'current_password': 'That is not your current password.'})


def replace_password(user, password):
    """Sets a new password and logs out every device. False if it was changed by someone else meanwhile."""
    new = make_password(password)
    with transaction.atomic():
        if not User.objects.filter(pk=user.pk, password=user.password).update(password=new):
            return False
        user.login_tokens.all().delete()
    user.password = new
    send_changed_notice(user, 'password', user.email)
    return True


def page_of(qs, request, size):
    """`size` rows starting at ?offset=, so no request can ask for everything at once."""
    start = min(to_id(request.query_params.get('offset', '0'), 'offset'), 100_000)
    return qs[start:start + size]


def can_contact(me, other):
    """Creators are public. Anyone else only hears from people they booked or already talk to."""
    if me.pk == other.pk or other.is_creator:
        return True
    return (Booking.objects.filter(client=other, creator__user=me).exists()
            or Message.objects.filter(sender=other, recipient=me).exists())


# ---------- Auth ----------

@api_view(['POST'])
@permission_classes([permissions.AllowAny])
def register(request):
    limit(request, 'register', 30, HOUR)
    s = RegisterSerializer(data=request.data)
    s.is_valid(raise_exception=True)
    return Response(auth_payload(s.save()), status=status.HTTP_201_CREATED)


@api_view(['POST'])
@permission_classes([permissions.AllowAny])
def login(request):
    s = LoginSerializer(data=request.data)
    s.is_valid(raise_exception=True)
    user = authenticate(request._request, **s.validated_data)
    if getattr(request._request, 'sign_in_blocked', False):
        raise too_many(15 * MINUTE)
    if not user:
        raise ValidationError({'non_field_errors': ['Wrong username or password.']})
    return Response(auth_payload(user))


@api_view(['POST'])
@permission_classes([permissions.IsAuthenticated])
def logout(request):
    request.auth.delete()
    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(['GET', 'PATCH'])
@permission_classes([permissions.IsAuthenticated])
def me(request):
    if request.method == 'PATCH':
        limit(request, 'account', 30, HOUR)
        s = AccountSerializer(request.user, data=request.data, partial=True)
        s.is_valid(raise_exception=True)
        photo = prepare_photo(request.FILES['avatar'], 512) if 'avatar' in request.FILES else None
        s.save()
        if photo:
            if request.user.avatar:
                request.user.avatar.delete(save=False)
            request.user.avatar = photo
            request.user.save(update_fields=['avatar'])
    return Response(own_account(request.user, request))


@api_view(['POST'])
@permission_classes([permissions.IsAuthenticated])
def change_password(request):
    s = NewPasswordSerializer(request.user, data=request.data)
    s.is_valid(raise_exception=True)
    confirm_password(request)
    if not replace_password(request.user, s.validated_data['new_password']):
        raise ValidationError('Your password was just changed. Log in again.')
    return Response(auth_payload(request.user))


@api_view(['POST'])
@permission_classes([permissions.IsAuthenticated])
def change_email(request):
    s = NewEmailSerializer(data=request.data)
    s.is_valid(raise_exception=True)
    confirm_password(request)
    user, old = request.user, request.user.email
    user.email = s.validated_data['email']
    user.save(update_fields=['email'])
    if old.lower() != user.email.lower():
        send_changed_notice(user, 'email address', old)
    return Response(own_account(user, request))


@api_view(['POST'])
@permission_classes([permissions.AllowAny])
def forgot_password(request):
    """Always gives the same answer, so it can't be used to find out who has an account."""
    if not settings.EMAIL_READY:
        exc = APIException('Password emails are not switched on yet.')
        exc.status_code = 503
        raise exc
    limit(request, 'forgot', 20, HOUR)
    who = request.data.get('account')
    if not isinstance(who, str) or not 0 < len(who.strip()) <= 254:
        raise ValidationError({'account': 'Enter your username or email.'})
    who = clean_text(who.strip())

    def find_and_send():
        people = User.objects.filter(Q(username__iexact=who) | Q(email__iexact=who), is_active=True).exclude(email='')
        for user in people[:5]:
            if allowed('reset-email', user.pk, 3, HOUR):  # nobody's inbox gets flooded
                send_reset_link(user)

    in_background(find_and_send)
    return Response({'ok': True})


@api_view(['POST'])
@permission_classes([permissions.AllowAny])
def reset_password(request):
    limit(request, 'reset', 20, HOUR)
    uid, _, token = str(request.data.get('key', ''))[:200].partition('.')
    try:
        user = User.objects.get(pk=int(urlsafe_base64_decode(uid)), is_active=True)
    except (ValueError, OverflowError, User.DoesNotExist):
        user = None
    expired = ValidationError('This link has been used or has run out. Ask for a new one.')
    if not user or not default_token_generator.check_token(user, token):
        raise expired
    s = NewPasswordSerializer(user, data=request.data)
    s.is_valid(raise_exception=True)
    if not replace_password(user, s.validated_data['new_password']):
        raise expired
    SignInAttempt(client_ip(request), user.username).forget()
    return Response(auth_payload(user))


# ---------- Creators ----------

class CreatorViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = CreatorProfileSerializer
    permission_classes = [permissions.AllowAny]

    def get_queryset(self):
        posts = Post.objects.filter(creator=OuterRef('pk')).order_by().values('creator')
        qs = (CreatorProfile.objects.select_related('user').prefetch_related('packages').order_by('id')
              .annotate(n_posts=Coalesce(Subquery(posts.annotate(n=Count('pk')).values('n')), 0)))
        if self.action != 'list':
            return qs
        p = self.request.query_params
        if p.get('category'):
            qs = qs.filter(category=p['category'])
        if p.get('search'):
            q = clean_text(p['search'])[:100]
            qs = qs.filter(Q(user__username__icontains=q) | Q(user__first_name__icontains=q) |
                           Q(user__last_name__icontains=q) | Q(headline__icontains=q) |
                           Q(location__icontains=q) | Q(bio__icontains=q))
        if p.get('available_on'):
            day = to_date(p['available_on'], 'available_on')
            changed = AvailabilityOverride.objects.filter(creator=OuterRef('pk'), date=day)
            booked = Booking.objects.filter(creator=OuterRef('pk'), date=day, status='accepted')
            qs = qs.filter(Q(default_availability='available') & ~Exists(changed.filter(is_available=False))
                           | Exists(changed.filter(is_available=True))).exclude(Exists(booked))
        return page_of(qs, self.request, 48)

    @action(detail=False, methods=['get', 'patch'], permission_classes=[permissions.IsAuthenticated],
            url_path='me')
    def my(self, request):
        profile = my_profile(request)
        if request.method == 'PATCH':
            limit(request, 'profile', 60, HOUR)
            s = self.get_serializer(profile, data=request.data, partial=True)
            s.is_valid(raise_exception=True)
            s.save()
        return Response(self.get_serializer(profile).data)

    @action(detail=True, methods=['get'])
    def calendar(self, request, pk=None):
        """?month=YYYY-MM -> each day with status available / unavailable / booked."""
        creator = self.get_object()
        month = request.query_params.get('month') or timezone.localdate().strftime('%Y-%m')
        start = to_date(f'{month}-01', 'month')
        last = calendar.monthrange(start.year, start.month)[1]
        end = start.replace(day=last)
        overrides = {o.date: o.is_available for o in
                     creator.availability_overrides.filter(date__range=(start, end))}
        booked = set(creator.bookings.filter(date__range=(start, end), status='accepted')
                     .values_list('date', flat=True))
        default = creator.default_availability == 'available'
        days = []
        for d in range(1, last + 1):
            day = start.replace(day=d)
            if day in booked:
                st = 'booked'
            else:
                st = 'available' if overrides.get(day, default) else 'unavailable'
            days.append({'date': day.isoformat(), 'status': st, 'overridden': day in overrides})
        return Response({'month': month, 'default_availability': creator.default_availability,
                         'days': days})


@api_view(['POST'])
@permission_classes([permissions.IsAuthenticated])
def set_availability(request):
    """Body: {dates: ["2026-12-25", ...], is_available: true}  — flip individual dates.
    Setting a date back to the default removes the override."""
    profile = my_profile(request)
    limit(request, 'calendar', 200, MINUTE)
    dates, is_avail = request.data.get('dates'), request.data.get('is_available')
    if not isinstance(is_avail, bool):
        raise ValidationError({'is_available': 'Use true or false.'})
    if not isinstance(dates, list) or not 0 < len(dates) <= 62:
        raise ValidationError({'dates': 'Send between 1 and 62 dates.'})
    today = timezone.localdate()
    days = {to_date(d, 'dates') for d in dates}
    if not all(today - timedelta(days=1) <= d <= today + timedelta(days=1100) for d in days):
        raise ValidationError({'dates': 'Pick dates from today up to three years ahead.'})
    default = profile.default_availability == 'available'
    with transaction.atomic():
        for day in days:
            if is_avail == default:
                AvailabilityOverride.objects.filter(creator=profile, date=day).delete()
            else:
                AvailabilityOverride.objects.update_or_create(
                    creator=profile, date=day, defaults={'is_available': is_avail})
    return Response({'ok': True})


@api_view(['POST'])
@permission_classes([permissions.IsAuthenticated])
def set_default_availability(request):
    """Body: {default_availability: 'available'|'unavailable'} — resets all single-day overrides."""
    profile = my_profile(request)
    value = request.data.get('default_availability')
    if value not in ('available', 'unavailable'):
        raise ValidationError({'default_availability': 'Use available or unavailable.'})
    with transaction.atomic():
        profile.default_availability = value
        profile.save(update_fields=['default_availability'])
        profile.availability_overrides.all().delete()
    return Response({'ok': True, 'default_availability': value})


# ---------- Packages ----------

class PackageViewSet(viewsets.ModelViewSet):
    serializer_class = PackageSerializer
    permission_classes = [permissions.IsAuthenticated, IsCreator]

    def get_queryset(self):
        return Package.objects.filter(creator=my_profile(self.request))

    def perform_create(self, serializer):
        limit(self.request, 'package', 30, HOUR)
        profile = my_profile(self.request)
        if profile.packages.count() >= 20:
            raise ValidationError('You can have up to 20 packages. Delete one first.')
        serializer.save(creator=profile)


# ---------- Posts ----------

class PostViewSet(viewsets.ModelViewSet):
    serializer_class = PostSerializer
    permission_classes = [IsCreator]
    http_method_names = ['get', 'post', 'delete', 'head', 'options']

    def get_queryset(self):
        def total(model):
            rows = model.objects.filter(post=OuterRef('pk')).order_by().values('post')
            return Coalesce(Subquery(rows.annotate(n=Count('pk')).values('n')), 0)

        user = self.request.user
        qs = Post.objects.select_related('creator__user__creator_profile').order_by('-created_at', '-id').annotate(
            n_likes=total(Like), n_comments=total(Comment),
            is_liked=Exists(Like.objects.filter(post=OuterRef('pk'), user=user if user.is_authenticated else None)))
        qs = qs.prefetch_related(Prefetch(
            'comments', to_attr='latest_comments',
            queryset=Comment.objects.select_related('user__creator_profile').order_by('-created_at', '-id')[:30]))
        if self.action != 'list':
            return qs
        p = self.request.query_params
        if p.get('creator'):
            qs = qs.filter(creator_id=to_id(p['creator'], 'creator'))
        if p.get('category'):
            qs = qs.filter(creator__category=p['category'])
        return page_of(qs, self.request, 20)

    def perform_create(self, serializer):
        serializer.save(creator=my_profile(self.request))

    def _check_owner(self, post):
        if post.creator.user_id != self.request.user.id:
            raise PermissionDenied('You can only change your own posts.')

    def perform_destroy(self, instance):
        self._check_owner(instance)
        instance.delete()
        if instance.image:
            instance.image.delete(save=False)

    def create(self, request, *args, **kwargs):
        limit(request, 'post', 30, HOUR)  # before the photo is unpacked
        return super().create(request, *args, **kwargs)

    @action(detail=True, methods=['post'], permission_classes=[permissions.IsAuthenticated])
    def like(self, request, pk=None):
        limit(request, 'like', 120, MINUTE)
        post = self.get_object()
        with transaction.atomic():
            like, created = Like.objects.get_or_create(post=post, user=request.user)
            if not created:
                like.delete()
        return Response({'liked': created, 'like_count': Like.objects.filter(post=post).count()})

    @action(detail=True, methods=['post'], permission_classes=[permissions.IsAuthenticated])
    def comment(self, request, pk=None):
        post = self.get_object()
        limit(request, 'comment', 20, MINUTE)
        s = CommentSerializer(data=request.data, context={'request': request})
        s.is_valid(raise_exception=True)
        s.save(post=post, user=request.user)
        return Response(s.data, status=201)


# ---------- Bookings ----------

class BookingViewSet(viewsets.ModelViewSet):
    serializer_class = BookingSerializer
    permission_classes = [permissions.IsAuthenticated]
    http_method_names = ['get', 'post']

    def get_queryset(self):
        u = self.request.user
        qs = Booking.objects.select_related('client__creator_profile', 'creator__user')
        if self.action != 'list':
            return qs.filter(Q(client=u) | Q(creator__user=u))
        if self.request.query_params.get('as') == 'creator':
            return page_of(qs.filter(creator__user=u), self.request, 200)
        if self.request.query_params.get('as') == 'client':
            return page_of(qs.filter(client=u), self.request, 200)
        return page_of(qs.filter(Q(client=u) | Q(creator__user=u)), self.request, 200)

    def perform_create(self, serializer):
        if serializer.validated_data['creator'].user_id == self.request.user.id:
            raise ValidationError('You cannot book yourself.')
        limit(self.request, 'booking', 20, HOUR)
        package = serializer.validated_data.get('package')
        agreed = {'package_name': package.name, 'package_price': package.price} if package else {}
        try:
            with transaction.atomic():
                serializer.save(client=self.request.user, **agreed)
        except IntegrityError:
            raise ValidationError({'date': 'You already asked for that date.'})

    @action(detail=True, methods=['post'])
    def status(self, request, pk=None):
        booking = self.get_object()
        new = request.data.get('status')
        if booking.creator.user_id == request.user.id and new in ('accepted', 'declined'):
            allowed_from = ['pending']
            if new == 'accepted' and booking.date < timezone.localdate():
                raise ValidationError('That date has passed.')
        elif booking.creator.user_id == request.user.id and new == 'cancelled':
            allowed_from = ['accepted']
        elif booking.client_id == request.user.id and new == 'cancelled':
            allowed_from = ['pending', 'accepted']
        else:
            raise PermissionDenied('You cannot set that status.')
        # One step, and the database allows one accepted booking per day, so two clicks at once can't both win
        try:
            with transaction.atomic():
                changed = Booking.objects.filter(pk=booking.pk, status__in=allowed_from).update(status=new)
        except IntegrityError:
            raise ValidationError('You already accepted another booking that day.')
        if not changed:
            raise ValidationError('That booking has already been answered or cancelled.')
        booking.refresh_from_db()
        return Response(self.get_serializer(booking).data)


# ---------- Messages ----------

@api_view(['GET'])
@permission_classes([permissions.IsAuthenticated])
def conversations(request):
    u = request.user
    threads = (Message.objects.filter(Q(sender=u) | Q(recipient=u)).order_by()
               .annotate(partner=Case(When(sender=u, then=F('recipient_id')), default=F('sender_id')))
               .values('partner').annotate(last=Max('id'), unread=Count('id', filter=Q(recipient=u, read=False)))
               .order_by('-last')[:100])
    threads = list(threads)
    people = User.objects.select_related('creator_profile').in_bulk([t['partner'] for t in threads])
    last = Message.objects.in_bulk([t['last'] for t in threads])
    return Response([{
        'user': UserMiniSerializer(people[t['partner']]).data,
        'last_message': last[t['last']].text[:200],
        'last_at': last[t['last']].created_at,
        'unread': t['unread'],
    } for t in threads if t['partner'] in people and t['last'] in last])


class MessageListCreate(generics.ListCreateAPIView):
    serializer_class = MessageSerializer
    permission_classes = [permissions.IsAuthenticated]
    pagination_class = None

    def list(self, request, *args, **kwargs):
        u = request.user
        if not request.query_params.get('with'):
            return Response([])
        other = to_id(request.query_params['with'], 'with')
        unread = Message.objects.filter(sender_id=other, recipient=u, read=False)
        if unread.exists():  # chats refresh every few seconds, so only write when there's something new
            unread.update(read=True)
        qs = (Message.objects.filter(Q(sender=u, recipient_id=other) | Q(sender_id=other, recipient=u))
              .select_related('sender__creator_profile').order_by('-created_at', '-id')[:200])
        return Response(self.get_serializer(reversed(qs), many=True).data)

    def perform_create(self, serializer):
        me, other = self.request.user, serializer.validated_data['recipient']
        if other == me:
            raise ValidationError('You cannot message yourself.')
        if not can_contact(me, other):
            raise PermissionDenied('You can message creators, and people who booked or messaged you.')
        limit(self.request, 'message', 60, MINUTE)
        serializer.save(sender=me)


@api_view(['GET'])
@permission_classes([permissions.IsAuthenticated])
def user_detail(request, pk):
    user = User.objects.filter(pk=pk).first() if pk < 10 ** 15 else None
    if not user or not can_contact(request.user, user):
        raise NotFound('That person could not be found.')
    return Response(UserMiniSerializer(user, context={'request': request}).data)
