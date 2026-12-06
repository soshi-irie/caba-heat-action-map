import csv
import tempfile
import unittest
from pathlib import Path

from pyproj import Transformer

from main import create_green_space_data, create_tree_grid


class GreenSpaceTest(unittest.TestCase):
    def write_csv(self, directory, rows):
        path = Path(directory) / "green.csv"
        with path.open("w", encoding="utf-8", newline="") as file:
            writer = csv.writer(file)
            writer.writerow(["comuna", "año", "superficie_por_habitante"])
            writer.writerows(rows)
        return path

    def test_latest_year_only_and_excludes_total(self):
        with tempfile.TemporaryDirectory() as directory:
            rows = [["1", "2017", "99"], ["Total", "2018", "0.61"]]
            rows.extend([str(i), "2018", str(i / 10)] for i in range(15, 0, -1))
            records = create_green_space_data(self.write_csv(directory, rows))
        self.assertEqual(len(records), 15)
        self.assertEqual(
            records[0],
            {"comuna": 1, "year": 2018, "green_space_hectares_per_1000_inhabitants": 0.1},
        )
        self.assertEqual(records[-1]["comuna"], 15)

    def test_duplicate_or_missing_latest_comuna_fails(self):
        with tempfile.TemporaryDirectory() as directory:
            rows = [[str(i), "2018", "1"] for i in range(1, 16)]
            with self.assertRaisesRegex(ValueError, "duplicate comuna"):
                create_green_space_data(self.write_csv(directory, rows + [rows[0]]))
            with self.assertRaisesRegex(ValueError, "Missing comunas"):
                create_green_space_data(self.write_csv(directory, rows[:-1]))

    def test_nonfinite_value_fails(self):
        with tempfile.TemporaryDirectory() as directory:
            rows = [[str(i), "2018", "1"] for i in range(1, 16)]
            rows[0][2] = "NaN"
            with self.assertRaisesRegex(ValueError, "invalid green-space value"):
                create_green_space_data(self.write_csv(directory, rows))


class TreeGridTest(unittest.TestCase):
    def write_csv(self, directory, rows):
        path = Path(directory) / "trees.csv"
        with path.open("w", encoding="utf-8", newline="") as file:
            writer = csv.writer(file)
            writer.writerow(["nro_registro", "comuna", "long", "lat", "estado_plantera"])
            writer.writerows(rows)
        return path

    def test_grid_counts_exclusions_and_coordinates(self):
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
            grid, totals = create_tree_grid(source)
        self.assertEqual(totals, {"records": 4, "included": 2, "empty_pits": 1, "missing_coordinates": 1})
        self.assertEqual(len(grid["features"]), 1)
        feature = grid["features"][0]
        self.assertEqual(feature["properties"]["tree_count"], 2)
        ring = feature["geometry"]["coordinates"][0]
        self.assertEqual(ring[0], ring[-1])
        project = Transformer.from_crs("EPSG:4326", "EPSG:32721", always_xy=True)
        corners = [project.transform(*point) for point in ring]
        self.assertAlmostEqual(corners[1][0] - corners[0][0], 1000, places=5)
        self.assertAlmostEqual(corners[2][1] - corners[1][1], 1000, places=5)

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
                create_tree_grid(source)
            source = self.write_csv(directory, [["2", "1", "-58.38", "", "Ocupada"]])
            with self.assertRaisesRegex(ValueError, "incomplete coordinates"):
                create_tree_grid(source)


if __name__ == "__main__":
    unittest.main()
