import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from main import STEP_BY_NAME, STEPS, Step, closure, missing_inputs


class PipelineOrderTest(unittest.TestCase):
    def test_every_step_needs_only_steps_that_come_before_it(self):
        position = {step.name: index for index, step in enumerate(STEPS)}
        for step in STEPS:
            for need in step.needs:
                self.assertLess(position[need], position[step.name], f"{step.name} needs {need}")

    def test_selecting_a_step_also_selects_everything_it_needs(self):
        names = {step.name for step in closure(["planner"])}
        self.assertTrue({"radios", "elderly", "cool-spaces", "refes", "access"} <= names)
        self.assertNotIn("landsat", names)

    def test_publish_depends_on_every_file_the_backend_serves(self):
        publish = STEP_BY_NAME["publish"]
        self.assertTrue({"access", "elderly", "trees", "planner"} <= set(publish.needs))


class MissingInputsTest(unittest.TestCase):
    def test_an_input_that_is_absent_is_reported(self):
        with TemporaryDirectory() as directory:
            absent = Path(directory) / "absent.csv"
            step = Step("demo", "prepare.demo", inputs=(absent,))
            self.assertEqual(missing_inputs([step]), [str(absent)])

    def test_an_input_produced_by_an_earlier_step_is_not_required_on_disk(self):
        with TemporaryDirectory() as directory:
            produced = Path(directory) / "made.json"
            first = Step("first", "prepare.first", outputs=(produced,))
            second = Step("second", "prepare.second", inputs=(produced,))
            self.assertEqual(missing_inputs([first, second]), [])


if __name__ == "__main__":
    unittest.main()
