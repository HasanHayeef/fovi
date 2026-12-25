from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from .models import (AvailabilityOverride, Booking, Comment, CreatorProfile,
                     Like, Message, Package, Post, User)


@admin.register(User)
class FoviUserAdmin(UserAdmin):
    fieldsets = UserAdmin.fieldsets + (('Fovi', {'fields': ('role', 'avatar')}),)
    list_display = ['username', 'email', 'role', 'is_staff']


for model in [CreatorProfile, AvailabilityOverride, Package, Post, Like, Comment, Booking, Message]:
    admin.site.register(model)
