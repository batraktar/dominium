from django.urls import path

from . import crm_views

urlpatterns = [
    path("today/", crm_views.crm_today, name="crm_today"),
    path("stats/", crm_views.crm_stats, name="crm_stats"),
]
