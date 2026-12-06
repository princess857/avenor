import jwt from 'jsonwebtoken';
import { User } from "../models/userSchema.js";
import { sendVerificationEmail } from "../config/email.js";
import { accessToken as generateAccessToken, refreshToken as generateRefreshToken} from "../utils/jwt.js";
import AppError from '../errors/AppError.js';
import bcrypt from 'bcrypt'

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

        const verificationToken = generateAccessToken({ id: user._id, email: user.email })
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
        const decoded = jwt.verify(verificationToken, process.env.JWT_SECRET);

        // make the id of the user to be the decorded id 
        const user = await User.findById(decoded.id);

        if (!user) {
            return res.status(404).json({ message: "User not found." });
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

    
        // generate a login token for authorization 
        // const logToken = token({ id: user._id })

        // generate an access and refresh Token 

        const accessToken = generateAccessToken({ id: user.id })
        const refreshToken = generateRefreshToken({ id: user.id })

        // store token using the HttpOnly XSS(cross site scripting )
        res.cookie('refreshToken', refreshToken, {
            httpOnly: true,
            secure: process.env.NODE_ENV === "Production"? true : false,
            sameSite: "strict",
            maxAge: 7 * 24 * 60 * 60 * 1000  //changing 7days to milliseconds

        });


        // return a success response if user logged in successfully
        res.status(200).json({
            status: "success",
            message: "login successful",
            token: accessToken,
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

        const token = generateAccessToken({ id: user.id });
        return res.status(200).json({
            status: "success",
            token,
            data: {
                id: user.id,
                userName: user.userName,
                email: user.email,
                role: "super_administrator",
                image: user.image,
            },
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
            data: user
        })
    } catch (err) {
        res.status(500).json({
            status: "failed",
            message: `internal server error : ${err}`
        })
    }
}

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

export const refreshTokenRoute = (req,res)=>{
    const token = req.cookies.refreshToken

    if(!token) return res.sendStatus(401);
    

    jwt.verify(token, process.env.JWT_SECRET, (err, user)=>{
            if(err) return res.sendStatus(403);

            const accessToken = generateAccessToken(user); //generates a new accessToken

            res.json({
                accessToken   //send the updated access token in the response 
            })
        })
}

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
