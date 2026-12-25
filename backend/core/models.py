from django.contrib.auth.models import AbstractUser, UserManager
from django.db import models
from django.db.models import Q
from django.db.models.functions import Lower


class FoviUserManager(UserManager):
    def get_by_natural_key(self, username):
        return self.get(username__iexact=username)  # Sara and sara are the same person


class User(AbstractUser):
    """Every account is either a Creator (can post) or Audience (can browse, like, comment, hire)."""

    ROLE_CREATOR = 'creator'
    ROLE_AUDIENCE = 'audience'
    ROLE_CHOICES = [(ROLE_CREATOR, 'Creator'), (ROLE_AUDIENCE, 'Audience')]

    role = models.CharField(max_length=10, choices=ROLE_CHOICES, default=ROLE_AUDIENCE)
    avatar = models.ImageField(upload_to='avatars/', blank=True, null=True)

    objects = FoviUserManager()

    class Meta(AbstractUser.Meta):
        constraints = [models.UniqueConstraint(Lower('username'), name='username_unique_any_case')]

    @property
    def is_creator(self):
        return self.role == self.ROLE_CREATOR


class CreatorProfile(models.Model):
    CATEGORY_CHOICES = [
        ('videographer', 'Videographer'),
        ('photographer', 'Photographer'),
        ('drone_pilot', 'Drone Pilot'),
    ]
    DEFAULT_AVAIL_CHOICES = [('available', 'Available all days'), ('unavailable', 'Unavailable all days')]

    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='creator_profile')
    category = models.CharField(max_length=20, choices=CATEGORY_CHOICES)
    headline = models.CharField(max_length=150, blank=True)
    bio = models.TextField(blank=True)
    location = models.CharField(max_length=100, blank=True)
    cover = models.ImageField(upload_to='covers/', blank=True, null=True)
    portfolio_links = models.JSONField(default=list, blank=True)  # [{"label": "...", "url": "..."}]
    default_availability = models.CharField(max_length=12, choices=DEFAULT_AVAIL_CHOICES, default='available')

    def __str__(self):
        return f'{self.user.username} ({self.category})'

    def is_available_on(self, day):
        override = self.availability_overrides.filter(date=day).first()
        if override:
            return override.is_available
        return self.default_availability == 'available'


class AvailabilityOverride(models.Model):
    """A single date where the creator differs from their default (available/unavailable)."""

    creator = models.ForeignKey(CreatorProfile, on_delete=models.CASCADE, related_name='availability_overrides')
    date = models.DateField()
    is_available = models.BooleanField()

    class Meta:
        unique_together = ('creator', 'date')
        ordering = ['date']


class Package(models.Model):
    creator = models.ForeignKey(CreatorProfile, on_delete=models.CASCADE, related_name='packages')
    name = models.CharField(max_length=100)
    price = models.DecimalField(max_digits=10, decimal_places=2)
    description = models.TextField(blank=True)
    deliverables = models.CharField(max_length=255, blank=True)
    duration_hours = models.PositiveIntegerField(default=1)

    class Meta:
        ordering = ['price']


class Post(models.Model):
    creator = models.ForeignKey(CreatorProfile, on_delete=models.CASCADE, related_name='posts')
    title = models.CharField(max_length=200, blank=True)
    body = models.TextField(blank=True)
    link = models.URLField(blank=True)
    image = models.ImageField(upload_to='posts/', blank=True, null=True)
    location = models.CharField(max_length=100, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [models.Index(fields=['-created_at', '-id'], name='post_newest_first')]


class Like(models.Model):
    post = models.ForeignKey(Post, on_delete=models.CASCADE, related_name='likes')
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='likes')

    class Meta:
        unique_together = ('post', 'user')


class Comment(models.Model):
    post = models.ForeignKey(Post, on_delete=models.CASCADE, related_name='comments')
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='comments')
    text = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['created_at']


class Booking(models.Model):
    STATUS_CHOICES = [
        ('pending', 'Pending'),
        ('accepted', 'Accepted'),
        ('declined', 'Declined'),
        ('cancelled', 'Cancelled'),
    ]
    client = models.ForeignKey(User, on_delete=models.CASCADE, related_name='bookings')
    creator = models.ForeignKey(CreatorProfile, on_delete=models.CASCADE, related_name='bookings')
    package = models.ForeignKey(Package, on_delete=models.SET_NULL, null=True, blank=True)
    # What was agreed. Changing or deleting the package later doesn't change it.
    package_name = models.CharField(max_length=100, blank=True)
    package_price = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    date = models.DateField()
    note = models.TextField(blank=True)
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default='pending')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']
        constraints = [
            models.UniqueConstraint(fields=['creator', 'date'], condition=Q(status='accepted'),
                                    name='one_accepted_booking_per_day'),
            models.UniqueConstraint(fields=['client', 'creator', 'date'], condition=Q(status__in=['pending', 'accepted']),
                                    name='one_open_booking_per_client_per_day'),
        ]


class Message(models.Model):
    sender = models.ForeignKey(User, on_delete=models.CASCADE, related_name='sent_messages')
    recipient = models.ForeignKey(User, on_delete=models.CASCADE, related_name='received_messages')
    text = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)
    read = models.BooleanField(default=False)

    class Meta:
        ordering = ['created_at']


class LoginToken(models.Model):
    """One signed-in device. Holds a fingerprint of the key, never the key itself."""

    digest = models.CharField(max_length=64, unique=True)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='login_tokens')
    created_at = models.DateTimeField(auto_now_add=True)


class RateEvent(models.Model):
    """One counted action, for limits.py. Deleted after a day."""

    key = models.CharField(max_length=64)
    at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        indexes = [models.Index(fields=['key', 'at'])]
