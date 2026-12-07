// Persists the most recent Liquidity Radar scan in this browser session so
// a refresh of /app/radar restores the results instead of resetting to
// "Run your first cross-pool scan". Scans are provider evidence, not live
// state: they expire after 6 hours and are replaced by the next scan.
export const RADAR_SCAN_STORAGE_KEY = "pooltrace.radar-scan-v1";
export const RADAR_SCAN_MAX_AGE_MS = 6 * 60 * 60 * 1000;

export function saveRadarScan(storage, scanData) {
  if (!storage || !scanData || !Array.isArray(scanData.scans)) return false;
  try {
    storage.setItem(RADAR_SCAN_STORAGE_KEY, JSON.stringify({
      version: 1,
      savedAt: new Date().toISOString(),
      scanData
    }));
    return true;
  } catch {
    return false;
  }
}

export function loadRadarScan(storage, now = Date.now()) {
  if (!storage) return null;
  let parsed = null;
  try {
    parsed = JSON.parse(storage.getItem(RADAR_SCAN_STORAGE_KEY) || "null");
  } catch {
    return null;
  }
  if (!parsed || parsed.version !== 1 || !parsed.scanData || !Array.isArray(parsed.scanData.scans)) {
    return null;
  }
  const savedAt = Date.parse(parsed.savedAt || "");
  if (!Number.isFinite(savedAt) || now - savedAt > RADAR_SCAN_MAX_AGE_MS) return null;
  return { scanData: parsed.scanData, savedAt: parsed.savedAt, restored: true };
}

export function clearRadarScan(storage) {
  if (!storage) return;
  try {
    storage.removeItem(RADAR_SCAN_STORAGE_KEY);
  } catch {
    // A scan that cannot be cleared simply expires on its own.
  }
}
