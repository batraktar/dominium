from django.urls import path

from . import views

urlpatterns = [
    path("<int:property_id>/", views.property_channel, name="channel_property"),
]
