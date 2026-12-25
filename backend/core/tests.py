import shutil
import tempfile
from datetime import timedelta
from io import BytesIO

from django.core import mail
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.utils import timezone
from PIL import Image
from rest_framework.test import APITestCase

from .models import Booking, CreatorProfile, LoginToken, Message, Package, Post, RateEvent, User

MEDIA = tempfile.mkdtemp()


def photo(size=(3000, 2000), fmt='JPEG', **save):
    out = BytesIO()
    Image.new('RGB', size, 'orange').save(out, fmt, **save)
    return SimpleUploadedFile(f'p.{fmt.lower()}', out.getvalue())


@override_settings(MEDIA_ROOT=MEDIA)
class PhotoTests(APITestCase):
    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(MEDIA, ignore_errors=True)

    def setUp(self):
        self.user = User.objects.create_user('c', password='x', role='creator')
        CreatorProfile.objects.create(user=self.user, category='photographer')
        self.client.force_authenticate(self.user)

    def test_post_needs_text_or_photo(self):
        self.assertEqual(self.client.post('/api/posts/', {'body': '  '}).status_code, 400)
        self.assertEqual(self.client.post('/api/posts/', {'body': 'Hello'}).status_code, 201)
        self.assertEqual(self.client.post('/api/posts/', {'image': photo()}).status_code, 201)

    def test_text_is_capped_at_280(self):
        self.assertEqual(self.client.post('/api/posts/', {'body': 'a' * 280}).status_code, 201)
        self.assertEqual(self.client.post('/api/posts/', {'body': 'a' * 281}).status_code, 400)

    def test_photo_is_shrunk_and_location_data_removed(self):
        exif = Image.Exif()
        exif[0x0112] = 6  # taken sideways
        exif.get_ifd(0x8825)[1] = 'N'  # GPS
        r = self.client.post('/api/posts/', {'image': photo(exif=exif)})
        img = Image.open(Post.objects.get(id=r.data['id']).image)
        self.assertEqual(img.size, (1067, 1600))
        self.assertFalse(img.getexif())

    def test_only_photos_are_accepted(self):
        fake = lambda: SimpleUploadedFile('x.jpg', b'not a photo')
        self.assertEqual(self.client.post('/api/posts/', {'image': fake()}).status_code, 400)
        self.assertEqual(self.client.patch('/api/auth/me/', {'avatar': fake()}).status_code, 400)

    def test_profile_photo_can_be_replaced(self):
        seen = set()
        for fmt in ('JPEG', 'PNG', 'WEBP'):
            r = self.client.patch('/api/auth/me/', {'avatar': photo(fmt=fmt)})
            self.assertEqual(r.status_code, 200)
            self.assertIn('/media/avatars/', r.data['avatar'])
            seen.add(r.data['avatar'])
        self.assertEqual(len(seen), 3)

    def test_audience_cannot_post(self):
        self.client.force_authenticate(User.objects.create_user('v', password='x', role='audience'))
        self.assertEqual(self.client.post('/api/posts/', {'body': 'Hi'}).status_code, 403)

    def test_picture_bomb_is_refused(self):
        bomb = BytesIO()
        Image.new('1', (9000, 9000)).save(bomb, 'PNG')
        r = self.client.post('/api/posts/', {'image': SimpleUploadedFile('b.png', bomb.getvalue())})
        self.assertEqual(r.status_code, 400)


class SecurityTests(APITestCase):
    PASSWORD = 'Quiet-Lamp-42'

    def setUp(self):
        self.creator = User.objects.create_user('maker', password=self.PASSWORD, role='creator')
        self.profile = CreatorProfile.objects.create(user=self.creator, category='photographer')
        self.client_user = User.objects.create_user('client', password=self.PASSWORD)
        self.stranger = User.objects.create_user('stranger', password=self.PASSWORD)
        self.day = str(timezone.localdate() + timedelta(days=30))

    def as_(self, user):
        self.client.force_authenticate(user)
        return self.client

    def sign_in(self, password=PASSWORD, name='client', **extra):
        self.client.force_authenticate(None)
        return self.client.post('/api/auth/login/', {'username': name, 'password': password}, format='json', **extra)

    def book(self, user, **extra):
        return self.as_(user).post('/api/bookings/', {'creator': self.profile.id, 'date': self.day, **extra}, format='json')

    def test_guessing_is_stopped_even_with_the_right_password(self):
        for i in range(10):
            # Pretending to be another address doesn't help
            self.assertEqual(self.sign_in(f'wrong{i}', HTTP_X_FORWARDED_FOR=f'9.9.9.{i}').status_code, 400)
        self.assertEqual(self.sign_in().status_code, 429)
        self.assertEqual(self.sign_in(name='stranger').status_code, 200)  # others are unaffected

    def test_guessing_is_stopped_on_the_admin_page(self):
        User.objects.create_superuser('boss', password=self.PASSWORD)
        page = {'username': 'boss', 'password': 'wrong', 'next': '/admin/'}
        for _ in range(10):
            self.client.post('/admin/login/', page)
        self.assertEqual(self.client.post('/admin/login/', {**page, 'password': self.PASSWORD}).status_code, 200)
        RateEvent.objects.all().delete()
        self.assertEqual(self.client.post('/admin/login/', {**page, 'password': self.PASSWORD}).status_code, 302)

    def test_successful_sign_ins_are_not_counted(self):
        for _ in range(15):
            self.assertEqual(self.sign_in().status_code, 200)

    def test_logging_out_and_expiry_end_the_login(self):
        keys = [self.sign_in().data['token'] for _ in range(2)]
        self.assertFalse(LoginToken.objects.filter(digest__in=keys).exists())  # never stored readable
        me = lambda key: self.client.get('/api/auth/me/', HTTP_AUTHORIZATION=f'Token {key}').status_code
        self.client.post('/api/auth/logout/', HTTP_AUTHORIZATION=f'Token {keys[0]}')
        self.assertEqual([me(k) for k in keys], [401, 200])
        LoginToken.objects.update(created_at=timezone.now() - timedelta(days=31))
        self.assertEqual(me(keys[1]), 401)

    def test_sign_up_rules(self):
        self.client.force_authenticate(None)
        good = {'username': 'new_person', 'password': self.PASSWORD, 'role': 'audience'}
        for bad in ({'password': 'password'}, {'password': '12345678'}, {'username': 'MAKER'}, {'username': 'admin'},
                    {'username': 'm\u0430ker2'}, {'email': 'nope'}):
            self.assertEqual(self.client.post('/api/auth/register/', {**good, **bad}, format='json').status_code, 400, bad)
        r = self.client.post('/api/auth/register/', {**good, 'is_staff': True, 'is_superuser': True}, format='json')
        self.assertEqual(r.status_code, 201)
        self.assertFalse(User.objects.get(username='new_person').is_staff)

    def test_one_accepted_booking_per_day(self):
        ids = [self.book(u).data['id'] for u in (self.client_user, self.stranger)]
        self.assertEqual(self.book(self.client_user).status_code, 400)  # same request twice
        answers = [self.as_(self.creator).post(f'/api/bookings/{i}/status/', {'status': 'accepted'}).status_code for i in ids]
        self.assertEqual(answers, [200, 400])
        self.assertEqual(self.as_(self.stranger).get(f'/api/bookings/{ids[0]}/').status_code, 404)

    def test_agreed_price_cannot_change(self):
        pkg = Package.objects.create(creator=self.profile, name='Day', price=5000)
        i = self.book(self.client_user, package=pkg.id).data['id']
        self.as_(self.creator).patch(f'/api/packages/{pkg.id}/', {'price': 90000}, format='json')
        self.as_(self.creator).delete(f'/api/packages/{pkg.id}/')
        r = self.as_(self.client_user).get(f'/api/bookings/{i}/')
        self.assertEqual(r.data['package_detail'], {'name': 'Day', 'price': '5000.00'})

    def test_cancelled_bookings_stay_cancelled_and_past_dates_are_refused(self):
        i = self.book(self.client_user).data['id']
        self.as_(self.client_user).post(f'/api/bookings/{i}/status/', {'status': 'cancelled'})
        self.assertEqual(self.as_(self.creator).post(f'/api/bookings/{i}/status/', {'status': 'accepted'}).status_code, 400)
        self.day = '2001-01-01'
        self.assertEqual(self.book(self.client_user).status_code, 400)

    def test_creator_can_cancel_an_accepted_booking_and_free_the_day(self):
        answer = lambda i, s: self.as_(self.creator).post(f'/api/bookings/{i}/status/', {'status': s}).status_code
        i = self.book(self.client_user).data['id']
        self.assertEqual([answer(i, s) for s in ('cancelled', 'accepted', 'cancelled', 'accepted')], [400, 200, 200, 400])
        self.assertEqual(self.book(self.stranger).status_code, 201)
        late = Booking.objects.create(client=self.stranger, creator=self.profile, date='2001-01-01')
        self.assertEqual(answer(late.id, 'accepted'), 400)

    def test_strangers_cannot_look_up_or_message_private_people(self):
        write = lambda who, to: self.as_(who).post('/api/messages/', {'recipient': to.id, 'text': 'Hi'}).status_code
        self.assertEqual(self.as_(self.stranger).get(f'/api/users/{self.client_user.id}/').status_code, 404)
        self.assertEqual(write(self.stranger, self.client_user), 403)
        self.assertEqual(write(self.creator, self.client_user), 403)
        self.assertEqual(write(self.client_user, self.creator), 201)
        self.assertEqual(write(self.creator, self.client_user), 201)  # replying is fine
        chats = self.as_(self.creator).get('/api/messages/conversations/').data
        self.assertEqual([(c['user']['username'], c['unread']) for c in chats], [('client', 1)])
        self.assertEqual(len(self.client.get(f'/api/messages/?with={self.client_user.id}').data), 2)
        self.assertFalse(Message.objects.filter(recipient=self.creator, read=False).exists())

    def test_dangerous_links_are_refused(self):
        save = lambda links: self.as_(self.creator).patch('/api/creators/me/', {'portfolio_links': links}, format='json').status_code
        self.assertEqual(save([{'label': 'Me', 'url': 'https://example.com'}]), 200)
        for bad in ([{'label': 'x', 'url': 'javascript:alert(1)'}], 'boom', [None], [{'url': 'https://a.co'}] * 11):
            self.assertEqual(save(bad), 400, bad)

    def test_nonsense_is_refused_without_crashing(self):
        self.as_(self.creator)
        for url in ('creators/?available_on=x', f'creators/{self.profile.id}/calendar/?month=2026-99', 'posts/?creator=x',
                    'posts/?offset=-1', 'messages/?with=x'):
            self.assertEqual(self.client.get(f'/api/{url}').status_code, 400, url)
        for body in ([1], {'dates': 5, 'is_available': True}, {'dates': ['x'], 'is_available': True}, {'dates': [self.day] * 63, 'is_available': True}):
            self.assertEqual(self.client.post('/api/availability/', body, format='json').status_code, 400, body)
        r = self.client.post('/api/availability/', '[' * 60000, content_type='application/json')
        self.assertEqual(r.status_code, 400)
        r = self.client.patch('/api/creators/me/', {'bio': 'a' * 70000}, format='json')
        self.assertEqual(r.status_code, 413)

    def test_free_date_filter_and_feed_pages(self):
        found = lambda: len(self.client.get(f'/api/creators/?available_on={self.day}').data)
        self.as_(self.creator)
        self.assertEqual(found(), 1)
        self.client.post('/api/availability/', {'dates': [self.day], 'is_available': False}, format='json')
        self.assertEqual(found(), 0)
        for i in range(25):
            Post.objects.create(creator=self.profile, body=str(i))
        pages = [self.client.get(f'/api/posts/?offset={o}').data for o in (0, 20)]
        self.assertEqual([len(p) for p in pages], [20, 5])

    def test_spam_is_slowed_down(self):
        post = Post.objects.create(creator=self.profile, body='x')
        self.as_(self.stranger)
        codes = [self.client.post(f'/api/posts/{post.id}/comment/', {'text': 'spam'}).status_code for _ in range(22)]
        self.assertEqual((codes.count(201), codes.count(429)), (20, 2))
        r = self.client.get(f'/api/posts/{post.id}/')
        self.assertEqual((r.data['comment_count'], r.data['liked']), (20, False))


@override_settings(EMAIL_IN_BACKGROUND=False)
class PasswordTests(APITestCase):
    OLD, NEW = 'Quiet-Lamp-42', 'Brave-Kite-77'

    def setUp(self):
        self.user = User.objects.create_user('maker', email='maker@example.com', password=self.OLD)
        self.device = self.sign_in(self.OLD).data['token']

    def post(self, path, token=None, **data):
        extra = {'HTTP_AUTHORIZATION': f'Token {token}'} if token else {}
        return self.client.post(f'/api/auth/{path}/', data, format='json', **extra)

    def sign_in(self, password):
        return self.post('login', username='maker', password=password)

    def ask(self, account='maker'):
        mail.outbox.clear()
        self.assertEqual(self.post('forgot-password', account=account).data, {'ok': True})
        return mail.outbox[0].body.split('#')[1].split()[0] if mail.outbox else None

    def me(self, token):
        return self.client.get('/api/auth/me/', HTTP_AUTHORIZATION=f'Token {token}').status_code

    def test_reset_works_once_and_logs_out_every_device(self):
        for account in ('maker', 'MAKER@example.com'):
            key = self.ask(account)
        self.assertEqual(mail.outbox[0].to, ['maker@example.com'])
        r = self.post('reset-password', key=key, new_password=self.NEW)
        self.assertEqual((r.status_code, self.me(r.data['token']), self.me(self.device)), (200, 200, 401))
        self.assertEqual(self.post('reset-password', key=key, new_password=self.OLD).status_code, 400)
        self.assertEqual([self.sign_in(p).status_code for p in (self.OLD, self.NEW)], [400, 200])

    def test_bad_expired_and_borrowed_links_fail(self):
        key = self.ask()
        other = User.objects.create_user('other', email='o@example.com', password=self.OLD)
        theirs = self.ask('other')
        for bad in ('', 'x', '.', 'zzz.zzz', key[:-1], theirs.split('.')[0] + '.' + key.split('.')[1]):
            self.assertEqual(self.post('reset-password', key=bad, new_password=self.NEW).status_code, 400, bad)
        self.assertEqual(self.post('reset-password', key=key, new_password='password').status_code, 400)
        with override_settings(PASSWORD_RESET_TIMEOUT=-1):
            self.assertEqual(self.post('reset-password', key=key, new_password=self.NEW).status_code, 400)
        other.refresh_from_db()
        self.assertTrue(other.check_password(self.OLD))

    def test_asking_reveals_nothing_and_cannot_flood_an_inbox(self):
        self.assertIsNone(self.ask('nobody'))
        sent = [bool(self.ask()) for _ in range(5)]
        self.assertEqual(sent, [True] * 3 + [False] * 2)

    def test_link_ignores_a_faked_site_address(self):
        self.client.post('/api/auth/forgot-password/', {'account': 'maker'}, format='json', HTTP_X_FORWARDED_HOST='evil.example')
        self.assertIn('http://localhost:5173/reset-password#', mail.outbox[0].body)

    def test_changing_the_password_needs_the_old_one(self):
        other_device = self.sign_in(self.OLD).data['token']
        change = lambda old, new: self.post('password', self.device, current_password=old, new_password=new)
        self.assertEqual(self.post('password', current_password=self.OLD, new_password=self.NEW).status_code, 401)
        self.assertEqual(change('wrong', self.NEW).status_code, 400)
        self.assertEqual(change(self.OLD, 'maker123').status_code, 400)
        r = change(self.OLD, self.NEW)
        self.assertEqual((r.status_code, self.me(r.data['token']), self.me(other_device)), (200, 200, 401))
        self.assertIn('password was changed', mail.outbox[-1].subject)

    def test_a_stolen_login_cannot_take_over_the_account(self):
        steal = lambda pw: self.post('email', self.device, email='thief@example.com', current_password=pw).status_code
        self.client.patch('/api/auth/me/', {'email': 'thief@example.com'}, format='json', HTTP_AUTHORIZATION=f'Token {self.device}')
        self.assertEqual([steal(f'guess{i}') for i in range(12)], [400] * 10 + [429] * 2)
        self.user.refresh_from_db()
        self.assertEqual(self.user.email, 'maker@example.com')

    def test_changing_email_warns_the_old_address_and_kills_old_links(self):
        key = self.ask()
        r = self.post('email', self.device, email='new@example.com', current_password=self.OLD)
        self.assertEqual((r.status_code, r.data['email'], mail.outbox[-1].to), (200, 'new@example.com', ['maker@example.com']))
        self.assertEqual(self.post('reset-password', key=key, new_password=self.NEW).status_code, 400)

    def test_reset_ends_a_lockout(self):
        for _ in range(11):
            self.sign_in('wrong')
        self.assertEqual(self.sign_in(self.OLD).status_code, 429)
        self.post('reset-password', key=self.ask(), new_password=self.NEW)
        self.assertEqual(self.sign_in(self.NEW).status_code, 200)

    @override_settings(EMAIL_READY=False)
    def test_without_an_email_service_it_says_so(self):
        self.assertEqual(self.post('forgot-password', account='maker').status_code, 503)
