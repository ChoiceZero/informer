import unittest

from release import plan


class Plan(unittest.TestCase):
    def test_version(self):
        for tags, channel, bump, version, previous in [
            ([], "stable", "patch", "0.1.0", ""),
            ([], "nightly", "patch", "0.1.0-nightly.1", ""),
            (["0.1.0"], "stable", "minor", "0.2.0", "0.1.0"),
            # Numbers, not text: 10 comes after 9.
            (["0.1.9", "0.1.10"], "stable", "patch", "0.1.11", "0.1.10"),
            (["0.1.0", "0.1.1-nightly.9", "0.1.1-nightly.10"], "nightly", "patch", "0.1.1-nightly.11", "0.1.1-nightly.10"),
            # A pending nightly of 0.2.0 leads to 0.2.0, never to a lower 0.1.1.
            (["0.1.0", "0.2.0-nightly.1"], "stable", "patch", "0.2.0", "0.1.0"),
        ]:
            with self.subTest(tags=tags, channel=channel, bump=bump):
                result = plan(tags, [], channel, bump)
                self.assertEqual((result["version"], result["tag"], result["previous"]), (version, version, previous))
                self.assertEqual(result["skip"], "false")

    def test_skip(self):
        self.assertEqual(plan(["0.1.0"], ["0.1.0"], "stable")["skip"], "true")
        self.assertEqual(plan(["0.1.0"], ["0.1.0"], "nightly")["skip"], "true")
        self.assertEqual(plan(["0.1.0"], ["0.1.0"], "stable", "minor")["skip"], "false")


if __name__ == "__main__":
    unittest.main()
