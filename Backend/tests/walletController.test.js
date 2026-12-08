import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import {
  parseAmountToKobo,
  verifyPaystackWebhookSignature,
} from "../controllers/walletController.js";

test("parses NGN decimal amounts into exact kobo", () => {
  assert.equal(parseAmountToKobo("0.01"), 1);
  assert.equal(parseAmountToKobo("100"), 10000);
  assert.equal(parseAmountToKobo("1200.5"), 120050);
  assert.equal(parseAmountToKobo("999999999.99"), 99999999999);
});

test("rejects malformed, negative, and over-precision payment amounts", () => {
  for (const value of ["", "0", "-1", "1.001", "1e3", "01.00", "1,000", null]) {
    assert.equal(parseAmountToKobo(value), null, `expected ${String(value)} to be rejected`);
  }
});

test("validates Paystack webhook signatures against the exact raw body", () => {
  const secret = "test-secret-only";
  const rawBody = Buffer.from('{"event":"charge.success","data":{"reference":"AVN-WAL-test"}}');
  const signature = createHmac("sha512", secret).update(rawBody).digest("hex");

  assert.equal(verifyPaystackWebhookSignature(rawBody, signature, secret), true);
  assert.equal(verifyPaystackWebhookSignature(rawBody, signature, "wrong-secret"), false);
  assert.equal(verifyPaystackWebhookSignature(Buffer.from(`${rawBody.toString()} `), signature, secret), false);
  assert.equal(verifyPaystackWebhookSignature(rawBody, "malformed", secret), false);
  assert.equal(verifyPaystackWebhookSignature(rawBody.toString(), signature, secret), false);
});
