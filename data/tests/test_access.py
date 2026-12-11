import math
import unittest

from shapely.geometry import Point, box

from analysis.access import served_shares, wide


class ServedSharesTest(unittest.TestCase):
    def test_fully_covered_radio_is_fully_served(self):
        radios = {"a": box(0, 0, 100, 100)}
        self.assertEqual(served_shares(radios, [Point(50, 50)])["a"], 1.0)

    def test_radio_far_from_every_facility_is_unserved(self):
        radios = {"a": box(0, 0, 100, 100)}
        self.assertEqual(served_shares(radios, [Point(5000, 5000)])["a"], 0.0)

    def test_half_disc_inside_a_square_gives_its_exact_share(self):
        # A facility on the left edge of a 1 km square covers a half disc of radius 500 m.
        radios = {"a": box(0, 0, 1000, 1000)}
        share = served_shares(radios, [Point(0, 500)])["a"]
        self.assertAlmostEqual(share, (math.pi * 500**2 / 2) / 1_000_000, delta=0.002)

    def test_identical_facilities_are_not_double_counted(self):
        radios = {"a": box(0, 0, 1000, 1000)}
        one = served_shares(radios, [Point(0, 500)])["a"]
        two = served_shares(radios, [Point(0, 500), Point(0, 500)])["a"]
        self.assertAlmostEqual(one, two, delta=0.002)

    def test_no_facilities_means_nothing_is_served(self):
        self.assertEqual(served_shares({"a": box(0, 0, 10, 10)}, [])["a"], 0.0)

    def test_a_radio_with_no_area_has_no_share(self):
        self.assertIsNone(served_shares({"a": box(0, 0, 0, 0)}, [Point(0, 0)])["a"])

    def test_a_facility_serves_a_radio_on_either_side_of_a_border(self):
        radios = {"left": box(0, 0, 400, 400), "right": box(400, 0, 800, 400)}
        shares = served_shares(radios, [Point(400, 200)])
        self.assertTrue(shares["left"] > 0.5 and shares["right"] > 0.5)


class WideTest(unittest.TestCase):
    def test_wide_means_diagonal_over_the_limit(self):
        self.assertTrue(wide(box(0, 0, 900, 900)))
        self.assertFalse(wide(box(0, 0, 300, 300)))


if __name__ == "__main__":
    unittest.main()
