import dotenv from "dotenv";
import nodemailer from "nodemailer";

dotenv.config({ path: "./.env" });

const emailPort = Number(process.env.EMAIL_PORT || 587);
const transporter = nodemailer.createTransport({
    host: process.env.EMAIL_HOST || "smtp.gmail.com",
    port: emailPort,
    secure: emailPort === 465,
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    }
});

// Send verification email
export const sendVerificationEmail = async (user, verificationLink) => {
    try {
        await transporter.sendMail({
            from: process.env.EMAIL_USER,
            to: user.email,
            subject: "Verify your Email",
            html: `
                <h2>Welcome ${user.userName}!</h2>
                <p>Please click the button below to verify your email.</p>
                <button><a href="${verificationLink}">Verify Email</a></button>
            `
        });
    } catch (error) {
        console.error("Error sending verification email:", error);
        throw error;
    }
};

export const sendAppointmentNotification = async (appointment) => {
    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
        throw new Error("SMTP credentials are not configured.");
    }

    const statusMessages = {
        Approved: "Your appointment request has been approved.",
        Scheduled: "Your appointment has been confirmed.",
        Rejected: "We are unable to accommodate your appointment request at this time. Please contact the hospital to discuss alternatives.",
        Cancelled: "Your appointment has been cancelled. Please contact the hospital if you need assistance.",
    };
    const subjectByStatus = {
        Approved: "Your appointment is approved",
        Scheduled: "Your appointment is confirmed",
        Rejected: "Update on your appointment request",
        Cancelled: "Your appointment has been cancelled",
    };
    const message = statusMessages[appointment.status];
    if (!message) throw new Error("This appointment status does not send a patient notification.");

    const details = [
        `Patient: ${appointment.patient_name}`,
        `Department: ${appointment.department}`,
        appointment.doctor_name ? `Clinician: ${appointment.doctor_name}` : null,
        appointment.service_name ? `Service: ${appointment.service_name}` : null,
        `Visit type: ${appointment.type}`,
        appointment.appointment_date ? `Date: ${appointment.appointment_date}` : null,
        appointment.appointment_time ? `Time: ${appointment.appointment_time}` : null,
    ].filter(Boolean);

    await transporter.sendMail({
        from: process.env.EMAIL_FROM || process.env.EMAIL_USER,
        to: appointment.email,
        subject: subjectByStatus[appointment.status],
        text: [
            `Hello ${appointment.patient_name},`,
            "",
            message,
            "",
            ...details,
            "",
            appointment.type === "Virtual"
                ? "The hospital will provide secure meeting instructions separately."
                : "Please arrive 15 minutes before your appointment.",
            "",
            "Avenor International Hospital",
        ].join("\n"),
    });
};