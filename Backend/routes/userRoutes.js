import express from "express"
import auth from "../middlewares/auth.js"
import upload from "../middlewares/uploadMiddleware.js"
import { 
    addUser, 
    loginUser, 
    adminLogin,
    registerAdmin,
    profile, 
    getAllUsers, 
    updateUser, 
    updatePassword,
    deleteUser, 
    verifyEmail, 
    refreshTokenRoute, 
    logoutUser,
    getLimitedUser, 
    getFilteredUsers, 
    sortUsers, 
    getPage } from "../controllers/userController.js"
import admin from "../middlewares/adminMiddleware.js"
import rateLimit from "express-rate-limit"

const Router = express.Router()
const adminRegistrationLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: { status: "failed", message: "Too many admin registration attempts. Please try again later." }
})

Router.route('/users')
    .get(auth, admin, getAllUsers)

Router.route('/register')
    .post(upload.single("image"), addUser)

Router.route('/login')
    .post(loginUser)

Router.route('/admin-login')
    .post(adminLogin)

Router.route('/admin-register')
    .post(adminRegistrationLimiter, registerAdmin)

Router.route('/profile')
    .get(auth, profile)

Router.route('/password')
    .patch(auth, updatePassword)

Router.route('/verify-email/:token')
    .get(verifyEmail)

Router.route('/:email')
    .patch(auth, updateUser)
    .delete(auth, deleteUser)

Router.route('/refresh-token')
.post(refreshTokenRoute)

Router.route('/logout')
.post(logoutUser)

Router.route('/users/limit')
.get(auth, admin, getLimitedUser)

Router.route('/users/filter')
.get(auth, admin, getFilteredUsers)

Router.route('/users/sort')
.get(auth, admin, sortUsers)

Router.route('/users/page')
.get(auth, admin, getPage)



export default Router

