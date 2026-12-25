import re
from datetime import timedelta

from django.contrib.auth.hashers import make_password
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework import serializers

from .images import prepare_photo
from .models import (AvailabilityOverride, Booking, Comment, CreatorProfile,
                     Message, Package, Post, User)
from .parsers import clean_text

RESERVED = {'admin', 'administrator', 'fovi', 'support', 'help', 'staff', 'moderator', 'security', 'official', 'root',
            'system'}


class CleanText:
    """Drops invisible control characters from everything people type."""

    def to_internal_value(self, data):
        out = super().to_internal_value(data)
        return {k: clean_text(v) if isinstance(v, str) and k != 'password' else v for k, v in out.items()}



class UserMiniSerializer(serializers.ModelSerializer):
    creator_id = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ['id', 'username', 'first_name', 'last_name', 'role', 'avatar', 'creator_id']

    def get_creator_id(self, obj):
        profile = getattr(obj, 'creator_profile', None)
        return profile.id if profile else None


class AccountSerializer(CleanText, serializers.ModelSerializer):
    """The parts of an account its owner can change."""

    class Meta:
        model = User
        fields = ['first_name', 'last_name']


class NewPasswordSerializer(serializers.Serializer):
    """Needs the account as `instance`, so the password can be checked against its name."""

    new_password = serializers.CharField(max_length=128, trim_whitespace=False)

    def validate_new_password(self, password):
        try:
            validate_password(password, self.instance)
        except DjangoValidationError as e:
            raise serializers.ValidationError(e.messages)
        return password


class NewEmailSerializer(serializers.Serializer):
    email = serializers.EmailField(max_length=254, allow_blank=True)


class RegisterSerializer(CleanText, serializers.ModelSerializer):
    username = serializers.CharField(max_length=30)
    password = serializers.CharField(write_only=True, max_length=128, trim_whitespace=False)
    category = serializers.ChoiceField(choices=CreatorProfile.CATEGORY_CHOICES, required=False)
    default_availability = serializers.ChoiceField(
        choices=CreatorProfile.DEFAULT_AVAIL_CHOICES, required=False, default='available')

    class Meta:
        model = User
        fields = ['username', 'email', 'password', 'first_name', 'last_name', 'role',
                  'category', 'default_availability']

    def validate_username(self, name):
        # Plain letters only: other alphabets have letters that look identical
        if not re.fullmatch(r'[A-Za-z0-9_.-]{3,30}', name):
            raise serializers.ValidationError('Use 3 to 30 letters, numbers, dots, dashes or underscores.')
        if name.lower() in RESERVED or User.objects.filter(username__iexact=name).exists():
            raise serializers.ValidationError('That username is taken.')
        return name

    def validate(self, attrs):
        if attrs.get('role') == User.ROLE_CREATOR and not attrs.get('category'):
            raise serializers.ValidationError(
                {'category': 'Pick videographer, photographer or drone pilot.'})
        person = User(**{k: attrs.get(k, '') for k in ('username', 'email', 'first_name', 'last_name')})
        try:
            validate_password(attrs['password'], person)
        except DjangoValidationError as e:
            raise serializers.ValidationError({'password': e.messages})
        return attrs

    def create(self, data):
        category = data.pop('category', None)
        default_avail = data.pop('default_availability', 'available')
        # Slow on purpose, so it's done before the database is locked for writing
        user = User(password=make_password(data.pop('password')), **data)
        try:
            with transaction.atomic():
                user.save()
                if user.is_creator:
                    CreatorProfile.objects.create(user=user, category=category,
                                                  default_availability=default_avail)
        except IntegrityError:
            raise serializers.ValidationError({'username': 'That username is taken.'})
        return user


class LoginSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150)
    password = serializers.CharField(max_length=128, trim_whitespace=False)


class PackageSerializer(CleanText, serializers.ModelSerializer):
    price = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=1)
    description = serializers.CharField(max_length=1000, required=False, allow_blank=True)
    duration_hours = serializers.IntegerField(min_value=1, max_value=720, required=False)

    class Meta:
        model = Package
        fields = ['id', 'name', 'price', 'description', 'deliverables', 'duration_hours']


class AvailabilityOverrideSerializer(serializers.ModelSerializer):
    class Meta:
        model = AvailabilityOverride
        fields = ['date', 'is_available']


class PortfolioLinkSerializer(CleanText, serializers.Serializer):
    label = serializers.CharField(max_length=50, allow_blank=True, default='')
    url = serializers.URLField(max_length=300)

    def validate_url(self, url):
        if not url.lower().startswith(('https://', 'http://')):
            raise serializers.ValidationError('Links must start with https://')
        return url


class CreatorProfileSerializer(CleanText, serializers.ModelSerializer):
    user = UserMiniSerializer(read_only=True)
    packages = PackageSerializer(many=True, read_only=True)
    bio = serializers.CharField(max_length=2000, required=False, allow_blank=True)
    portfolio_links = PortfolioLinkSerializer(many=True, required=False, max_length=10)
    post_count = serializers.SerializerMethodField()
    starting_price = serializers.SerializerMethodField()

    class Meta:
        model = CreatorProfile
        fields = ['id', 'user', 'category', 'headline', 'bio', 'location', 'cover',
                  'portfolio_links', 'default_availability', 'packages', 'post_count',
                  'starting_price']
        read_only_fields = ['id', 'user']

    def validate_cover(self, photo):
        return photo and prepare_photo(photo, 1600)

    def get_starting_price(self, obj):
        return min((p.price for p in obj.packages.all()), default=None)

    def get_post_count(self, obj):
        n = getattr(obj, 'n_posts', None)
        return obj.posts.count() if n is None else n

    def update(self, profile, data):
        if 'cover' in data and profile.cover:
            profile.cover.delete(save=False)
        return super().update(profile, data)


class CommentSerializer(CleanText, serializers.ModelSerializer):
    user = UserMiniSerializer(read_only=True)
    text = serializers.CharField(max_length=1000)

    class Meta:
        model = Comment
        fields = ['id', 'user', 'text', 'created_at']


class PostSerializer(CleanText, serializers.ModelSerializer):
    """A short text, one photo, or both."""

    body = serializers.CharField(max_length=280, required=False, allow_blank=True)
    creator = serializers.SerializerMethodField()
    like_count = serializers.IntegerField(source='n_likes', read_only=True, default=0)
    comment_count = serializers.IntegerField(source='n_comments', read_only=True, default=0)
    liked = serializers.BooleanField(source='is_liked', read_only=True, default=False)
    comments = serializers.SerializerMethodField()

    class Meta:
        model = Post
        fields = ['id', 'creator', 'title', 'body', 'link', 'image', 'location', 'created_at',
                  'like_count', 'comment_count', 'liked', 'comments']

    def validate_image(self, photo):
        return photo and prepare_photo(photo, 1600)

    def validate(self, attrs):
        if not self.instance and not any(attrs.get(k) for k in ('title', 'body', 'image')):
            raise serializers.ValidationError('Write something or add a photo.')
        return attrs

    def get_creator(self, obj):
        return {
            'id': obj.creator.id,
            'category': obj.creator.category,
            'user': UserMiniSerializer(obj.creator.user, context=self.context).data,
        }

    def get_comments(self, obj):
        """The latest ones, oldest first."""
        latest = reversed(getattr(obj, 'latest_comments', []))
        return CommentSerializer(latest, many=True, context=self.context).data


class BookingSerializer(CleanText, serializers.ModelSerializer):
    client = UserMiniSerializer(read_only=True)
    creator_name = serializers.SerializerMethodField()
    creator_user_id = serializers.IntegerField(source='creator.user.id', read_only=True)
    package_detail = serializers.SerializerMethodField()
    note = serializers.CharField(max_length=1000, required=False, allow_blank=True)

    class Meta:
        model = Booking
        fields = ['id', 'client', 'creator', 'creator_name', 'creator_user_id', 'package',
                  'package_detail', 'date', 'note', 'status', 'created_at']
        read_only_fields = ['status']

    def get_creator_name(self, obj):
        return obj.creator.user.get_full_name() or obj.creator.user.username

    def get_package_detail(self, obj):
        if obj.package_price is None:
            return None
        return {'name': obj.package_name, 'price': str(obj.package_price)}

    def validate_date(self, day):
        today = timezone.localdate()
        if not today <= day <= today + timedelta(days=730):
            raise serializers.ValidationError('Pick a date from today up to two years ahead.')
        return day

    def validate(self, attrs):
        creator = attrs['creator']
        pkg = attrs.get('package')
        if pkg and pkg.creator_id != creator.id:
            raise serializers.ValidationError({'package': "That package isn't offered by this creator."})
        if not creator.is_available_on(attrs['date']):
            raise serializers.ValidationError({'date': 'The creator is not available on that date.'})
        if creator.bookings.filter(date=attrs['date'], status='accepted').exists():
            raise serializers.ValidationError({'date': 'That date is already booked.'})
        return attrs


class MessageSerializer(CleanText, serializers.ModelSerializer):
    sender = UserMiniSerializer(read_only=True)
    text = serializers.CharField(max_length=2000)

    class Meta:
        model = Message
        fields = ['id', 'sender', 'recipient', 'text', 'created_at', 'read']
        read_only_fields = ['read']
