import express from "express";
import rateLimit from "express-rate-limit";
import auth from "../middlewares/auth.js";
import admin from "../middlewares/adminMiddleware.js";
import {
  createAppointment,
  createContactMessage,
  createNewsletterSubscription,
  createAdminResource,
  deleteAdminResource,
  getAdminResources,
  getAdminStats,
  getPatientPortalData,
  linkPatientPortalAccount,
  getPublicResource,
  updateAdminResource,
} from "../controllers/apiController.js";
import {
  chargeWalletAtOffice,
  getWalletAccounts,
  getWalletTransactions,
  initializeWalletTopup,
  issueWalletCard,
  receivePaystackWebhook,
  refundOfficePayment,
  updateWalletCardStatus,
  verifyWalletTopup,
} from "../controllers/walletController.js";
import {
  createTelemedicineSession,
  getTelemedicineToken,
  updateTelemedicineSession,
  getTelemedicineSession,
  listTelemedicineSessions,
} from "../controllers/telemedicineController.js";

const router = express.Router();
const walletTopupLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many payment attempts. Please try again later." },
});
const walletVerificationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many payment verification attempts. Please try again later." },
});
const publicResourceLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many public directory requests. Please try again later." },
});

router.post("/public/appointments", createAppointment);
router.post("/public/contact", createContactMessage);
router.post("/public/newsletter", createNewsletterSubscription);
router.get("/public/resources/:resource", publicResourceLimiter, getPublicResource);
router.get("/patient-portal/me", auth, getPatientPortalData);
router.post("/patient-portal/link", auth, linkPatientPortalAccount);

router.post("/telemedicine/sessions", auth, admin, createTelemedicineSession);
router.get("/telemedicine/sessions", auth, listTelemedicineSessions);
router.get("/telemedicine/sessions/:sessionId", auth, getTelemedicineSession);
router.get("/telemedicine/sessions/:sessionId/token", auth, getTelemedicineToken);
router.patch("/telemedicine/sessions/:sessionId", auth, admin, updateTelemedicineSession);

router.post("/public/wallet/topups", walletTopupLimiter, initializeWalletTopup);
router.get("/public/wallet/topups/:reference/verify", walletVerificationLimiter, verifyWalletTopup);
router.post("/payments/paystack/webhook", receivePaystackWebhook);
router.get("/admin/stats", auth, admin, getAdminStats);
router.get("/admin/wallet/accounts", auth, admin, getWalletAccounts);
router.post("/admin/wallet/accounts", auth, admin, issueWalletCard);
router.get("/admin/wallet/accounts/:accountId/transactions", auth, admin, getWalletTransactions);
router.patch("/admin/wallet/accounts/:accountId/status", auth, admin, updateWalletCardStatus);
router.post("/admin/wallet/accounts/:accountId/charges", auth, admin, chargeWalletAtOffice);
router.post("/admin/wallet/transactions/:transactionId/refund", auth, admin, refundOfficePayment);
router.route("/admin/resources/:resource")
  .get(auth, admin, getAdminResources)
  .post(auth, admin, createAdminResource);
router.route("/admin/resources/:resource/:id")
  .patch(auth, admin, updateAdminResource)
  .delete(auth, admin, deleteAdminResource);

export default router;
