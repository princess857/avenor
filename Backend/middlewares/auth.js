import { User } from '../models/userSchema.js';
import { verifyAccessToken } from '../utils/jwt.js'

const auth = async (req, res, next) => {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({
            status: 'failed',
            message: 'authorization token not found'
        })
    }

    const token = authHeader.split(' ')[1];

    if(!token){
        return res.status(401).json({
            status: 'failed',
            message: 'authorization token not found'
        })
    }

    let verified;
    try {
        verified = verifyAccessToken(token)
    } catch (error) {
        return res.status(401).json({
            status: 'failed',
            message: 'invalid or expired token'
        })
    }

    try {
        const user = await User.findById(verified.id || verified._id)
        if (!user) {
            return res.status(401).json({
                status: 'failed',
                message: 'unauthorized token, unable to find user'
            })
        }

        req.user = user;
        next()
    } catch (error) {
        next(error)
    }
}

export default auth;