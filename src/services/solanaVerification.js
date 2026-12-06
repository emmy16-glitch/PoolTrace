import { isValidSolanaAddress } from "./geckoTerminal.js";

const SIGNATURE_PATTERN = /^[1-9A-HJ-NP-Za-km-z]{64,88}$/;

export async function verifySolanaEvidence({ poolAddress, signature, signal } = {}) {
  if (!poolAddress && !signature) throw new Error("A pool address or transaction signature is required.");
  if (poolAddress && !isValidSolanaAddress(poolAddress)) throw new Error("The pool address is not a valid Solana address.");
  if (signature && !SIGNATURE_PATTERN.test(signature)) throw new Error("The transaction signature is not valid base58.");

  const params = new URLSearchParams();
  if (poolAddress) params.set("pool", poolAddress);
  if (signature) params.set("signature", signature);

  const response = await fetch("/api/solana/verify?" + params.toString(), {
    signal,
    headers: { Accept: "application/json" }
  });
  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error("The Solana verification service returned an unreadable response.");
  }
  if (!response.ok) {
    const error = new Error(payload?.error?.message || "Solana evidence could not be verified.");
    error.code = payload?.error?.code || "SOLANA_VERIFICATION_FAILED";
    error.status = response.status;
    throw error;
  }
  return payload.data;
}
