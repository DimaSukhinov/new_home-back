import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: number;
        email: string;
        userType: 'owner' | 'agent';
      };
    }
  }
}

export const authenticateUser = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Не авторизован' });
    }

    const token = authHeader.split(' ')[1];

    const decoded = jwt.verify(token, process.env.JWT_SECRET!) as {
      userId: number;
      exp: number;
    };

    if (Date.now() > decoded.exp * 1000) {
      return res.status(401).json({ error: 'Токен истёк' });
    }

    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: {
        id: true,
        email: true,
        userType: true,
        isVerified: true,
      },
    });

    if (!user || !user.isVerified) {
      return res.status(401).json({
        error: 'Пользователь не найден или email не подтверждён'
      });
    }

    req.user = {
      id: user.id,
      email: user.email,
      userType: user.userType,
    };

    next();
  } catch (error) {
    console.error('Ошибка аутентификации:', error);

    if (error instanceof jwt.TokenExpiredError) {
      return res.status(401).json({ error: 'Токен истёк' });
    }

    if (error instanceof jwt.JsonWebTokenError) {
      return res.status(401).json({ error: 'Неверный токен' });
    }

    return res.status(500).json({ error: 'Ошибка сервера при аутентификации' });
  }
};
