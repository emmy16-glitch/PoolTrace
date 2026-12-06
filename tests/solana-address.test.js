import test from "node:test";
import assert from "node:assert/strict";
import { isValidSolanaAddress } from "../src/services/solanaAddress.js";

test("accepts valid 32-byte Solana public keys", () => {
  assert.equal(isValidSolanaAddress("So11111111111111111111111111111111111111112"), true);
  assert.equal(isValidSolanaAddress("11111111111111111111111111111111"), true);
});

test("rejects base58 strings that do not decode to exactly 32 bytes", () => {
  assert.equal(isValidSolanaAddress("1111111111111111111111111111111"), false);
  assert.equal(isValidSolanaAddress("zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz"), false);
  assert.equal(isValidSolanaAddress("0OIl"), false);
  assert.equal(isValidSolanaAddress(""), false);
  assert.equal(isValidSolanaAddress(null), false);
});
