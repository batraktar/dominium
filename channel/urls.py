from django.urls import path

from . import views, views_factory

urlpatterns = [
    path("", views_factory.factory, name="channel_factory"),
    path("next/", views_factory.publish_next, name="channel_publish_next"),
    path("<int:property_id>/", views.property_channel, name="channel_property"),
]
