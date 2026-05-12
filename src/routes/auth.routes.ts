import {Router} from 'express'
import {PrismaClient} from '@prisma/client'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import crypto from 'crypto'
import {z} from 'zod'
import {sendPasswordResetEmail, sendVerificationEmail} from '../services/emailServices'

const prisma = new PrismaClient()
const router = Router()

const JWT_SECRET = process.env.JWT_SECRET as string;
if (!JWT_SECRET) {
  throw new Error('JWT_SECRET is not defined in environment variables');
}

const VERIFY_TOKEN_EXPIRES = parseInt(process.env.VERIFY_TOKEN_EXPIRES || '3600000')

const generateCode = () => crypto.randomInt(100000, 999999).toString()

// Регистрация с отправкой кода подтверждения
// @ts-ignore
router.post('/register', async (req, res) => {
  const registerSchema = z.object({
    email: z.string().email(),
    phoneNumber: z.string().min(10),
    password: z.string().min(8),
    name: z.string().optional(),
    surname: z.string().optional(),
    userType: z.enum(['owner', 'agent']),
  })

  try {
    const {
      email,
      phoneNumber,
      password,
      name,
      surname,
      userType
    } = registerSchema.parse(req.body)

    // Проверка существующего пользователя
    const existingUser = await prisma.user.findFirst({
      where: {OR: [{email}, {phoneNumber}]}
    })
    if (existingUser) {
      return res.status(400).json({error: 'Email или телефон уже используются'})
    }

    const hashedPassword = await bcrypt.hash(password, 12)
    const verificationCode = generateCode()

    const user = await prisma.user.create({
      data: {
        email,
        phoneNumber,
        password: hashedPassword,
        name,
        surname,
        userType,
        verifyToken: await bcrypt.hash(verificationCode, 10),
        verifyExpires: new Date(Date.now() + VERIFY_TOKEN_EXPIRES)
      }
    })

    await sendVerificationEmail(email, verificationCode)
    console.log(verificationCode)

    res.status(201).json({
      message: 'Код подтверждения отправлен на email',
      userId: user.id
    })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({error: error.errors})
    }
    console.error('Registration error:', error);
    if (error instanceof Error) {
      console.error('Error stack:', error.stack);
    }
    res.status(500).json({error: 'Ошибка регистрации'})
  }
})

// Подтверждение email
// @ts-ignore
router.post('/verify-email', async (req, res) => {
  const verifySchema = z.object({
    userId: z.number().int().positive(),
    code: z.string().length(6)
  })

  try {
    const {userId, code} = verifySchema.parse(req.body)

    const user = await prisma.user.findUnique({
      where: {id: userId},
      select: {verifyToken: true, verifyExpires: true, isVerified: true}
    })

    if (!user || !user.verifyToken || new Date() > user.verifyExpires!) {
      return res.status(400).json({error: 'Неверный или просроченный код'})
    }

    if (user.isVerified) {
      return res.status(400).json({error: 'Email уже подтвержден'})
    }

    const isValid = await bcrypt.compare(code, user.verifyToken)
    if (!isValid) {
      return res.status(400).json({error: 'Неверный код подтверждения'})
    }

    const updatedUser = await prisma.user.update({
      where: {id: userId},
      data: {
        isVerified: true,
        verifyToken: null,
        verifyExpires: null
      }
    })

    // @ts-ignore
    const token = jwt.sign(
      {userId: updatedUser.id},
      JWT_SECRET,
      {expiresIn: process.env.JWT_EXPIRES_IN || '1d'}
    );

    res.json({
      message: 'Email успешно подтвержден',
      token,
      user: {
        id: updatedUser.id,
        email: updatedUser.email,
        name: updatedUser.name,
        surname: updatedUser.surname,
        userType: updatedUser.userType,
        isVerified: updatedUser.isVerified
      }
    })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({error: error.errors})
    }
    console.error('Email verification error:', error)
    res.status(500).json({error: 'Ошибка подтверждения email'})
  }
})

// Авторизация
// @ts-ignore
router.post('/login', async (req, res) => {
  const loginSchema = z.object({
    email: z.string().email(),
    password: z.string().min(8)
  })

  try {
    const {email, password} = loginSchema.parse(req.body)

    const user = await prisma.user.findUnique({
      where: {email},
      select: {id: true, password: true, isVerified: true}
    })

    if (!user) {
      return res.status(401).json({error: 'Неверные учетные данные'})
    }

    if (!user.isVerified) {
      return res.status(403).json({error: 'Email не подтвержден'})
    }

    const isMatch = await bcrypt.compare(password, user.password)
    if (!isMatch) {
      return res.status(401).json({error: 'Неверные учетные данные'})
    }

    // @ts-ignore
    const token = jwt.sign(
      {userId: user.id},
      JWT_SECRET,
      {expiresIn: process.env.JWT_EXPIRES_IN || '1d'}
    );

    res.json({
      token,
      message: 'Успешная авторизация',
      userId: user.id,
    })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({error: error.errors})
    }
    console.error('Login error:', error)
    res.status(500).json({error: 'Ошибка авторизации'})
  }
})

// Запрос на сброс пароля
// @ts-ignore
router.post('/forgot-password', async (req, res) => {
  const forgotPasswordSchema = z.object({
    email: z.string().email()
  })

  try {
    const {email} = forgotPasswordSchema.parse(req.body)

    const user = await prisma.user.findUnique({where: {email}})
    if (!user) {
      return res.status(404).json({error: 'Пользователь не найден'})
    }

    const resetCode = generateCode()

    await prisma.user.update({
      where: {id: user.id},
      data: {
        resetToken: await bcrypt.hash(resetCode, 10),
        resetExpires: new Date(Date.now() + VERIFY_TOKEN_EXPIRES)
      }
    })

    await sendPasswordResetEmail(email, resetCode)

    res.json({
      message: 'Код для сброса пароля отправлен на email',
      userId: user.id
    })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({error: error.errors})
    }
    console.error('Forgot password error:', error)
    res.status(500).json({error: 'Ошибка запроса сброса пароля'})
  }
})

// Подтверждение кода сброса пароля
// @ts-ignore
router.post('/verify-reset-code', async (req, res) => {
  const verifyResetSchema = z.object({
    userId: z.number().int().positive(),
    code: z.string().length(6)
  })

  try {
    const {userId, code} = verifyResetSchema.parse(req.body)

    const user = await prisma.user.findUnique({
      where: {id: userId},
      select: {resetToken: true, resetExpires: true}
    })

    if (!user || !user.resetToken || new Date() > user.resetExpires!) {
      return res.status(400).json({error: 'Неверный или просроченный код'})
    }

    const isValid = await bcrypt.compare(code, user.resetToken)
    if (!isValid) {
      return res.status(400).json({error: 'Неверный код сброса'})
    }

    // Генерация временного токена для смены пароля
    const tempToken = jwt.sign({
      userId,
      purpose: 'password_reset'
    }, JWT_SECRET, {expiresIn: '15m'})

    res.json({
      message: 'Код подтвержден',
      tempToken
    })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({error: error.errors})
    }
    console.error('Reset code verification error:', error)
    res.status(500).json({error: 'Ошибка подтверждения кода'})
  }
})

// Сброс пароля после подтверждения
// @ts-ignore
router.post('/reset-password', async (req, res) => {
  const resetPasswordSchema = z.object({
    tempToken: z.string(),
    newPassword: z.string().min(8)
  })

  try {
    const {tempToken, newPassword} = resetPasswordSchema.parse(req.body)

    const decoded = jwt.verify(tempToken, JWT_SECRET) as {
      userId: number
      purpose: string
    }

    if (decoded.purpose !== 'password_reset') {
      return res.status(400).json({error: 'Неверный токен'})
    }

    const hashedPassword = await bcrypt.hash(newPassword, 12)

    await prisma.user.update({
      where: {id: decoded.userId},
      data: {
        password: hashedPassword,
        resetToken: null,
        resetExpires: null
      }
    })

    res.json({message: 'Пароль успешно изменен'})
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({error: error.errors})
    }
    console.error('Password reset error:', error)
    res.status(500).json({error: 'Ошибка смены пароля'})
  }
})

export default router