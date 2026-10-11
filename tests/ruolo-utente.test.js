const test = require("node:test");
const assert = require("node:assert");
const { normalizeRole } = require("../lib/authorization");

test("il ruolo utente (allievo) è riconosciuto", () => {
  assert.equal(normalizeRole("user"), "user");
  assert.equal(normalizeRole(" USER "), "user");
  assert.equal(normalizeRole("ospite"), "");
});

test("le API interne non includono il ruolo utente", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const dir = path.join(__dirname, "..", "api");
  for (const file of fs.readdirSync(dir)) {
    if (file === "area-allievo.js") continue;
    const src = fs.readFileSync(path.join(dir, file), "utf8");
    for (const m of src.matchAll(/requireUser\(req,\s*\[([^\]]*)\]/g)) {
      assert.ok(!/"user"|'user'/.test(m[1]), file + " non deve aprire le API interne agli allievi");
    }
  }
});
