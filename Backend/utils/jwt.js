import jwt from "jsonwebtoken"

const getSecret = () => {
    if (!process.env.JWT_SECRET) {
        throw new Error("JWT_SECRET is not configured.")
    }
    return process.env.JWT_SECRET
}

const signToken = (payload, tokenType, expiresIn) => jwt.sign(
    { ...payload, tokenType },
    getSecret(),
    { expiresIn: /^\d+$/.test(expiresIn) ? Number(expiresIn) : expiresIn }
)

const verifyToken = (token, expectedType) => {
    const payload = jwt.verify(token, getSecret())
    if (typeof payload === "string" || payload.tokenType !== expectedType) {
        throw new jwt.JsonWebTokenError("Invalid token type.")
    }
    return payload
}

export const accessToken = (payload) => signToken(
    payload,
    "access",
    process.env.JWT_ACCESS_EXPIRES_IN || "15m"
)

export const refreshToken = (payload) => signToken(
    payload,
    "refresh",
    process.env.JWT_REFRESH_EXPIRES_IN || "7d"
)

export const emailVerificationToken = (payload) => signToken(
    payload,
    "email_verification",
    process.env.JWT_EMAIL_VERIFICATION_EXPIRES_IN || "24h"
)

export const verifyAccessToken = (token) => verifyToken(token, "access")
export const verifyRefreshToken = (token) => verifyToken(token, "refresh")
export const verifyEmailVerificationToken = (token) => verifyToken(token, "email_verification")

export const verifyLegacyEmailVerificationToken = (token) => {
    const payload = jwt.verify(token, getSecret())
    if (typeof payload === "string" || payload.tokenType !== undefined) {
        throw new jwt.JsonWebTokenError("Invalid legacy verification token.")
    }
    return payload
}
