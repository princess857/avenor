import { User } from "../models/userSchema.js";
import { sendVerificationEmail } from "../config/email.js";
import {
    accessToken as generateAccessToken,
    emailVerificationToken,
    refreshToken as generateRefreshToken,
    verifyEmailVerificationToken,
    verifyLegacyEmailVerificationToken,
    verifyRefreshToken,
} from "../utils/jwt.js";
import bcrypt from 'bcrypt'
import { timingSafeEqual } from 'node:crypto'

const refreshCookieOptions = () => ({
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: "/api/v1/user",
});

const clearRefreshCookie = (res) => {
    const { maxAge, ...options } = refreshCookieOptions();
    res.clearCookie("refreshToken", options);
};

const createSessionTokens = (user, res) => {
    const id = user.id;
    const refresh = generateRefreshToken({ id });
    res.cookie("refreshToken", refresh, refreshCookieOptions());
    return {
        accessToken: generateAccessToken({ id }),
        data: {
            id,
            userName: user.userName,
            email: user.email,
            role: user.role === "admin" ? "super_administrator" : user.role,
            image: user.image,
        },
    };
};

export const registerAdmin = async (req, res) => {
    const configuredKey = process.env.ADMIN_REGISTRATION_KEY;
    if (!configuredKey || Buffer.byteLength(configuredKey) < 32) {
        return res.status(503).json({
            status: "failed",
            message: "Admin registration is not configured with a secure setup key."
        });
    }

    const suppliedKey = req.get("x-admin-registration-key") || "";
    const expectedKeyBuffer = Buffer.from(configuredKey);
    const suppliedKeyBuffer = Buffer.from(suppliedKey);
    if (expectedKeyBuffer.length !== suppliedKeyBuffer.length ||
        !timingSafeEqual(expectedKeyBuffer, suppliedKeyBuffer)) {
        return res.status(403).json({
            status: "failed",
            message: "Invalid admin setup key."
        });
    }

    try {
        if (await User.exists({ role: "admin" })) {
            return res.status(403).json({
                status: "failed",
                message: "Admin registration is closed."
            });
        }

        const { userName, email, password, confirmPassword } = req.body;
        if (!userName?.trim() || !email?.trim() || !password) {
            return res.status(400).json({
                status: "failed",
                message: "Name, email, and password are required."
            });
        }
        if (password !== confirmPassword) {
            return res.status(400).json({
                status: "failed",
                message: "Passwords do not match."
            });
        }

        const normalizedEmail = email.trim().toLowerCase();
        if (await User.exists({ email: normalizedEmail })) {
            return res.status(409).json({
                status: "failed",
                message: "An account with this email already exists."
            });
        }

        const user = await User.create({
            userName: userName.trim(),
            email: normalizedEmail,
            password,
            role: "admin",
            isVerified: true
        });

        return res.status(201).json({
            status: "success",
            message: "Admin account created successfully.",
            data: {
                id: user.id,
                userName: user.userName,
                email: user.email,
                role: "super_administrator"
            }
        });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                status: "failed",
                message: "An account with this email already exists."
            });
        }
        if (error.name === "ValidationError") {
            return res.status(400).json({
                status: "failed",
                message: Object.values(error.errors).map((validationError) => validationError.message).join(" ")
            });
        }
        console.error("Admin registration failed:", error);
        return res.status(500).json({
            status: "failed",
            message: process.env.NODE_ENV === "development" && error instanceof Error
                ? error.message
                : "Unable to create the admin account."
        });
    }
};

export const addUser = async (req, res) => {
    try {
        const { userName, email, password, confirmPassword } = req.body;
        const image = req.file?.secure_url || req.file?.path || req.body.image || "";

        if (!userName?.trim() || !email?.trim() || !password) {
            return res.status(400).json({ status: "fail", message: "Name, email, and password are required." });
        }
        if (password !== confirmPassword) {
            return res.status(400).json({ status: "fail", message: "Passwords do not match" });
        }

        const findUser = await User.findOne({ email: email.trim().toLowerCase() })

        if (findUser) {
            return res.status(400).json({ status: "fail", message: "User already exists" });
        }

        const user = await User.create({
            image,
            userName,
            email: email.trim().toLowerCase(),
            role: "user",
            password
        })

        const verificationToken = emailVerificationToken({ id: user._id, email: user.email })
        const verificationLink = `${process.env.CLIENT_URL || "http://localhost:5173"}/verify-email/${verificationToken}`

        await User.findByIdAndUpdate(user._id, { verificationToken })

        try {
            await sendVerificationEmail(user, verificationLink)
        } catch (emailError) {
            console.warn("Verification email could not be sent, marking user as verified for local development.", emailError);
            user.isVerified = true;
            await user.save();
        }

        if (process.env.NODE_ENV !== "production" && !user.isVerified) {
            user.isVerified = true;
            await user.save();
        }

        res.status(201).json({
            status: "success",
            message: "user registered successfully.",
            data: {
                id: user.id,
                userName: user.userName,
                email: user.email,
                role: user.role,
                image: user.image,
            }
        })
    } catch (err) {
        res.status(501).json({
            status: "failed",
            message: `unable to register user error: ${err}`
        })
    }
}



// email verification controller
export const verifyEmail = async (req, res) => {
    try {
        // get the request token from req.params
        const { token: verificationToken } = req.params;
        // decode the token(encrypted server token and client token)
        let decoded;
        try {
            decoded = verifyEmailVerificationToken(verificationToken);
        } catch {
            decoded = verifyLegacyEmailVerificationToken(verificationToken);
        }

        // make the id of the user to be the decorded id 
        const user = await User.findById(decoded.id);

        if (!user) {
            return res.status(404).json({ message: "User not found." });
        }
        if (user.verificationToken !== verificationToken) {
            return res.status(400).json({ status: "fail", message: "Invalid or expired token." });
        }

        user.isVerified = true;
        user.verificationToken = undefined;
        await user.save();

        return res.redirect(`${process.env.CLIENT_URL || "http://localhost:5173"}/login`);
    } catch (error) {
        return res.status(400).json({ status: "fail", message: "Invalid or expired token." })
    }
};

// login User
export const loginUser = async (req, res) => {
    try {

        // get email and password from the request body
        const { email, password } = req.body;
        //check if email exist in the database 
        if (!email || !password) {
            return res.status(400).json({ status: "fail", message: "Email and password are required." })
        }
        const user = await User.findOne({ email: email.trim().toLowerCase() })


        // return an error response if user doies not exist 
        if (!user) {
            return res.status(404).json({ status: "fail", message: "invalid Email or Password" })
        }

        // return error if user is not verified (only enforced in production;
        // in development accounts are auto-verified at registration)
        if (!user.isVerified && process.env.NODE_ENV === "production") {
            return res.status(403).json({
                status: "failed",
                message: "please verify your email before logging in"
            })
        }

        // compare the password in the database(hashed password and the password the user inputed)
        const comparePassword = await bcrypt.compare(password, user.password)

        // return an error if the passwords does  not match 
        if (!comparePassword) {
            return res.status(403).json({
                status: "failed",
                message: "invalid email or password"
            })
        }

    
        const session = createSessionTokens(user, res);
        res.status(200).json({
            status: "success",
            message: "login successful",
            ...session,
        })
    } catch (err) {
        res.status(501).json({
            status: "failed",
            message: `Unable to login error: ${err}`
        })
    }
}

export const adminLogin = async (req, res) => {
    try {
        const { email, password } = req.body;
        if (!email || !password) {
            return res.status(400).json({ status: "fail", message: "Email and password are required." });
        }

        const user = await User.findOne({ email: email.trim().toLowerCase() });
        if (!user || user.role !== "admin" || !(await bcrypt.compare(password, user.password))) {
            return res.status(401).json({ status: "fail", message: "Invalid email or password." });
        }

        const session = createSessionTokens(user, res);
        return res.status(200).json({
            status: "success",
            ...session,
        });
    } catch (error) {
        return res.status(500).json({ status: "failed", message: "Unable to sign in." });
    }
};

// profile controller
export const profile = (req, res) => {
    res.status(200).json({
        status: "success",
        data: {
            id: req.user.id,
            userName: req.user.userName,
            email: req.user.email,
            role: req.user.role === "admin" ? "super_administrator" : req.user.role,
            image: req.user.image,
        },
    })
}

// get all users
export const getAllUsers = async (req, res) => {
    try {
        const user = await User.find({})
        .select("-password")

        res.status(200).json({
            status: "success",
            message: "all users retrieved",
            data: user
        })
    } catch (err) {
        res.status(404).json({
            status: "failed",
            message: `unable to get users ${err}`
        })
    }
}

// updating a user using by email
export const updateUser = async (req, res) => {
    try {
        const { email } = req.params;
        const isAdmin = req.user.role === "admin";
        if (!isAdmin && req.user.email !== email.toLowerCase()) {
            return res.status(403).json({ status: "failed", message: "You can only update your own account." });
        }

        const updateData = {};
        for (const field of ["userName", "image"]) {
            if (req.body[field] !== undefined) updateData[field] = req.body[field];
        }
        if (Object.keys(updateData).length === 0) {
            return res.status(400).json({ status: "failed", message: "No editable profile fields were provided." });
        }

        const user = await User.findOneAndUpdate(
            { email: email.toLowerCase() },
            updateData,
            { new: true }
        ).select("-password")

        if (!user) {
            return res.status(404).json({
                status: "failed",
                message: `User with the email: ${email} not found`
            })
        }

        res.status(200).json({
            status: "success",
            message: `User with the email: ${email} updated successfully`,
            data: {
                id: user.id,
                userName: user.userName,
                email: user.email,
                role: user.role === "admin" ? "super_administrator" : user.role,
                image: user.image,
            }
        })
    } catch (err) {
        res.status(500).json({
            status: "failed",
            message: `internal server error : ${err}`
        })
    }
}

export const updatePassword = async (req, res) => {
    try {
        const { currentPassword, newPassword, confirmPassword } = req.body;
        if (!currentPassword || !newPassword || !confirmPassword) {
            return res.status(400).json({ status: "failed", message: "Current password, new password, and confirmation are required." });
        }
        if (newPassword !== confirmPassword) {
            return res.status(400).json({ status: "failed", message: "New passwords do not match." });
        }
        if (!(await bcrypt.compare(currentPassword, req.user.password))) {
            return res.status(400).json({ status: "failed", message: "Current password is incorrect." });
        }

        req.user.password = newPassword;
        await req.user.save();
        return res.status(200).json({ status: "success", message: "Password updated successfully." });
    } catch (error) {
        if (error.name === "ValidationError") {
            return res.status(400).json({
                status: "failed",
                message: Object.values(error.errors).map((validationError) => validationError.message).join(" ")
            });
        }
        console.error("Password update failed:", error);
        return res.status(500).json({ status: "failed", message: "Unable to update password." });
    }
};

export const deleteUser = async (req, res) => {
    try {
        const { email } = req.params;
        const isAdmin = req.user.role === "admin";
        if (!isAdmin && req.user.email !== email.toLowerCase()) {
            return res.status(403).json({ status: "failed", message: "You can only delete your own account." });
        }
        if (isAdmin && req.user.email === email.toLowerCase()) {
            return res.status(400).json({ status: "failed", message: "An administrator cannot delete their own account." });
        }

        const user = await User.findOneAndDelete({ email: email.toLowerCase() });
        if (!user) {
            return res.status(404).json({
                status: "failed",
                message: `user with the email: ${email} not found`
            })
        }

        res.status(200).json({
            status: "success",
            message: `user with the ${email} deleted`
        })
    } catch (err) {
        res.status(500).json({
            status: "failed",
            message: `internal server error ${err}`
        })
    }
}

export const refreshTokenRoute = async (req, res) => {
    const token = req.cookies?.refreshToken;
    if (!token) {
        clearRefreshCookie(res);
        return res.status(401).json({ status: "failed", message: "Refresh token not found." });
    }

    let payload;
    try {
        payload = verifyRefreshToken(token);
    } catch {
        clearRefreshCookie(res);
        return res.status(401).json({ status: "failed", message: "Invalid or expired refresh token." });
    }

    try {
        const user = await User.findById(payload.id);
        if (!user) {
            clearRefreshCookie(res);
            return res.status(401).json({ status: "failed", message: "Refresh token user no longer exists." });
        }

        return res.status(200).json({
            status: "success",
            ...createSessionTokens(user, res),
        });
    } catch (error) {
        console.error("Token refresh failed:", error);
        return res.status(500).json({ status: "failed", message: "Unable to refresh the session." });
    }
};

export const logoutUser = (_req, res) => {
    clearRefreshCookie(res);
    return res.status(204).end();
};

// request query
// get limited users
export const getLimitedUser = async (req, res) => {
    try {

        // getting request query from the url
        const limit = Number(req.query.limit) || 10;
        const user = await User.find({})
        .select("-password")
        .limit(limit)



        res.status(200).json({
            status: "success",
            message: "all users retrieved",
            data: user
        })
    } catch (err) {
        res.status(500).json({
            status: "failed",
            message: `unable to get users ${err}`
        })
    }
}


export const getFilteredUsers = async (req, res) => {
    try {

        // getting request query from the url
        const {username} = req.query
        const limit = Number(req.query.limit) || 2;
        
    //    const user = await User.find({$e: {price: price}})
            
        const user = await User.find({userName: {$regex: username, $options: 'i'}})
        .select("-password")
        .limit(limit)
        
        if(!user) return res.sendStatus(404)

        res.status(200).json({
            status: "success",
            message: "all users retrieved",
            data: user
        })
    } catch (err) {
        res.status(500).json({
            status: "failed",
            message: `unable to get users ${err}`
        })
    }
}

    // sorting
export const sortUsers = async (req, res) => {
    try {
        const { sort } = req.query;
        const limit = Number(req.query.limit) || 10;

        let query = User.find({})
        .select("-password")
        .limit(limit);

        if (sort === "userName") {
            query = query.sort({ userName: 1 }); // Ascending: A → Z
        }

        if (sort === "-userName") {
            query = query.sort({ userName: -1 }); // Descending: Z → A
        }

        const users = await query;

        res.status(200).json({
            status: "success",
            message: `${limit} users retrieved successfully`,
            data: users
        });

    } catch (err) {
        res.status(500).json({
            status: "failed",
            message: `Unable to get users: ${err.message}`
        });
    }
};
    // pagination

    export const getPage = async (req,res) =>{
        // page = 2
        // limit = 10
        // skip = (page - 1) * limit
        // skip =(2-1) * 10

        try{
            const page = Number(req.query.page) || 1;
            const limit = Number(req.query.limit) || 2;
            const skip = (page - 1) * limit;

            const users = await User.find({})
            .limit(limit)
            .skip(skip)

            if(!users) return res.sendStatus(404)

             res.status(200).json({
            status: "success",
            message: `${limit} users retrieved successfully`,
            data: users
        });


        }catch(err){
            res.status(500).json({
            status: "failed",
            message: `Unable to get users: ${err.message}`
        });
        }
        
    }
