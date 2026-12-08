import { createVideoRoom, createMeetingToken, getRoomUrl, isConfigured } from "../services/dailyService.js";
import AdminResource from "../models/AdminResource.js";
import { auditEntry, findRecord } from "../utils/adminResourceHelpers.js";

const hasLinkedPatientAccess = async (session, user) => {
  if (!user?.isVerified || !user.id || !user.email || !session.patient_id) return false;
  const patient = await findRecord("patients", String(session.patient_id));
  return Boolean(
    patient &&
    String(patient.portal_user_id) === String(user.id) &&
    patient.email?.trim().toLowerCase() === user.email.trim().toLowerCase()
  );
};

export const createTelemedicineSession = async (req, res, next) => {
  try {
    if (!isConfigured()) {
      return res.status(503).json({ message: "Video calling service not configured." });
    }

    const { appointmentId } = req.body;
    if (!appointmentId) {
      return res.status(400).json({ message: "Appointment ID is required." });
    }

    const appointment = await findRecord("appointments", appointmentId);
    if (!appointment) {
      return res.status(404).json({ message: "Appointment not found." });
    }

    if (appointment.type !== "Virtual") {
      return res.status(400).json({ message: "Only virtual appointments can have video sessions." });
    }

    if (!["Approved", "Scheduled"].includes(appointment.status)) {
      return res.status(400).json({ message: "Appointment must be approved or scheduled." });
    }

    const existingSession = await AdminResource.findOne({
      kind: "telemedicine_sessions",
      appointment_id: String(appointment.id || appointment._id),
    });

    if (existingSession && ["Completed", "In Progress"].includes(existingSession.status)) {
      return res.status(409).json({ message: "Session already completed or in progress." });
    }

    const roomName = `avenor-${appointmentId}-${Date.now()}`;
    const room = await createVideoRoom(roomName, {
      properties: {
        enable_prejoin_ui: true,
        enable_knocking: true,
        start_video_off: true,
        start_audio_off: false,
        lang: "en",
      },
    });

    const meetingUrl = getRoomUrl(roomName);

    let telemedicineSession;
    if (existingSession) {
      existingSession.room_name = roomName;
      existingSession.meeting_url = meetingUrl;
      existingSession.status = "Scheduled";
      existingSession.updated_by = String(req.user.id);
      existingSession.change_history = [
        ...(existingSession.change_history || []),
        auditEntry("room recreated", req.user.id, ["room_name", "meeting_url"]),
      ];
      await existingSession.save();
      telemedicineSession = existingSession;
    } else {
      const sessionId = `TM-${appointmentId}`;
      telemedicineSession = await AdminResource.create({
        kind: "telemedicine_sessions",
        id: sessionId,
        appointment_id: String(appointment.id || appointment._id),
        patient_id: appointment.patient_id,
        patient_name: appointment.patient_name,
        patient_email: appointment.email,
        provider_name: appointment.doctor_name || "Hospital clinical team",
        scheduled_at: `${appointment.appointment_date}T${appointment.appointment_time || "00:00"}`,
        room_name: roomName,
        meeting_url: meetingUrl,
        status: "Scheduled",
        created_by: String(req.user.id),
        updated_by: String(req.user.id),
        change_history: [auditEntry("created with video room", req.user.id, ["room_name", "meeting_url"])],
      });
    }

    return res.status(201).json({
      message: "Telemedicine session created with video room.",
      data: {
        sessionId: telemedicineSession.id,
        roomName: roomName,
        meetingUrl: meetingUrl,
        scheduledAt: telemedicineSession.scheduled_at,
        status: telemedicineSession.status,
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const getTelemedicineToken = async (req, res, next) => {
  try {
    if (!isConfigured()) {
      return res.status(503).json({ message: "Video calling service not configured." });
    }

    const { sessionId } = req.params;
    const session = await findRecord("telemedicine_sessions", sessionId);
    if (!session) {
      return res.status(404).json({ message: "Telemedicine session not found." });
    }

    const userRole = req.user.role;
    const userId = req.user.id;
    const userName = req.user.userName || req.user.email;

    let isOwner = false;
    if (userRole === "admin") {
      isOwner = true;
    } else if (userRole === "user" && await hasLinkedPatientAccess(session, req.user)) {
      isOwner = false;
    } else {
      return res.status(403).json({ message: "Not authorized to join this session." });
    }

    const token = await createMeetingToken(
      session.room_name,
      userId,
      userName,
      isOwner,
      120
    );

    return res.json({
      token: token.token,
      meetingUrl: session.meeting_url,
      roomName: session.room_name,
      isOwner,
      sessionStatus: session.status,
    });
  } catch (error) {
    return next(error);
  }
};

export const updateTelemedicineSession = async (req, res, next) => {
  try {
    const { sessionId } = req.params;
    const { status } = req.body;

    const session = await findRecord("telemedicine_sessions", sessionId);
    if (!session) {
      return res.status(404).json({ message: "Telemedicine session not found." });
    }

    const validStatuses = ["Scheduled", "In Progress", "Completed", "Cancelled"];
    if (status && !validStatuses.includes(status)) {
      return res.status(400).json({ message: "Invalid status." });
    }

    const previousStatus = session.status;
    if (status) {
      session.status = status;
    }

    session.updated_by = String(req.user.id);
    session.change_history = [
      ...(session.change_history || []),
      auditEntry("status updated", req.user.id, ["status"]),
    ];

    await session.save();

    return res.json({
      message: "Telemedicine session updated.",
      data: {
        sessionId: session.id,
        status: session.status,
        previousStatus,
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const getTelemedicineSession = async (req, res, next) => {
  try {
    const { sessionId } = req.params;
    const session = await findRecord("telemedicine_sessions", sessionId);
    if (!session) {
      return res.status(404).json({ message: "Telemedicine session not found." });
    }

    const userRole = req.user.role;
    const userId = req.user.id;

    if (userRole === "user" && !(await hasLinkedPatientAccess(session, req.user))) {
      return res.status(403).json({ message: "Not authorized to view this session." });
    }
    if (userRole !== "user" && userRole !== "admin") {
      return res.status(403).json({ message: "Not authorized to view this session." });
    }

    return res.json({
      data: {
        sessionId: session.id,
        appointmentId: session.appointment_id,
        patientName: session.patient_name,
        providerName: session.provider_name,
        scheduledAt: session.scheduled_at,
        meetingUrl: session.meeting_url,
        roomName: session.room_name,
        status: session.status,
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const listTelemedicineSessions = async (req, res, next) => {
  try {
    const userRole = req.user.role;
    const userId = req.user.id;

    let query = { kind: "telemedicine_sessions" };
    if (userRole === "user") {
      if (!req.user.isVerified || !req.user.email) {
        return res.json({ data: [] });
      }
      const patient = await AdminResource.findOne({
        kind: "patients",
        portal_user_id: String(userId),
        email: req.user.email.trim().toLowerCase(),
      }).select("id _id").lean();
      if (!patient) return res.json({ data: [] });
      query.patient_id = String(patient.id || patient._id);
    } else if (userRole !== "admin") {
      return res.status(403).json({ message: "Not authorized to view telemedicine sessions." });
    }

    const sessions = await AdminResource.find(query)
      .sort({ scheduled_at: -1 })
      .limit(50)
      .lean();

    return res.json({
      data: sessions.map((s) => ({
        sessionId: s.id,
        appointmentId: s.appointment_id,
        patientName: s.patient_name,
        providerName: s.provider_name,
        scheduledAt: s.scheduled_at,
        meetingUrl: s.meeting_url,
        roomName: s.room_name,
        status: s.status,
      })),
    });
  } catch (error) {
    return next(error);
  }
};