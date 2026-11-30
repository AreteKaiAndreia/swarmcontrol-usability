"""BROWSER-005: independently parse the actual JS export using Python's CSV parser."""
import csv
import io
import json
from pathlib import Path
import subprocess
import unittest

ROOT=Path(__file__).resolve().parents[1]


class ExportTest(unittest.TestCase):
    def test_quotes_newlines_and_all_nine_rows_round_trip(self):
        code="""
import {StudyEngine,reportObject,reportCSV,csvCell} from './frontend/core.js';
import fs from 'node:fs';
const protocol=JSON.parse(fs.readFileSync('protocol.json'));
const engine=new StudyEngine(protocol);
engine.finish({improvement:'Line one, \"quoted\"\\nLine two'},true);
const report=reportObject(engine.state,protocol);
console.log(JSON.stringify({report,csv:reportCSV(report),formula:csvCell('=2+2')}));
"""
        output=subprocess.run(["node","--input-type=module","-e",code],cwd=ROOT,
                              capture_output=True,text=True,check=True)
        value=json.loads(output.stdout)
        rows=list(csv.DictReader(io.StringIO(value["csv"])))
        self.assertEqual(len(rows),9)
        self.assertEqual(len({r["session_id"] for r in rows}),1)
        self.assertEqual(json.loads(rows[0]["debrief_json"]),value["report"]["debrief"])
        self.assertEqual(next(csv.reader([value["formula"]]))[0],"'=2+2")


if __name__=="__main__":
    unittest.main()
