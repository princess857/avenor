import mongoose from "mongoose";

const walletAccountSchema = new mongoose.Schema(
  {
    patientRecordId: { type: String, required: true, unique: true },
    cardNumber: { type: String, required: true, unique: true },
    balanceKobo: { type: Number, required: true, default: 0, min: 0 },
    currency: { type: String, required: true, default: "NGN", enum: ["NGN"] },
    status: { type: String, required: true, default: "active", enum: ["active", "suspended"] },
  },
  { timestamps: true, collection: "wallet_accounts" }
);

export default mongoose.models.WalletAccount ||
  mongoose.model("WalletAccount", walletAccountSchema);
