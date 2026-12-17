from django.urls import path

from . import deal_views

urlpatterns = [
    path("", deal_views.deals_collection, name="crm_deals"),
    path("<int:deal_id>/", deal_views.deal_update, name="crm_deal_update"),
    path("<int:deal_id>/notes/", deal_views.deal_note, name="crm_deal_note"),
]
