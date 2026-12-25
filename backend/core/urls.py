from django.urls import include, path
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.register('creators', views.CreatorViewSet, basename='creator')
router.register('packages', views.PackageViewSet, basename='package')
router.register('posts', views.PostViewSet, basename='post')
router.register('bookings', views.BookingViewSet, basename='booking')

urlpatterns = [
    path('auth/register/', views.register),
    path('auth/login/', views.login),
    path('auth/logout/', views.logout),
    path('auth/password/', views.change_password),
    path('auth/email/', views.change_email),
    path('auth/forgot-password/', views.forgot_password),
    path('auth/reset-password/', views.reset_password),
    path('auth/me/', views.me),
    path('availability/', views.set_availability),
    path('availability/default/', views.set_default_availability),
    path('messages/conversations/', views.conversations),
    path('messages/', views.MessageListCreate.as_view()),
    path('users/<int:pk>/', views.user_detail),
    path('', include(router.urls)),
]
