"""BROWSER-003/006 / ASR-014: asset integrity and portable reconstruction."""
import hashlib
import json
from pathlib import Path
import tempfile
import unittest
from scripts.models import restore_models


class AssetsTest(unittest.TestCase):
    def fixture(self, root):
        (root / "model_parts").mkdir()
        data=b"public model fixture"
        (root / "model_parts/model.part00").write_bytes(data)
        digest=hashlib.sha256(data).hexdigest()
        (root / "model_parts/manifest.json").write_text(json.dumps({"models":[{
            "id":"fixture","label":"Fixture","bytes":len(data),"sha256":digest,
            "parts":[{"file":"model.part00","sha256":digest}]}]}))
        return data

    def test_reconstruct_and_repair_ephemeral_asset(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);data=self.fixture(root)
            catalog=restore_models(root)
            output=root / "static/models/fixture.tar.gz"
            self.assertEqual(output.read_bytes(),data)
            self.assertTrue(catalog[0]["url"].startswith("app/static/models/fixture.tar.gz?v="))
            output.write_bytes(b"corrupt")
            restore_models(root)
            self.assertEqual(output.read_bytes(),data)

    def test_changed_part_fails_without_replacing_good_bytes(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);self.fixture(root)
            (root / "model_parts/model.part00").write_bytes(b"changed")
            with self.assertRaises(ValueError):
                restore_models(root)
            self.assertFalse((root / "static/models/fixture.tar.gz").exists())

    def test_no_part_can_escape_manifest_directory(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);self.fixture(root)
            p=root / "model_parts/manifest.json";data=json.loads(p.read_text())
            data["models"][0]["parts"][0]["file"]="../unexpected"
            p.write_text(json.dumps(data))
            with self.assertRaises(ValueError):restore_models(root)


if __name__ == "__main__":
    unittest.main()
