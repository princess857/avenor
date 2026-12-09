import mongoose from "mongoose";

const walletTransactionSchema = new mongoose.Schema(
  {
    account: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "WalletAccount",
      required: function accountRequired() {
        return this.type !== "card_purchase" &&
          !(this.type === "appointment_payment" && this.provider === "paystack") &&
          !(this.type === "refund" && this.provider === "paystack");
      },
      index: true,
    },
    patientRecordId: { type: String, required: true, index: true },
    portalUserId: { type: String, index: true },
    appointmentData: { type: mongoose.Schema.Types.Mixed },
    type: {
      type: String,
      required: true,
      enum: ["topup", "office_payment", "refund", "card_purchase", "appointment_payment"],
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
    appointmentId: { type: String },
    checkoutUrl: { type: String },
    providerTransactionId: { type: String },
    refundedKobo: { type: Number, default: 0, min: 0 },
    refundStatus: { type: String, enum: ["processing", "failed", "succeeded"] },
    providerRefundId: { type: String },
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
walletTransactionSchema.index(
  { patientRecordId: 1, type: 1, status: 1 },
  {
    unique: true,
    partialFilterExpression: { type: "card_purchase", status: "pending" },
  }
);
walletTransactionSchema.index(
  { portalUserId: 1, type: 1, provider: 1, status: 1 },
  {
    unique: true,
    partialFilterExpression: {
      type: "appointment_payment",
      provider: "paystack",
      status: "pending",
    },
  }
);

export default mongoose.models.WalletTransaction ||
  mongoose.model("WalletTransaction", walletTransactionSchema);
