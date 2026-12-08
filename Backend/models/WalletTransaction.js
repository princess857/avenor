import mongoose from "mongoose";

const walletTransactionSchema = new mongoose.Schema(
  {
    account: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "WalletAccount",
      required: true,
      index: true,
    },
    patientRecordId: { type: String, required: true, index: true },
    type: {
      type: String,
      required: true,
      enum: ["topup", "office_payment", "refund"],
    },
    status: {
      type: String,
      required: true,
      enum: ["pending", "succeeded", "failed"],
      default: "pending",
      index: true,
    },
    amountKobo: { type: Number, required: true, min: 1 },
    currency: { type: String, required: true, default: "NGN", enum: ["NGN"] },
    reference: { type: String, required: true, unique: true },
    provider: { type: String, required: true, enum: ["paystack", "wallet"] },
    idempotencyKey: { type: String },
    description: { type: String, required: true, maxlength: 250 },
    invoiceId: { type: String },
    providerTransactionId: { type: String },
    refundedKobo: { type: Number, default: 0, min: 0 },
    refundFor: { type: mongoose.Schema.Types.ObjectId, ref: "WalletTransaction" },
    refundReason: { type: String, maxlength: 250 },
    createdBy: { type: String },
  },
  { timestamps: true, collection: "wallet_transactions" }
);

walletTransactionSchema.index(
  { idempotencyKey: 1 },
  { unique: true, sparse: true }
);
walletTransactionSchema.index(
  { refundFor: 1 },
  { unique: true, sparse: true }
);
walletTransactionSchema.index({ account: 1, createdAt: -1 });

export default mongoose.models.WalletTransaction ||
  mongoose.model("WalletTransaction", walletTransactionSchema);
