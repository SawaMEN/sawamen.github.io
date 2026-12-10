import unittest
from scripts.build import is_public_project, visible_project

class CatalogPolicy(unittest.TestCase):
    def test_allowed(self):
        for owner, name, fork in [("SawaMEN", "hiddify-app", True), ("SawaMEN", "3x-ui", False), ("RedGreenBOX", "VK-Patch", False), ("RedGreenBOX", "band-screen", False)]:
            self.assertTrue(visible_project(owner, name, fork, False))

    def test_hidden(self):
        for owner, name, fork, archived in [("SawaMEN", "zapret", True, False), ("RedGreenBOX", "other-fork", True, False), ("SawaMEN", "MBpostel", False, False), ("SawaMEN", "MBpostel_updater", False, False), ("SawaMEN", "test001", False, False), ("RedGreenBOX", "archive", False, True), ("other", "repo", False, False), ("SawaMEN", "sawamen.github.io", False, False)]:
            self.assertFalse(visible_project(owner, name, fork, archived))

    def test_private(self):
        repo = {"owner": {"login": "RedGreenBOX"}, "name": "secret", "private": True, "visibility": "private", "fork": False, "archived": False}
        self.assertFalse(is_public_project(repo))

if __name__ == "__main__":
    unittest.main()
