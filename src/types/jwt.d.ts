import {Request} from 'express'

declare global {
  namespace Express {
    interface Request {
      userId?: number
    }
  }
}

declare module 'jsonwebtoken' {
  interface JwtPayload {
    userId: number
    purpose?: string
  }
}
