import json
import re

from django.template import Context, Template
from django.test import SimpleTestCase

from house.templatetags.carpaty_assets import asset_version


class CarpatyAssetsTests(SimpleTestCase):
    def test_vstatic_adds_content_version(self):
        out = Template("{% load carpaty_assets %}{% vstatic 'carpaty/css/base.css' %}").render(Context())
        self.assertEqual(out, f"/static/carpaty/css/base.css?v={asset_version()}")
        self.assertRegex(asset_version(), r"^[0-9a-f]{10}$")

    def test_importmap_versions_every_module_with_nonce(self):
        class Req:
            csp_nonce = "abc"
        out = Template("{% load carpaty_assets %}{% carpaty_importmap %}").render(Context({"request": Req()}))
        self.assertTrue(out.startswith('<script nonce="abc" type="importmap">'))
        imports = json.loads(re.search(r">(.*)</script>", out).group(1))["imports"]
        self.assertIn("/static/carpaty/js/kinetic.js", imports)
        self.assertIn("/static/carpaty/js/relief/mount.js", imports)
        self.assertTrue(all(v == f"{k}?v={asset_version()}" for k, v in imports.items()))
