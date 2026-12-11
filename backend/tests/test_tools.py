import json
import unittest

from pydantic import ValidationError

from app.ai.numbers import build_pool, unsupported_figures
from app.ai.tools import TOOLS, PlanArgs
from app.data.lookups import unmet_need


class ToolTest(unittest.TestCase):
    def test_targets_off_the_planner_grid_are_rejected(self):
        with self.assertRaises(ValidationError):
            PlanArgs(comuna=9, target_share=0.93)

    def test_unmet_ranking_puts_the_largest_number_of_people_first(self):
        rows = unmet_need()["comunas"]
        self.assertEqual(rows[0]["rank_by_people"], 1)
        self.assertEqual(rows[0]["unmet_people"], max(row["unmet_people"] for row in rows))

    def test_plan_site_count_matches_the_listed_sites(self):
        result = TOOLS["plan_new_sites"].run({"comuna": 9, "target_share": 0.9})
        self.assertEqual(result["new_sites_needed"], len(result["sites"]))
        self.assertEqual(result["status"], "optimal")

    def test_method_steps_use_only_figures_the_result_contains(self):
        cases = [
            ("plan_new_sites", {"comuna": 1, "target_share": 0.9}),
            ("get_unmet_need", {}),
            ("get_comuna_profile", {"comuna": 1}),
            ("get_tree_deficit", {"comuna": 9}),
        ]
        for name, arguments in cases:
            with self.subTest(tool=name):
                result = TOOLS[name].run(arguments)
                pool = build_pool(json.dumps(result))
                for language in ("es", "en"):
                    steps = result["method_steps"][language] + result.get("formulas", {}).get(language, [])
                    self.assertTrue(result["method_steps"][language])
                    self.assertEqual(unsupported_figures("\n".join(steps), pool), [])


if __name__ == "__main__":
    unittest.main()
