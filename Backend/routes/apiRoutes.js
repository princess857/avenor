import express from "express";
import auth from "../middlewares/auth.js";
import admin from "../middlewares/adminMiddleware.js";
import {
  createAppointment,
  createContactMessage,
  createAdminResource,
  deleteAdminResource,
  getAdminResources,
  getAdminStats,
  updateAdminResource,
} from "../controllers/apiController.js";

const router = express.Router();

router.post("/public/appointments", createAppointment);
router.post("/public/contact", createContactMessage);
router.get("/admin/stats", auth, admin, getAdminStats);
router.route("/admin/resources/:resource")
  .get(auth, admin, getAdminResources)
  .post(auth, admin, createAdminResource);
router.route("/admin/resources/:resource/:id")
  .patch(auth, admin, updateAdminResource)
  .delete(auth, admin, deleteAdminResource);

export default router;
