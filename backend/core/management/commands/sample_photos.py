from pathlib import Path

from django.core.files import File
from django.core.management.base import BaseCommand

from core.models import Post, User

PHOTOS = Path(__file__).resolve().parents[2] / 'sample_photos'
CC = 'CC BY-SA 4.0, Wikimedia Commons'

# demo user: profile photo, then for each of their two demo posts: photo and credit line
DEMO = {
    'aarav': ('avatar-film-camera.jpg', [('wedding.jpg', ''), ('stage.jpg', f'Sample photo: Virtual-Pano, {CC}')]),
    'sara': ('avatar-lens.jpg', [('tailor.jpg', f'Sample photo: Gurdeepdali, {CC}'), ('gear.jpg', '')]),
    'rohan': ('avatar-drone.jpg', [('beach.jpg', f'Sample photo: Amdadphoto, {CC}'),
                                   ('coast.jpg', f'Sample photo: YikyuenG, {CC}')]),
}


class Command(BaseCommand):
    help = "Add sample photos to the demo creators. Never replaces a photo that is already there."

    def handle(self, *args, **kw):
        for username, (avatar, photos) in DEMO.items():
            user = User.objects.filter(username=username).first()
            if not user:
                continue
            if not user.avatar:
                with open(PHOTOS / avatar, 'rb') as f:
                    user.avatar.save(avatar, File(f))
            posts = Post.objects.filter(creator__user=user).order_by('id')[:2]
            for post, (name, credit) in zip(posts, photos):
                if post.image:
                    continue
                if credit:
                    post.body = f'{post.body}\n\n{credit}'
                with open(PHOTOS / name, 'rb') as f:
                    post.image.save(name, File(f))
        self.stdout.write(self.style.SUCCESS('Sample photos added.'))
