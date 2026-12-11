import itertools
import unittest

import numpy as np

from analysis.planner import min_new_sites, served

RADIUS = 500


def brute_force_minimum(demand, weights, existing, candidates, target):
    total = weights.sum()
    for size in range(len(candidates) + 1):
        for subset in itertools.combinations(range(len(candidates)), size):
            sites = candidates[list(subset)].reshape(-1, 2)
            covered = served(demand, np.vstack([existing, sites]), RADIUS)
            if weights[covered].sum() >= target * total - 1e-9:
                return size
    return None


class MinNewSitesTest(unittest.TestCase):
    def test_existing_facilities_that_already_meet_the_target_need_no_sites(self):
        demand = np.array([[0.0, 0.0], [100.0, 0.0]])
        result = min_new_sites(demand, [1.0, 1.0], [[0.0, 0.0]], [[5000.0, 5000.0]], 0.5)
        self.assertEqual((result["status"], result["sites"]), ("already_met", []))

    def test_a_target_no_candidate_can_reach_is_reported_as_unreachable(self):
        demand = np.array([[0.0, 0.0], [5000.0, 0.0]])
        result = min_new_sites(demand, [1.0, 1.0], [], [[0.0, 0.0]], 0.9)
        self.assertEqual(result["status"], "unreachable")
        self.assertAlmostEqual(result["max_share"], 0.5)

    def test_weights_not_head_counts_decide_which_site_is_needed(self):
        # One heavy point (weight 90) near site A; ten light points (weight 1 each) near site B.
        demand = np.array([[0.0, 0.0]] + [[10_000.0 + i, 0.0] for i in range(10)])
        weights = np.array([90.0] + [1.0] * 10)
        candidates = [[0.0, 0.0], [10_000.0, 0.0]]
        result = min_new_sites(demand, weights, [], candidates, 0.9)
        self.assertEqual(result["sites"], [0])

    def test_minimum_matches_brute_force_on_random_instances(self):
        rng = np.random.default_rng(7)
        for _ in range(25):
            demand = rng.uniform(0, 3000, size=(40, 2))
            weights = rng.uniform(1, 20, size=40)
            existing = rng.uniform(0, 3000, size=(rng.integers(0, 3), 2))
            candidates = rng.uniform(0, 3000, size=(6, 2))
            for target in (0.5, 0.8, 0.95):
                expected = brute_force_minimum(demand, weights, existing, candidates, target)
                result = min_new_sites(demand, weights, existing, candidates, target)
                if expected is None:
                    self.assertEqual(result["status"], "unreachable")
                else:
                    self.assertEqual(len(result["sites"]), expected)
                    self.assertGreaterEqual(result["achieved_share"], target - 1e-6)


    def test_site_steps_add_up_to_the_gain_in_served_people(self):
        rng = np.random.default_rng(3)
        demand = rng.uniform(0, 3000, size=(60, 2))
        weights = rng.uniform(1, 20, size=60)
        existing = rng.uniform(0, 3000, size=(2, 2))
        candidates = rng.uniform(0, 3000, size=(8, 2))
        result = min_new_sites(demand, weights, existing, candidates, 0.5)
        self.assertEqual(result["status"], "optimal")
        gained = sum(step["people_newly_served"] for step in result["steps"])
        self.assertAlmostEqual(result["baseline"] + gained, result["served"], places=6)
        self.assertEqual([step["candidate"] for step in result["steps"]], result["sites"])


if __name__ == "__main__":
    unittest.main()
