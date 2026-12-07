from django.urls import path

from . import views

urlpatterns = [
    path("", views.leads_collection, name="crm_leads"),
    path("<int:lead_id>/", views.lead_update, name="crm_lead_update"),
    path("<int:lead_id>/notes/", views.lead_note, name="crm_lead_note"),
]
