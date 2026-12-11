import unittest

import numpy as np
from affine import Affine
from shapely.geometry import box

from prepare.landsat_radios import (
    Accumulator,
    clear_mask,
    compare_with_reference,
    ndvi,
    temperature_celsius,
    zone_labels,
    zonal_stats,
)


def u16(*values):
    return np.array(values, dtype="uint16")


class MaskTest(unittest.TestCase):
    def test_each_rejected_pixel_bit_and_occlusion_are_masked(self):
        rejected_bits = [0, 1, 2, 3, 4, 5, 7]
        qa = u16(0, *[1 << bit for bit in rejected_bits], 1 << 6)
        mask = clear_mask(qa, np.zeros_like(qa))
        # Plain clear pixel and the "clear" flag bit stay valid; the rest do not.
        self.assertEqual(mask.tolist(), [True] + [False] * len(rejected_bits) + [True])
        self.assertFalse(clear_mask(u16(0), u16(1 << 11))[0])

    def test_saturation_in_other_bands_does_not_mask(self):
        self.assertTrue(clear_mask(u16(0), u16(1 << 0))[0])


class ConversionTest(unittest.TestCase):
    def test_temperature_in_celsius_and_nodata(self):
        dn = u16(44000, 0)
        values, valid = temperature_celsius(dn, np.array([True, True]))
        self.assertAlmostEqual(values[0], 44000 * 0.00341802 + 149 - 273.15)
        self.assertEqual(valid.tolist(), [True, False])

    def test_ndvi_value_and_exclusions(self):
        red, nir = u16(10909, 10909, 0), u16(20000, 20000, 20000)
        radsat = u16(0, 1 << 3, 0)  # second pixel has saturated red
        values, valid = ndvi(red, nir, radsat, np.array([True, True, True]))
        self.assertAlmostEqual(values[0], 0.5556, places=3)
        self.assertEqual(valid.tolist(), [True, False, False])


class ZonalStatsTest(unittest.TestCase):
    def test_mean_coverage_and_observations(self):
        accumulator = Accumulator((1, 4))
        accumulator.add(np.array([[10.0, 20.0, 0.0, 5.0]]), np.array([[True, True, False, True]]))
        accumulator.add(np.array([[30.0, 0.0, 0.0, 0.0]]), np.array([[True, False, False, False]]))
        labels = np.array([[1, 1, 1, 2]], dtype="int32")
        stats = zonal_stats(accumulator, labels, zones=3)
        # Zone 1: pixel means 20 and 20 over two covered of three cells.
        self.assertEqual(stats[1]["mean"], 20.0)
        self.assertAlmostEqual(stats[1]["coverage"], 2 / 3)
        self.assertEqual(stats[1]["mean_observations"], 1.5)
        self.assertEqual(stats[1]["cells"], 3)
        self.assertEqual(stats[2]["mean"], 5.0)
        # A zone with no cells at all is reported as missing, not zero.
        self.assertIsNone(stats[3])

    def test_zone_without_valid_observations_has_no_mean(self):
        accumulator = Accumulator((1, 2))
        stats = zonal_stats(accumulator, np.array([[1, 1]], dtype="int32"), zones=1)
        self.assertIsNone(stats[1]["mean"])
        self.assertEqual(stats[1]["coverage"], 0.0)


class ZoneLabelsTest(unittest.TestCase):
    def test_cell_belongs_to_polygon_when_its_centre_is_inside(self):
        grid = (Affine(1, 0, 0, 0, -1, 4), 4, 4, "EPSG:4326")
        labels = zone_labels([box(0, 0, 2.4, 4), box(2.6, 0, 4, 4)], grid)
        # Columns 0-1 centres (0.5, 1.5) are in zone 1; column 2 centre 2.5 is in neither.
        self.assertEqual(labels[0].tolist(), [1, 1, 0, 2])


class CompareTest(unittest.TestCase):
    def test_flags_comuna_beyond_tolerance(self):
        reference = {"1": {"k": {"mean": 30.0, "coverage": 0.99}}}
        computed = {1: {"mean": 30.2, "coverage": 0.99}}
        rows, failures = compare_with_reference(computed, reference, "k", 0.05)
        self.assertEqual(failures, [1])
        self.assertAlmostEqual(rows[0][3], 0.2)
        _, failures = compare_with_reference({1: {"mean": 30.04, "coverage": 0.99}}, reference, "k", 0.05)
        self.assertEqual(failures, [])


if __name__ == "__main__":
    unittest.main()
