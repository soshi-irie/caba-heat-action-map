import unittest

from analysis.trees import required_trees, summarise, tree_deficit


class TreeDeficitTest(unittest.TestCase):
    def test_requirement_rounds_up_to_whole_trees(self):
        self.assertEqual(required_trees(11), 3)
        self.assertEqual(required_trees(10), 2)

    def test_surplus_trees_never_give_a_negative_deficit(self):
        self.assertEqual(tree_deficit(trees=40, residents=100), 0)

    def test_deficit_is_requirement_minus_existing_trees(self):
        self.assertEqual(tree_deficit(trees=3, residents=101), 21 - 3)


class SummariseTest(unittest.TestCase):
    def test_small_radios_are_reported_but_left_out_of_comuna_totals(self):
        radios = {
            "a": ("1", 0, 400),
            "tiny": ("1", 0, 12),
        }
        entries, comunas = summarise(radios)
        self.assertTrue(entries["tiny"]["small_population"])
        self.assertEqual(comunas["1"]["radios"], 1)
        self.assertEqual(comunas["1"]["deficit"], 80)


if __name__ == "__main__":
    unittest.main()
