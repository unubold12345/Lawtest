import assert from "node:assert/strict";
import test from "node:test";
import { resolveMaintenance } from "../src/lib/maintenanceCache";

function sources(shared: boolean | null, database: boolean) {
  const calls = { database: 0, written: [] as boolean[] };
  return {
    calls,
    readShared: async () => shared,
    writeShared: async (on: boolean) => { calls.written.push(on); },
    readDatabase: async () => { calls.database += 1; return database; },
  };
}

test("the shared copy answers without a database query", async () => {
  for (const on of [true, false]) {
    const s = sources(on, !on);
    assert.equal(await resolveMaintenance(s), on);
    assert.equal(s.calls.database, 0);
    assert.deepEqual(s.calls.written, []);
  }
});

test("a missing shared copy is filled from the database", async () => {
  for (const on of [true, false]) {
    const s = sources(null, on);
    assert.equal(await resolveMaintenance(s), on);
    assert.equal(s.calls.database, 1);
    assert.deepEqual(s.calls.written, [on]);
  }
});

test("a database failure is passed on and nothing is stored", async () => {
  const s = sources(null, false);
  s.readDatabase = async () => { throw new Error("database down"); };
  await assert.rejects(resolveMaintenance(s), /database down/);
  assert.deepEqual(s.calls.written, []);
});
