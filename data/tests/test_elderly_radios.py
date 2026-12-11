import unittest

from prepare.elderly_radios import build_comuna_counts, build_elderly_share, compare_with_comunas, count_age_groups


def row(radio, category, count, variable="PERSONA_EDADGRU"):
    return {
        "codigo": radio,
        "cod_variable": variable,
        "cod_categoria": category,
        "cantidad": str(count),
    }


class ElderlyShareTest(unittest.TestCase):
    def rows(self):
        return [
            row("r1", "1", 10),
            row("r1", "2", 60),
            row("r1", "3", 30),
            row("r2", "1", 5),
            row("r2", "2", 40),
            row("r1", "3", 99, variable="PERSONA_EDADQUI"),
        ]

    def test_share_ignores_other_variables_and_missing_category(self):
        shares = build_elderly_share(
            count_age_groups(self.rows()), {"r1": 100, "r2": 45}
        )
        self.assertEqual(shares["r1"]["percentage"], 30.0)
        self.assertEqual(
            shares["r2"],
            {"elderly": 0, "total": 45, "percentage": 0.0, "small_population": True},
        )
        self.assertNotIn("small_population", shares["r1"])

    def test_fails_when_totals_disagree_with_boundary_file(self):
        with self.assertRaisesRegex(ValueError, "age groups sum"):
            build_elderly_share(count_age_groups(self.rows()), {"r1": 101, "r2": 45})

    def test_fails_when_a_radio_is_missing(self):
        with self.assertRaisesRegex(ValueError, "Radio mismatch"):
            build_elderly_share(
                count_age_groups(self.rows()), {"r1": 100, "r2": 45, "r3": 10}
            )

    def test_rejects_unknown_age_category(self):
        with self.assertRaisesRegex(ValueError, "Unexpected age category"):
            count_age_groups([row("r1", "9", 1)])


class ComunaRollupTest(unittest.TestCase):
    def test_rollup_is_population_weighted(self):
        shares = {
            "a": {"elderly": 10, "total": 100},
            "b": {"elderly": 90, "total": 300},
        }
        rows = compare_with_comunas(shares, {"a": 1, "b": 1}, {"1": 25.0})
        self.assertEqual(rows, [(1, 25.0, 25.0)])


if __name__ == "__main__":
    unittest.main()


class ComunaCountsTest(unittest.TestCase):
    def test_comuna_counts_are_sums_and_percentages_come_from_them(self):
        shares = {
            "a": {"elderly": 10, "total": 100},
            "b": {"elderly": 5, "total": 50},
            "c": {"elderly": 0, "total": 30},
        }
        counts = build_comuna_counts(shares, {"a": 1, "b": 1, "c": 2})
        self.assertEqual(counts["1"], {"elderly": 15, "total": 150, "percentage": 10.0})
        self.assertEqual(counts["2"], {"elderly": 0, "total": 30, "percentage": 0.0})

    def test_rounding_uses_counts_not_rounded_inputs(self):
        shares = {"a": {"elderly": 1, "total": 3}, "b": {"elderly": 1, "total": 3}}
        counts = build_comuna_counts(shares, {"a": 1, "b": 1})
        self.assertEqual(counts["1"]["percentage"], 33.33)
