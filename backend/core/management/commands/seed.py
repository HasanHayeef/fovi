from datetime import date, timedelta

from django.core.management import call_command
from django.core.management.base import BaseCommand

from core.models import AvailabilityOverride, Comment, CreatorProfile, Like, Package, Post, User

DEMO_PASSWORD = 'demo1234'

CREATORS = [
    ('aarav', 'Aarav', 'Mehta', 'videographer', 'Wedding & brand films', 'Mumbai', 'available'),
    ('sara', 'Sara', 'Khan', 'photographer', 'Portraits, fashion & events', 'Bengaluru', 'available'),
    ('rohan', 'Rohan', 'Das', 'drone_pilot', 'Aerial cinematography, DGCA certified', 'Goa', 'unavailable'),
]


class Command(BaseCommand):
    help = f'Create demo creators, posts and an audience user (password: {DEMO_PASSWORD})'

    def handle(self, *args, **kw):
        audience, _ = User.objects.get_or_create(username='viewer', defaults={
            'first_name': 'Nina', 'last_name': 'Shah', 'role': 'audience'})
        audience.set_password(DEMO_PASSWORD); audience.save()

        today = date.today()
        for uname, first, last, cat, headline, loc, default in CREATORS:
            u, _ = User.objects.get_or_create(username=uname, defaults={
                'first_name': first, 'last_name': last, 'role': 'creator'})
            u.set_password(DEMO_PASSWORD); u.save()
            p, _ = CreatorProfile.objects.get_or_create(user=u, defaults={
                'category': cat, 'headline': headline, 'location': loc,
                'default_availability': default,
                'bio': f'Hi, I am {first}. {headline}. Based in {loc}, happy to travel.',
                'portfolio_links': [{'label': 'Instagram', 'url': f'https://instagram.com/{uname}'},
                                    {'label': 'YouTube', 'url': f'https://youtube.com/@{uname}'}]})
            if not p.packages.exists():
                Package.objects.create(creator=p, name='Basic', price=5000, duration_hours=2,
                                       deliverables='20 edited photos / 1 min reel', description='Quick shoot.')
                Package.objects.create(creator=p, name='Standard', price=15000, duration_hours=6,
                                       deliverables='Half-day coverage + highlights', description='Most popular.')
                Package.objects.create(creator=p, name='Premium', price=40000, duration_hours=12,
                                       deliverables='Full day, raw footage, 5 min film', description='Everything.')
            if not p.posts.exists():
                Post.objects.create(creator=p, title=f'{headline.split(",")[0]} shoot in {loc}',
                                    body=f'Just wrapped an amazing project in {loc}. Here is how we planned the shots, '
                                         'the gear we used and what I learned on the day.',
                                    link=f'https://youtube.com/@{uname}', location=loc)
                Post.objects.create(creator=p, title='Behind the scenes',
                                    body='A few notes on lighting and client communication from last weekend.',
                                    location=loc)
            # flip a few days away from the default so the calendar has variety
            for offset in (3, 4, 10):
                AvailabilityOverride.objects.get_or_create(
                    creator=p, date=today + timedelta(days=offset),
                    defaults={'is_available': default != 'available'})
        post = Post.objects.first()
        Like.objects.get_or_create(post=post, user=audience)
        if not post.comments.exists():
            Comment.objects.create(post=post, user=audience, text='Stunning work! Are you free in January?')
        call_command('sample_photos')
        self.stdout.write(self.style.SUCCESS(f'Seeded. Logins: viewer / aarav / sara / rohan, password {DEMO_PASSWORD}'))
