from django.http import JsonResponse

from .images import MAX_UPLOAD_MB

MAX_FORM = (MAX_UPLOAD_MB + 1) * 1024 * 1024
MAX_OTHER = 64 * 1024


class BodySizeLimit:
    """Turns away oversized requests before any of their content is used."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        try:
            size = int(request.META.get('CONTENT_LENGTH') or 0)
        except ValueError:
            size = 0
        is_form = request.META.get('CONTENT_TYPE', '').lower().startswith('multipart/form-data')
        if size > (MAX_FORM if is_form else MAX_OTHER):
            # Throw the content away in small pieces, so the browser gets to hear why instead of being cut off
            left = size if size <= 2 * MAX_FORM else 0
            while left > 0 and (piece := request.read(min(left, 65536))):
                left -= len(piece)
            text = f'That photo is over {MAX_UPLOAD_MB} MB. Pick a smaller one.' if is_form else 'That is too long.'
            return JsonResponse({'detail': text}, status=413)
        return self.get_response(request)
