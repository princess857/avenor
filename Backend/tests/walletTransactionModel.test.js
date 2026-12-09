import test from "node:test";
import assert from "node:assert/strict";
import WalletTransaction from "../models/WalletTransaction.js";

const baseTransaction = {
  patientRecordId: "patient-1",
  status: "pending",
  amountKobo: 250000,
  reference: "AVN-CARD-test-reference",
  provider: "paystack",
  description: "Patient payment card purchase",
};

test("card purchase transactions can be recorded before a wallet account exists", async () => {
  const purchase = new WalletTransaction({
    ...baseTransaction,
    type: "card_purchase",
  });

  await assert.doesNotReject(() => purchase.validate());
});

test("all wallet-funded transactions require an account", async () => {
  const appointmentPayment = new WalletTransaction({
    ...baseTransaction,
    type: "appointment_payment",
    provider: "wallet",
  });

  await assert.rejects(appointmentPayment.validate(), /account/i);
});

test("first-time Paystack appointment payments can be recorded before a wallet card exists", async () => {
  const appointmentPayment = new WalletTransaction({
    ...baseTransaction,
    type: "appointment_payment",
    provider: "paystack",
    portalUserId: "portal-user-1",
    appointmentData: { email: "patient@example.com", dob: "1990-01-01" },
  });

  await assert.doesNotReject(() => appointmentPayment.validate());
});

test("Paystack appointment refunds can be recorded without a wallet account", async () => {
  const refund = new WalletTransaction({
    ...baseTransaction,
    type: "refund",
    provider: "paystack",
    refundFor: "507f1f77bcf86cd799439011",
    refundStatus: "processing",
  });

  await assert.doesNotReject(() => refund.validate());
});
