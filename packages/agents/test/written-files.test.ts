import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, it } from "vitest";
import { WrittenFiles } from "../src/designer/written-files.ts";

const root = mkdtempSync(join(tmpdir(), "written-files-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("the files a design writes beside its tests", () => {
  it("are written when their text differs, and put back as they were: gone, or with the text they held", async () => {
    writeFileSync(join(root, "kept.ts"), "same\n");
    writeFileSync(join(root, "changed.ts"), "before\n");
    const written = new WrittenFiles(root);
    await written.write("kept.ts", "same\n");
    await written.write("changed.ts", "after\n");
    await written.write("changed.ts", "after all\n");
    await written.write("pages/new.ts", "new\n");
    assert.deepEqual(written.paths, ["changed.ts", "pages/new.ts"]);
    assert.deepEqual([readFileSync(join(root, "changed.ts"), "utf8"), readFileSync(join(root, "pages", "new.ts"), "utf8")], ["after all\n", "new\n"]);
    await written.revert();
    assert.deepEqual([readFileSync(join(root, "changed.ts"), "utf8"), existsSync(join(root, "pages", "new.ts")), written.paths], ["before\n", false, []]);
  });

  it("puts one file back alone, and leaves one it did not write as it is", async () => {
    writeFileSync(join(root, "own.ts"), "own\n");
    const written = new WrittenFiles(root);
    await written.write("one.ts", "one\n");
    await written.write("two.ts", "two\n");
    await written.restore("one.ts");
    await written.restore("own.ts");
    assert.deepEqual([existsSync(join(root, "one.ts")), readFileSync(join(root, "own.ts"), "utf8"), written.paths], [false, "own\n", ["two.ts"]]);
  });

  it("keeps the files a command changes as they were, counts those it made, and puts them back", async () => {
    writeFileSync(join(root, "manifest.json"), "{}\n");
    const written = new WrittenFiles(root);
    await written.remember("manifest.json");
    await written.remember("lock.json");
    await written.remember("absent.json");
    // The command changes the one and makes the other.
    writeFileSync(join(root, "manifest.json"), "{ pg }\n");
    writeFileSync(join(root, "lock.json"), "lock\n");
    await written.remember("manifest.json");
    assert.deepEqual(written.paths, ["manifest.json", "lock.json"]);
    await written.revert();
    assert.deepEqual([readFileSync(join(root, "manifest.json"), "utf8"), existsSync(join(root, "lock.json"))], ["{}\n", false]);
  });
});
