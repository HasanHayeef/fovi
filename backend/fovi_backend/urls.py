from django.conf import settings
from django.contrib import admin
from django.urls import include, path, re_path
from django.views.static import serve

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/', include('core.urls')),
    # Every file in here was re-saved by core/images.py. On a busy site, let the web server send these instead.
    re_path(r'^media/(?P<path>(avatars|covers|posts)/[\w.-]+)$', serve, {'document_root': settings.MEDIA_ROOT}),
]
