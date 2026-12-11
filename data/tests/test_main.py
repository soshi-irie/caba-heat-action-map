import csv
import tempfile
import unittest
from pathlib import Path

from prepare.main import create_green_space_data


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


if __name__ == "__main__":
    unittest.main()
