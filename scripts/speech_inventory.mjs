/* Authoring-only: no participant content is involved. */
import {readFileSync} from "node:fs";
import {readoutInventory} from "../frontend/readout.js";
const protocol=JSON.parse(readFileSync(new URL("../protocol.json",import.meta.url)));
process.stdout.write(JSON.stringify(readoutInventory(protocol)));
