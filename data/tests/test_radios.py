import unittest

import shapely
from shapely.geometry import box

from prepare.radios import assign_comunas, simplify


def radio(radio_id, department, geometry):
    return {"id": radio_id, "department": department, "geometry": geometry}


class AssignComunasTest(unittest.TestCase):
    comunas = [(1, box(0, 0, 10, 10)), (2, box(10, 0, 20, 10))]

    def test_matches_spatial_join_and_department(self):
        radios = [
            radio("a", "007", box(1, 1, 2, 2)),
            radio("b", "007", box(3, 3, 4, 4)),
            radio("c", "014", box(12, 1, 13, 2)),
        ]
        unmatched, disagreements, mapping = assign_comunas(radios, self.comunas)
        self.assertEqual((unmatched, disagreements), ([], []))
        self.assertEqual(mapping, {"007": 1, "014": 2})

    def test_reports_radio_outside_every_comuna(self):
        radios = [radio("far", "007", box(50, 50, 51, 51))]
        unmatched, _, _ = assign_comunas(radios, self.comunas)
        self.assertEqual(unmatched, ["far"])

    def test_reports_radio_disagreeing_with_its_department(self):
        radios = [
            radio("a", "007", box(1, 1, 2, 2)),
            radio("b", "007", box(3, 3, 4, 4)),
            radio("stray", "007", box(12, 1, 13, 2)),
        ]
        _, disagreements, _ = assign_comunas(radios, self.comunas)
        self.assertEqual(disagreements, ["stray"])


class SimplifyTest(unittest.TestCase):
    def test_shared_border_stays_shared(self):
        left = box(0, 0, 0.001, 0.001)
        right = box(0.001, 0, 0.002, 0.001)
        radios = [
            {"id": "l", "geometry": left},
            {"id": "r", "geometry": right},
        ]
        simplify(radios)
        union = shapely.union_all([item["geometry"] for item in radios])
        overlap = sum(item["geometry"].area for item in radios) - union.area
        self.assertAlmostEqual(overlap, 0, places=12)
        self.assertTrue(radios[0]["geometry"].touches(radios[1]["geometry"]))


if __name__ == "__main__":
    unittest.main()
