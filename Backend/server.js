import dotenv from "dotenv"
import errorMiddleware from "./middlewares/errorMiddleware.js";

dotenv.config({
    path: "./.env"
})

import express from "express"
import userRouter from "./routes/userRoutes.js"
import morgan from "morgan"
import connect from "./utils/db.js"
import cors from "cors"
import cookieParser from "cookie-parser"
import rateLimit from "express-rate-limit"
import uploadRoutes from "./routes/uploadRoutes.js";
import apiRoutes from "./routes/apiRoutes.js";

const app = express();
const allowedOrigins = process.env.FRONTEND_ORIGINS || process.env.CLIENT_URL
    ? (process.env.FRONTEND_ORIGINS || process.env.CLIENT_URL).split(",").map((origin) => origin.trim())
    : ["http://localhost:5173", "http://127.0.0.1:5173"];

app.use(cors({
    origin: allowedOrigins,
    credentials: true,
}));



app.use(express.urlencoded({ extended: true }))

const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,  // time in milliseconds
    max: 100,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => req.method === "GET" && req.path.startsWith("/api/v1/public/resources/"),
    handler: (_req, res) => {
        res.status(429).json({ message: "Too many requests, please try again later." });
    },
})
// this is used to retrieve or parse the data in the request body
app.use(express.json({
    limit: "1mb",
    verify: (req, _res, body) => {
        req.rawBody = Buffer.from(body)
    },
}))
app.use(morgan('dev'))
app.use(cookieParser())
app.use(limiter)
app.get("/api/health", (_req, res) => {
    res.status(200).json({ status: "ok" });
});
app.use("/api/v1/user", userRouter)
app.use("/api/v1/files", uploadRoutes);
app.use("/api/v1", apiRoutes);
app.use(errorMiddleware);



connect();
// creating a server using express
let PORT = process.env.PORT || 5000
app.listen(PORT, ()=>{
    console.log(`Server connected on port: ${PORT}`)
})


