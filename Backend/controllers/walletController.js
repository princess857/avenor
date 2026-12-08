import { createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import mongoose from "mongoose";
import AdminResource from "../models/AdminResource.js";
import WalletAccount from "../models/WalletAccount.js";
import WalletTransaction from "../models/WalletTransaction.js";

const PAYSTACK_URL = "https://api.paystack.co";

const apiError = (statusCode, message) => Object.assign(new Error(message), { statusCode });

const getPaymentLimit = (name, fallback) => {
  const configured = process.env[name];
  const limit = configured === undefined ? fallback : Number(configured);
  if (!Number.isSafeInteger(limit) || limit < 1) {
    throw apiError(503, `${name} must be a positive integer number of kobo.`);
  }
  return limit;
};

export const parseAmountToKobo = (value) => {
  const match = /^(0|[1-9]\d{0,8})(?:\.(\d{1,2}))?$/.exec(String(value ?? "").trim());
  if (!match) return null;
  const whole = Number(match[1]);
  const fractional = Number((match[2] || "").padEnd(2, "0"));
  const amountKobo = whole * 100 + fractional;
  return Number.isSafeInteger(amountKobo) && amountKobo > 0 ? amountKobo : null;
};

export const verifyPaystackWebhookSignature = (rawBody, signature, secret) => {
  if (!Buffer.isBuffer(rawBody) || typeof signature !== "string" || !secret) return false;
  if (!/^[a-f\d]{128}$/i.test(signature)) return false;
  const expected = createHmac("sha512", secret).update(rawBody).digest();
  const received = Buffer.from(signature, "hex");
  return received.length === expected.length && timingSafeEqual(received, expected);
};

const paystackSecret = () => {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  const environment = process.env.PAYSTACK_ENVIRONMENT || "test";
  if (!secret) {
    throw apiError(503, "Online payments are not configured.");
  }
  if (!["test", "live"].includes(environment)) {
    throw apiError(503, "PAYSTACK_ENVIRONMENT must be set to test or live.");
  }
  const expectedPrefix = environment === "test" ? "sk_test_" : "sk_live_";
  if (!secret.startsWith(expectedPrefix)) {
    throw apiError(503, `The Paystack secret key does not match the configured ${environment} environment.`);
  }
  return secret;
};

const paystackRequest = async (endpoint, body) => {
  const secret = paystackSecret();
  let response;
  try {
    response = await fetch(`${PAYSTACK_URL}${endpoint}`, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: `Bearer ${secret}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  } catch (error) {
    console.error("Paystack request failed:", error.message);
    throw apiError(502, "The payment provider could not be reached.");
  }

  let result;
  try {
    result = await response.json();
  } catch {
    throw apiError(502, "The payment provider returned an invalid response.");
  }
  if (!response.ok || !result || result.status !== true) {
    console.error("Paystack returned an unsuccessful response:", response.status);
    throw apiError(502, "The payment provider could not process the request.");
  }
  return result.data;
};

const withWalletTransaction = async (callback) => {
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(() => callback(session));
  } catch (error) {
    if (error.code === 20 || /transactions are only allowed on a replica set/i.test(error.message)) {
      throw apiError(503, "Wallet operations require MongoDB replica-set transaction support.");
    }
    throw error;
  } finally {
    await session.endSession();
  }
};

const verifyPaystackReference = async (reference, transaction) => {
  const providerTransaction = await paystackRequest(
    `/transaction/verify/${encodeURIComponent(reference)}`
  );
  if (
    providerTransaction.reference !== reference ||
    providerTransaction.amount !== transaction.amountKobo ||
    providerTransaction.currency !== "NGN"
  ) {
    throw apiError(409, "The payment details do not match this wallet top-up.");
  }
  return providerTransaction;
};

const settleTopup = async (reference, providerTransaction) => withWalletTransaction(async (session) => {
  const transaction = await WalletTransaction.findOne({ reference }).session(session);
  if (!transaction || transaction.type !== "topup") {
    throw apiError(404, "Wallet top-up was not found.");
  }
  if (transaction.status === "succeeded") {
    return { transaction: transaction.toObject(), alreadyProcessed: true };
  }
  if (transaction.status !== "pending") {
    throw apiError(409, "This wallet top-up is no longer pending.");
  }
  if (
    providerTransaction.status !== "success" ||
    providerTransaction.reference !== transaction.reference ||
    providerTransaction.amount !== transaction.amountKobo ||
    providerTransaction.currency !== "NGN"
  ) {
    throw apiError(409, "The payment has not been verified as successful.");
  }

  transaction.status = "succeeded";
  transaction.providerTransactionId = String(providerTransaction.id);
  await transaction.save({ session });

  const account = await WalletAccount.findByIdAndUpdate(
    transaction.account,
    { $inc: { balanceKobo: transaction.amountKobo } },
    { new: true, session }
  );
  if (!account) throw apiError(404, "The wallet account for this top-up no longer exists.");

  return {
    transaction: transaction.toObject(),
    balanceKobo: account.balanceKobo,
    alreadyProcessed: false,
  };
});

const findPatientRecord = async (patientRecordId) => {
  const query = { kind: "patients" };
  if (mongoose.isValidObjectId(patientRecordId)) {
    query.$or = [{ _id: patientRecordId }, { id: patientRecordId }];
  } else {
    query.id = patientRecordId;
  }
  return AdminResource.findOne(query).lean();
};

export const issueWalletCard = async (req, res, next) => {
  try {
    const patientRecordId = String(req.body.patientRecordId || "").trim();
    if (!patientRecordId) return res.status(400).json({ message: "Select a patient record." });

    const patient = await findPatientRecord(patientRecordId);
    if (!patient) return res.status(404).json({ message: "Patient record was not found." });

    const storedPatientId = String(patient.id || patient._id);
    const existing = await WalletAccount.findOne({ patientRecordId: storedPatientId }).lean();
    if (existing) {
      return res.status(200).json({ message: "This patient already has a hospital wallet card.", data: existing });
    }

    const account = await WalletAccount.create({
      patientRecordId: storedPatientId,
      cardNumber: `AVH-${randomBytes(12).toString("hex").toUpperCase()}`,
    });
    return res.status(201).json({ message: "Hospital wallet card issued.", data: account });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "A wallet card already exists for this patient." });
    }
    return next(error);
  }
};

export const getWalletAccounts = async (req, res, next) => {
  try {
    const requestedPage = Number.parseInt(req.query.page, 10);
    const requestedLimit = Number.parseInt(req.query.limit, 10);
    const page = Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
    const limit = Number.isInteger(requestedLimit)
      ? Math.min(Math.max(requestedLimit, 1), 100)
      : 50;
    const [accounts, total, issuedPatientRecordIds] = await Promise.all([
      WalletAccount.find()
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      WalletAccount.countDocuments(),
      WalletAccount.distinct("patientRecordId"),
    ]);
    const patientIds = [...new Set(accounts.map((account) => account.patientRecordId).filter(Boolean))];
    const objectIds = patientIds.filter((patientId) => mongoose.isValidObjectId(patientId));
    const patients = patientIds.length
      ? await AdminResource.find({
        kind: "patients",
        $or: [
          { id: { $in: patientIds } },
          { _id: { $in: objectIds } },
        ],
      }).select("id name patient_name patient email phone medical_record_number").lean()
      : [];
    const patientsById = new Map();
    patients.forEach((patient) => {
      const details = {
        name: patient.name || patient.patient_name || patient.patient || "",
        email: patient.email || "",
        phone: patient.phone || "",
        medicalRecordNumber: patient.medical_record_number || "",
      };
      patientsById.set(String(patient._id), details);
      if (patient.id) patientsById.set(String(patient.id), details);
    });

    return res.json({
      data: accounts.map((account) => {
        const patient = patientsById.get(String(account.patientRecordId)) || {};
        return {
          ...account,
          id: String(account._id),
          patientName: patient.name || "",
          patientEmail: patient.email || "",
          patientPhone: patient.phone || "",
          patientMedicalRecordNumber: patient.medicalRecordNumber || "",
        };
      }),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
      issuedPatientRecordIds,
    });
  } catch (error) {
    return next(error);
  }
};

export const getWalletTransactions = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.accountId)) return res.status(400).json({ message: "Invalid wallet account." });
    const account = await WalletAccount.findById(req.params.accountId).lean();
    if (!account) return res.status(404).json({ message: "Wallet account was not found." });
    const requestedLimit = Number(req.query.limit) || 100;
    const limit = Math.min(Math.max(requestedLimit, 1), 200);
    const transactions = await WalletTransaction.find({ account: account._id })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();
    return res.json({ data: transactions });
  } catch (error) {
    return next(error);
  }
};

export const updateWalletCardStatus = async (req, res, next) => {
  try {
    const { status } = req.body;
    if (!["active", "suspended"].includes(status)) {
      return res.status(400).json({ message: "Card status must be active or suspended." });
    }
    if (!mongoose.isValidObjectId(req.params.accountId)) return res.status(400).json({ message: "Invalid wallet account." });
    const account = await WalletAccount.findByIdAndUpdate(
      req.params.accountId,
      { status },
      { new: true, runValidators: true }
    ).lean();
    if (!account) return res.status(404).json({ message: "Wallet account was not found." });
    return res.json({ message: `Hospital card ${status}.`, data: account });
  } catch (error) {
    return next(error);
  }
};

export const initializeWalletTopup = async (req, res, next) => {
  try {
    const cardNumber = String(req.body.cardNumber || "").trim().toUpperCase();
    const email = String(req.body.email || "").trim().toLowerCase();
    const amountKobo = parseAmountToKobo(req.body.amount);
    if (!/^AVH-[A-F0-9]{24}$/.test(cardNumber)) {
      return res.status(400).json({ message: "Enter a valid hospital wallet card number." });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ message: "Enter a valid email address for the payment receipt." });
    }
    if (!amountKobo || amountKobo > getPaymentLimit("PAYSTACK_MAX_TOPUP_KOBO", 1_000_000_000)) {
      return res.status(400).json({ message: "Enter a valid amount within the allowed top-up limit." });
    }
    paystackSecret();

    const account = await WalletAccount.findOne({ cardNumber });
    if (!account || account.status !== "active") {
      return res.status(404).json({ message: "An active hospital wallet card was not found." });
    }

    const reference = `AVN-WAL-${randomUUID()}`;
    const transaction = await WalletTransaction.create({
      account: account._id,
      patientRecordId: account.patientRecordId,
      type: "topup",
      status: "pending",
      amountKobo,
      reference,
      provider: "paystack",
      description: "Patient wallet top-up",
    });
    const frontendOrigin = (process.env.CLIENT_URL || "http://localhost:5173").split(",")[0].trim();
    const callbackUrl = new URL("/wallet/payment-callback", frontendOrigin).toString();

    try {
      const checkout = await paystackRequest("/transaction/initialize", {
        email,
        amount: amountKobo,
        currency: "NGN",
        reference,
        callback_url: callbackUrl,
        metadata: {
          walletTransactionId: String(transaction._id),
          walletAccountId: String(account._id),
        },
      });
      let checkoutUrl;
      try {
        checkoutUrl = new URL(checkout.authorization_url);
      } catch {
        throw apiError(502, "The payment provider did not return a valid checkout URL.");
      }
      if (checkoutUrl.protocol !== "https:" || checkoutUrl.hostname !== "checkout.paystack.com") {
        throw apiError(502, "The payment provider did not return a checkout URL.");
      }
      return res.status(201).json({
        message: "Continue to the secure payment provider to complete your top-up.",
        authorizationUrl: checkoutUrl.toString(),
        reference,
      });
    } catch (error) {
      await WalletTransaction.updateOne(
        { _id: transaction._id, status: "pending" },
        { $set: { status: "failed" } }
      );
      throw error;
    }
  } catch (error) {
    return next(error);
  }
};

export const verifyWalletTopup = async (req, res, next) => {
  try {
    const reference = String(req.params.reference || "");
    const transaction = await WalletTransaction.findOne({ reference, type: "topup" }).lean();
    if (!transaction) return res.status(404).json({ message: "Wallet top-up was not found." });
    if (transaction.status !== "pending") {
      return res.json({
        data: {
          status: transaction.status,
          amountKobo: transaction.amountKobo,
          currency: transaction.currency,
        },
      });
    }

    const providerTransaction = await verifyPaystackReference(reference, transaction);
    if (providerTransaction.status === "success") {
      const result = await settleTopup(reference, providerTransaction);
      return res.json({
        data: {
          status: "succeeded",
          amountKobo: result.transaction.amountKobo,
          currency: result.transaction.currency,
        },
      });
    }
    if (["failed", "abandoned"].includes(providerTransaction.status)) {
      const failedTransaction = await WalletTransaction.findOneAndUpdate(
        { _id: transaction._id, status: "pending" },
        { $set: { status: "failed" } },
        { new: true }
      ).lean();
      const currentTransaction = failedTransaction || await WalletTransaction.findById(transaction._id).lean();
      if (!currentTransaction) return res.status(404).json({ message: "Wallet top-up was not found." });
      return res.json({
        data: {
          status: currentTransaction.status,
          amountKobo: currentTransaction.amountKobo,
          currency: currentTransaction.currency,
        },
      });
    }
    return res.json({ data: { status: "pending", amountKobo: transaction.amountKobo, currency: transaction.currency } });
  } catch (error) {
    return next(error);
  }
};

export const receivePaystackWebhook = async (req, res, next) => {
  try {
    const signature = req.get("x-paystack-signature");
    const secret = paystackSecret();
    if (!signature || !Buffer.isBuffer(req.rawBody)) {
      return res.status(400).json({ message: "Invalid payment webhook request." });
    }
    if (!verifyPaystackWebhookSignature(req.rawBody, signature, secret)) {
      return res.status(401).json({ message: "Invalid payment webhook signature." });
    }
    if (!["charge.success", "charge.failed"].includes(req.body?.event) || !req.body?.data?.reference) {
      return res.sendStatus(200);
    }

    const reference = String(req.body.data.reference);
    const transaction = await WalletTransaction.findOne({ reference, type: "topup" }).lean();
    if (!transaction || transaction.status === "succeeded") return res.sendStatus(200);
    const providerTransaction = await verifyPaystackReference(reference, transaction);
    if (providerTransaction.status === "success") {
      await settleTopup(reference, providerTransaction);
    } else if (["failed", "abandoned"].includes(providerTransaction.status)) {
      await WalletTransaction.updateOne(
        { reference, type: "topup", status: "pending" },
        { $set: { status: "failed" } }
      );
    }
    return res.sendStatus(200);
  } catch (error) {
    return next(error);
  }
};

const getOfficePaymentResult = async (transaction) => {
  const [account, invoice] = await Promise.all([
    WalletAccount.findById(transaction.account).lean(),
    AdminResource.findOne({ kind: "invoices", id: transaction.invoiceId }).lean(),
  ]);
  if (!account || !invoice) {
    throw apiError(500, "The completed office payment receipt could not be loaded.");
  }
  return {
    transaction,
    invoice,
    balanceKobo: account.balanceKobo,
  };
};

export const chargeWalletAtOffice = async (req, res, next) => {
  try {
    const accountId = req.params.accountId;
    const amountKobo = parseAmountToKobo(req.body.amount);
    const description = String(req.body.description || "").trim();
    const idempotencyKey = String(req.get("idempotency-key") || "").trim();
    if (!amountKobo || amountKobo > getPaymentLimit("MAX_OFFICE_CHARGE_KOBO", 1_000_000_000)) {
      return res.status(400).json({ message: "Enter a valid amount within the office payment limit." });
    }
    if (!description || description.length > 120) {
      return res.status(400).json({ message: "Enter a payment description of no more than 120 characters." });
    }
    if (!/^[A-Za-z0-9._:-]{12,100}$/.test(idempotencyKey)) {
      return res.status(400).json({ message: "A valid idempotency key is required." });
    }
    if (!mongoose.isValidObjectId(accountId)) return res.status(400).json({ message: "Invalid wallet account." });

    const existing = await WalletTransaction.findOne({ idempotencyKey }).lean();
    if (existing) {
      if (
        String(existing.account) !== accountId ||
        existing.amountKobo !== amountKobo ||
        existing.description !== description ||
        existing.type !== "office_payment"
      ) {
        return res.status(409).json({ message: "This payment request key has already been used." });
      }
      return res.json({ message: "This office payment was already processed.", data: await getOfficePaymentResult(existing) });
    }

    const account = await WalletAccount.findById(accountId).lean();
    if (!account) return res.status(404).json({ message: "Wallet account was not found." });
    const patient = await findPatientRecord(account.patientRecordId);
    if (!patient) return res.status(404).json({ message: "Patient record for this wallet was not found." });
    const patientName = patient.name || patient.patient_name || patient.patient || "";
    const reference = `AVN-POS-${randomUUID()}`;
    const invoiceId = `INV-${randomUUID().replace(/-/g, "").slice(0, 16).toUpperCase()}`;

    const result = await withWalletTransaction(async (session) => {
      const currentAccount = await WalletAccount.findOneAndUpdate(
        { _id: account._id, status: "active", balanceKobo: { $gte: amountKobo } },
        { $inc: { balanceKobo: -amountKobo } },
        { new: true, session }
      );
      if (!currentAccount) {
        const latest = await WalletAccount.findById(account._id).session(session).lean();
        if (!latest) throw apiError(404, "Wallet account was not found.");
        if (latest.status !== "active") throw apiError(409, "This hospital card is suspended.");
        throw apiError(409, "The wallet balance is insufficient for this payment.");
      }

      const [transaction] = await WalletTransaction.create([{
        account: account._id,
        patientRecordId: account.patientRecordId,
        type: "office_payment",
        status: "succeeded",
        amountKobo,
        reference,
        provider: "wallet",
        idempotencyKey,
        description,
        invoiceId,
        createdBy: String(req.user.id),
      }], { session });

      const [invoice] = await AdminResource.create([{
        kind: "invoices",
        id: invoiceId,
        patient_name: patientName,
        patient_id: String(account.patientRecordId),
        patient_email: patient.email?.trim().toLowerCase() || "",
        service_name: description,
        amount: amountKobo / 100,
        amountKobo,
        invoice_date: new Date().toISOString().slice(0, 10),
        status: "Paid",
        payment_method: "hospital_wallet",
        payment_reference: reference,
        wallet_account_id: String(account._id),
        paid_at: new Date().toISOString(),
      }], { session });

      return {
        transaction: transaction.toObject(),
        invoice: invoice.toObject(),
        balanceKobo: currentAccount.balanceKobo,
      };
    });
    return res.status(201).json({ message: "Office payment completed from the hospital wallet.", data: result });
  } catch (error) {
    if (error.code === 11000 && req.get("idempotency-key")) {
      try {
        const existing = await WalletTransaction.findOne({
          idempotencyKey: req.get("idempotency-key"),
        }).lean();
        if (existing && existing.type === "office_payment") {
          if (
            String(existing.account) !== req.params.accountId ||
            existing.amountKobo !== parseAmountToKobo(req.body.amount) ||
            existing.description !== String(req.body.description || "").trim()
          ) {
            return res.status(409).json({ message: "This payment request key has already been used." });
          }
          return res.json({ message: "This office payment was already processed.", data: await getOfficePaymentResult(existing) });
        }
      } catch (lookupError) {
        return next(lookupError);
      }
    }
    return next(error);
  }
};

export const refundOfficePayment = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.transactionId)) return res.status(400).json({ message: "Invalid wallet transaction." });
    const reason = String(req.body.reason || "").trim();
    if (!reason || reason.length > 250) {
      return res.status(400).json({ message: "Enter a refund reason of no more than 250 characters." });
    }
    const original = await WalletTransaction.findOne({
      _id: req.params.transactionId,
      type: "office_payment",
      status: "succeeded",
    }).lean();
    if (!original) return res.status(404).json({ message: "Completed office payment was not found." });
    if (original.refundedKobo > 0) {
      return res.status(409).json({ message: "This office payment has already been refunded." });
    }

    const refundReference = `AVN-REF-${randomUUID()}`;
    const refund = await withWalletTransaction(async (session) => {
      const current = await WalletTransaction.findOne({
        _id: original._id,
        type: "office_payment",
        status: "succeeded",
        refundedKobo: 0,
      }).session(session);
      if (!current) throw apiError(409, "This office payment has already been refunded.");

      const account = await WalletAccount.findByIdAndUpdate(
        current.account,
        { $inc: { balanceKobo: current.amountKobo } },
        { new: true, session }
      );
      if (!account) throw apiError(404, "Wallet account was not found.");

      const [refundTransaction] = await WalletTransaction.create([{
        account: current.account,
        patientRecordId: current.patientRecordId,
        type: "refund",
        status: "succeeded",
        amountKobo: current.amountKobo,
        reference: refundReference,
        provider: "wallet",
        description: `Refund: ${current.description}`.slice(0, 250),
        refundFor: current._id,
        refundReason: reason,
        createdBy: String(req.user.id),
      }], { session });

      current.refundedKobo = current.amountKobo;
      await current.save({ session });
      if (current.invoiceId) {
        await AdminResource.updateOne(
          { kind: "invoices", id: current.invoiceId },
          { $set: { status: "Refunded", refunded_at: new Date().toISOString(), refund_reference: refundReference } },
          { session }
        );
      }
      return { transaction: refundTransaction.toObject(), balanceKobo: account.balanceKobo };
    });
    return res.status(201).json({ message: "Office payment refunded to the hospital wallet.", data: refund });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "This office payment has already been refunded." });
    }
    return next(error);
  }
};
