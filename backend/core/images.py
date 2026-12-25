from io import BytesIO
from threading import BoundedSemaphore
from uuid import uuid4

from django.core.files.base import ContentFile
from PIL import Image, ImageOps
from rest_framework.serializers import ValidationError

MAX_UPLOAD_MB = 15
# A tiny file can unpack into a gigantic picture. JPEGs can be shrunk while they're read, so more is fine.
MAX_MEGAPIXELS = {'JPEG': 120, 'PNG': 40, 'WEBP': 40}
one_at_a_time = BoundedSemaphore(2)  # unpacking photos is what uses the most memory


def prepare_photo(upload, longest_side):
    """Shrink an uploaded photo to a web-sized JPEG.

    Re-saving also turns phone photos the right way up and drops hidden data such as GPS location.
    """
    if upload.size > MAX_UPLOAD_MB * 1024 * 1024:
        raise ValidationError(f'That photo is over {MAX_UPLOAD_MB} MB. Pick a smaller one.')
    try:
        upload.seek(0)
        img = Image.open(upload, formats=['JPEG', 'PNG', 'WEBP'])
        if img.width * img.height > MAX_MEGAPIXELS.get(img.format, 40) * 1_000_000:
            raise ValidationError('That photo has too many pixels. Pick a smaller one.')
        with one_at_a_time:
            img.thumbnail((longest_side, longest_side))
            img = ImageOps.exif_transpose(img).convert('RGBA')
            flat = Image.new('RGB', img.size, 'white')
            flat.paste(img, mask=img.getchannel('A'))
            out = BytesIO()
            flat.save(out, 'JPEG', quality=85)
    except ValidationError:
        raise
    except Exception:  # a damaged file can fail in many ways, and none of them should crash the site
        raise ValidationError('That file could not be read as a photo. Use a JPG, PNG or WebP.')
    # A new name every time, so browsers never show an old photo from their cache
    return ContentFile(out.getvalue(), name=f'{uuid4().hex}.jpg')
