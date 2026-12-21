from django.urls import path

from . import crm_views, people_views

urlpatterns = [
    path("today/", crm_views.crm_today, name="crm_today"),
    path("objects/", crm_views.crm_objects, name="crm_objects"),
    path("objects/<int:object_id>/card/", people_views.object_card_view, name="crm_object_card"),
    path("objects/<int:object_id>/people/", people_views.object_people, name="crm_object_people"),
    path("objects/<int:object_id>/people/<int:link_id>/", people_views.object_people, name="crm_object_person"),
    path("objects/<int:object_id>/notes/", people_views.object_note, name="crm_object_note"),
    path("people/", people_views.people_collection, name="crm_people"),
    path("people/<int:person_id>/", people_views.person_detail, name="crm_person"),
    path("stats/", crm_views.crm_stats, name="crm_stats"),
]
