import test from "node:test";
import assert from "node:assert/strict";
import {
  clearRadarScan,
  loadRadarScan,
  saveRadarScan,
  RADAR_SCAN_MAX_AGE_MS
} from "../src/services/radarScanStorage.js";

function memoryStorage() {
  const values = new Map();
  return {
    getItem: (key) => (values.has(key) ? values.get(key) : null),
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key)
  };
}

function scanData() {
  return {
    scans: [{ pool: { address: "So11111111111111111111111111111111111111112" }, status: "success", events: [] }],
    completedAt: new Date().toISOString(),
    selectedPoolCount: 1
  };
}

test("saves and restores a Radar scan within its session lifetime", () => {
  const storage = memoryStorage();
  assert.equal(saveRadarScan(storage, scanData()), true);
  const restored = loadRadarScan(storage);
  assert.ok(restored);
  assert.equal(restored.restored, true);
  assert.equal(restored.scanData.selectedPoolCount, 1);
});

test("does not restore a scan older than the session lifetime", () => {
  const storage = memoryStorage();
  saveRadarScan(storage, scanData());
  const restored = loadRadarScan(storage, Date.now() + RADAR_SCAN_MAX_AGE_MS + 1000);
  assert.equal(restored, null);
});

test("rejects corrupt or incomplete stored scans instead of crashing", () => {
  const storage = memoryStorage();
  storage.setItem("pooltrace.radar-scan-v1", "{not json");
  assert.equal(loadRadarScan(storage), null);
  storage.setItem("pooltrace.radar-scan-v1", JSON.stringify({ version: 1, savedAt: new Date().toISOString(), scanData: { scans: "nope" } }));
  assert.equal(loadRadarScan(storage), null);
  assert.equal(saveRadarScan(storage, { scans: "nope" }), false);
});

test("clearing a scan removes it from storage", () => {
  const storage = memoryStorage();
  saveRadarScan(storage, scanData());
  clearRadarScan(storage);
  assert.equal(loadRadarScan(storage), null);
});
