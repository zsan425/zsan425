"""Exercise the profile pin policy without contacting GitHub."""

import io
import json
import unittest
from contextlib import redirect_stdout
from unittest.mock import patch

import pin_manager


class PinPolicyTests(unittest.TestCase):
    def scan(self, stars, *, approved=(), pinned=()):
        policy = {
            "min_stars": 1000,
            "max_pinned": 6,
            "require_merged_pull_request": True,
            "approved_repositories": set(approved),
        }
        pins = [{"nameWithOwner": name} for name in pinned]

        def repository(path, token):
            name = path.removeprefix("/repos/")
            return {"full_name": name, "node_id": name, "stargazers_count": stars[name]}

        with (
            patch.object(pin_manager, "profile_pins", return_value=(pins, True)),
            patch.object(pin_manager, "pull_request_repositories", return_value=set(stars)),
            patch.object(pin_manager, "rest", side_effect=repository),
            redirect_stdout(io.StringIO()) as output,
        ):
            code = pin_manager.run("owner", "", policy)
        return code, json.loads(output.getvalue())

    def test_strict_star_threshold_and_manual_exception(self):
        code, report = self.scan(
            {"org/at-limit": 1000, "org/above": 1001, "org/approved": 3},
            approved=["org/approved"],
        )
        self.assertEqual(code, 0)
        self.assertEqual(report["eligible"], [
            {"repository": "org/above", "stars": 1001, "manual": False},
            {"repository": "org/approved", "stars": 3, "manual": True},
        ])

    def test_no_merged_pr_means_no_candidates(self):
        code, report = self.scan({}, approved=["org/approved"])
        self.assertEqual(code, 0)
        self.assertEqual(report["status"], "no_action")

    def test_only_new_candidates_count_toward_available_slots(self):
        stars = {f"org/repo{i}": 1500 for i in range(6)}
        pinned = ["Org/Repo0"]
        code, report = self.scan(stars, pinned=pinned)
        self.assertEqual(code, 0)
        self.assertEqual(report["status"], "candidates_ready")
        self.assertEqual(len(report["eligible"]), 5)

        stars["org/extra"] = 2000
        code, report = self.scan(stars, pinned=pinned)
        self.assertEqual(code, 2)
        self.assertEqual(report["status"], "manual_selection_required")
        self.assertEqual(report["available_slots"], 5)
        self.assertEqual(len(report["eligible"]), 6)
