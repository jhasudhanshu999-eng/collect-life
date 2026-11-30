import csv
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_colleges_index as idx_builder


class BuildCollegesIndexTests(unittest.TestCase):
    def test_normalize_state_aliases_and_slugs(self):
        self.assertEqual(idx_builder.normalize_state_name("NCT of Delhi"), ("Delhi", "Union Territory"))
        self.assertEqual(idx_builder.normalize_state_name("Orissa"), ("Odisha", "State"))
        self.assertEqual(idx_builder.slugify_state("West Bengal"), "west-bengal")

    def test_build_index_from_aishe_csv_shards_and_deduplicates(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            csv_file = tmp_path / "aishe_sample.csv"
            out_dir = tmp_path / "out"

            with csv_file.open("w", encoding="utf-8", newline="") as fh:
                writer = csv.writer(fh)
                writer.writerow(
                    ["AISHE Code", "Name", "State", "District", "College Type", "Affiliated University"]
                )
                writer.writerow(
                    ["C-6217", "Haldia Institute of Technology", "West Bengal", "Purba Medinipur", "Affiliated College", "MAKAUT"]
                )
                # Duplicate row should be deduplicated
                writer.writerow(
                    ["C-6217", "Haldia Institute of Technology", "West Bengal", "Purba Medinipur", "Affiliated College", "MAKAUT"]
                )
                # Generate 6,000 synthetic UP colleges to verify scale & speed
                for i in range(1, 6001):
                    writer.writerow(
                        [f"C-{10000 + i}", f"Uttar Pradesh Degree College {i}", "Uttar Pradesh", f"District {(i % 75) + 1}", "Affiliated College", "Lucknow University"]
                    )

            summary = idx_builder.build_index_from_csv(csv_file, out_dir)
            self.assertEqual(summary["totalColleges"], 6001)
            self.assertEqual(len(summary["states"]), 36)

            states_json = (out_dir / "states.json").read_text(encoding="utf-8")
            self.assertIn("Purba Medinipur", states_json)

            wb_rows = (out_dir / "by-state" / "west-bengal.json").read_text(encoding="utf-8")
            self.assertIn('["C-6217","Haldia Institute of Technology","Purba Medinipur","Affiliated College"]', wb_rows)

            up_rows = (out_dir / "by-state" / "uttar-pradesh.json").read_text(encoding="utf-8")
            self.assertIn("Uttar Pradesh Degree College 6000", up_rows)


if __name__ == "__main__":
    unittest.main()
