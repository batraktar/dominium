"""Microsoft Clarity: only with a project id, never for staff, CSP opened only for its hosts."""
from django.contrib.auth import get_user_model
from django.test import RequestFactory, SimpleTestCase, TestCase, override_settings

from dominium_backend.clarity import clarity_project
from dominium_backend.settings import base


class ClarityContextTests(TestCase):
    def setUp(self):
        self.request = RequestFactory().get("/")

    @override_settings(CLARITY_PROJECT_ID="ztid3yqidz")
    def test_visitor_gets_the_id(self):
        from django.contrib.auth.models import AnonymousUser
        self.request.user = AnonymousUser()
        self.assertEqual(clarity_project(self.request), {"clarity_project": "ztid3yqidz"})

    @override_settings(CLARITY_PROJECT_ID="ztid3yqidz")
    def test_staff_never_recorded(self):
        self.request.user = get_user_model()(username="m", is_staff=True)
        self.assertEqual(clarity_project(self.request), {"clarity_project": ""})

    @override_settings(CLARITY_PROJECT_ID='x"><script>')
    def test_strange_id_is_ignored(self):
        from django.contrib.auth.models import AnonymousUser
        self.request.user = AnonymousUser()
        self.assertEqual(clarity_project(self.request), {"clarity_project": ""})

    @override_settings(CLARITY_PROJECT_ID="ztid3yqidz")
    def test_public_page_carries_the_id_and_script(self):
        page = self.client.get("/cookies/").content.decode()
        self.assertIn('data-clarity="ztid3yqidz"', page)
        self.assertIn("carpaty/js/clarity.js", page)
        self.assertIn("Microsoft Clarity", page)

    @override_settings(CLARITY_PROJECT_ID="")
    def test_no_id_no_script(self):
        page = self.client.get("/cookies/").content.decode()
        self.assertNotIn("data-clarity=", page)
        self.assertNotIn("js/clarity.js?v=", page.split("</head>")[1])


class ClarityCspTests(SimpleTestCase):
    def test_csp_adds_only_clarity_hosts(self):
        policy = base._append_csp_values(base.DEFAULT_CONTENT_SECURITY_POLICY, "connect-src", base.CLARITY_CSP["connect-src"])
        self.assertIn("https://*.clarity.ms", policy)
        self.assertNotIn("https://*.clarity.ms", base.DEFAULT_CONTENT_SECURITY_POLICY)
