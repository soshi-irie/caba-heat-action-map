import json
import unittest

from app.ai.numbers import build_pool, figures, parse_literal, unsupported_figures


class ParseLiteralTest(unittest.TestCase):
    def test_spanish_and_english_notation_agree(self):
        self.assertEqual(parse_literal("5.430"), (5430.0, 0))
        self.assertEqual(parse_literal("5,430"), (5430.0, 0))
        self.assertEqual(parse_literal("17,5"), (17.5, 1))
        self.assertEqual(parse_literal("17.52"), (17.52, 2))


class UnsupportedFiguresTest(unittest.TestCase):
    def test_figure_rounded_to_the_answer_precision_is_supported(self):
        self.assertEqual(unsupported_figures("About 17,5 % of them.", build_pool([17.52])), [])

    def test_percentage_of_a_share_is_supported(self):
        self.assertEqual(unsupported_figures("90% reached.", build_pool([0.9])), [])

    def test_figure_absent_from_tool_results_is_reported(self):
        self.assertEqual(unsupported_figures("There are 99 sites.", build_pool([13, 0.9])), ["99"])

    def test_figures_in_the_question_are_allowed(self):
        self.assertEqual(unsupported_figures("Target 80%.", build_pool("I want 80%", [])), [])

    def test_figures_reads_every_literal_in_order(self):
        self.assertEqual(figures("12 de 5.430 personas"), [(12.0, 0), (5430.0, 0)])

    def test_numbered_list_markers_are_not_figures(self):
        pool = build_pool([1, 3])
        self.assertEqual(unsupported_figures("3 sitios.\n\n1. Entradas\n2) Método\n3. Resultados", pool), [])

    def test_small_whole_number_does_not_match_a_nearby_decimal(self):
        self.assertEqual(unsupported_figures("Hay 2 sitios.", build_pool([2.4])), ["2"])

    def test_figure_in_running_text_is_still_reported_in_a_list(self):
        pool = build_pool([1, 3])
        self.assertEqual(unsupported_figures("1. Uno\n2. Hay 4 sitios.", pool), ["4"])


if __name__ == "__main__":
    unittest.main()
