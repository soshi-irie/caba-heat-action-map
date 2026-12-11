import csv
import tempfile
import unittest
from pathlib import Path

from shapely.geometry import box

from prepare.street_trees_radios import radio_densities, read_tree_points


class ReadTreePointsTest(unittest.TestCase):
    def write_csv(self, directory, rows):
        path = Path(directory) / "trees.csv"
        with path.open("w", encoding="utf-8", newline="") as file:
            writer = csv.writer(file)
            writer.writerow(["nro_registro", "comuna", "long", "lat", "estado_plantera"])
            writer.writerows(rows)
        return path

    def test_counts_and_exclusions(self):
        with tempfile.TemporaryDirectory() as directory:
            source = self.write_csv(
                directory,
                [
                    ["1", "1", "-58.3785628928503", "-34.5949023233017", "Ocupada"],
                    ["2", "1", "-58.3785628928503", "-34.5949023233017", "Ocupada"],
                    ["3", "1", "-58.3785628928503", "-34.5949023233017", "Vacía"],
                    ["4", "1", "", "", "Ocupada"],
                ],
            )
            points, totals = read_tree_points(source)
        self.assertEqual(totals, {"records": 4, "included": 2, "empty_pits": 1, "missing_coordinates": 1})
        self.assertEqual(points, [(-58.3785628928503, -34.5949023233017)] * 2)

    def test_duplicate_ids_and_incomplete_coordinates_fail(self):
        with tempfile.TemporaryDirectory() as directory:
            source = self.write_csv(
                directory,
                [
                    ["1", "1", "-58.38", "-34.59", "Ocupada"],
                    ["1", "1", "-58.38", "-34.59", "Ocupada"],
                ],
            )
            with self.assertRaisesRegex(ValueError, "duplicate record ID"):
                read_tree_points(source)
            source = self.write_csv(directory, [["2", "1", "-58.38", "", "Ocupada"]])
            with self.assertRaisesRegex(ValueError, "incomplete coordinates"):
                read_tree_points(source)


class RadioDensitiesTest(unittest.TestCase):
    def test_density_per_hectare_and_zero_for_empty_radios(self):
        # Two 100 m squares: each is exactly one hectare.
        radios = {
            "A": box(0, 0, 100, 100),
            "B": box(200, 0, 300, 100),
            "C": box(400, 0, 500, 100),
        }
        points = [(10, 10), (50, 50), (90, 90), (250, 50), (-500, -500)]
        densities, outside = radio_densities(points, radios)
        self.assertEqual(outside, 1)
        self.assertEqual(densities["A"], {"trees": 3, "hectares": 1.0, "per_ha": 3.0})
        self.assertEqual(densities["B"], {"trees": 1, "hectares": 1.0, "per_ha": 1.0})
        self.assertEqual(densities["C"], {"trees": 0, "hectares": 1.0, "per_ha": 0.0})

    def test_radio_without_area_has_no_density(self):
        densities, _ = radio_densities([(0, 0)], {"D": box(0, 0, 0, 0)})
        self.assertIsNone(densities["D"])


if __name__ == "__main__":
    unittest.main()
