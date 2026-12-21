from django.apps import AppConfig


class CrmConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "crm"
    verbose_name = "Заявки (своя CRM)"

    def ready(self):
        from . import history  # noqa: F401  (signals that fill the object feed)
