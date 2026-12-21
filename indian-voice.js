import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
const run = promisify(execFile);
export async function indianSpeech(name, text) {
  if (!["Tara", "Rishi"].includes(name)) throw Error("Unknown system voice");
  const dir = await mkdtemp(join(tmpdir(), "cadence-"));
  try {
    const path = join(dir, "speech.wav");
    await run(
      "/usr/bin/say",
      [
        "-v",
        name,
        "-o",
        path,
        "--file-format=WAVE",
        "--data-format=LEI16@16000",
        "--",
        text.replace(/[\[\]]/g, ""),
      ],
      { timeout: 12000 },
    );
    const wav = await readFile(path);
    for (let i = 12; i + 8 <= wav.length;) {
      const size = wav.readUInt32LE(i + 4);
      if (wav.toString("ascii", i, i + 4) === "data" && size > 0)
        return wav.subarray(i + 8, i + 8 + size);
      i += 8 + size + (size % 2);
    }
    throw Error("System voice unavailable");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
