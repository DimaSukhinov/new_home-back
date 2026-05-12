import express from 'express'
import {PrismaClient} from '@prisma/client'
import cors from 'cors'
import cookieParser from "cookie-parser";
import facilitiesRoutes from "./routes/facilities.routes";
import authRoutes from "./routes/auth.routes";
import flatsRoutes from "./routes/flats.routes";
import userRoutes from "./routes/user.routes";
import uploadRoutes from "./routes/upload.routes";
import blogRouters from "./routes/blog.routers";
import complaintsRouters from "./routes/complaints.routers";
import servicesRoutes from "./routes/services.routes";

const prisma = new PrismaClient()
const app = express()
const PORT = process.env.PORT

// Middleware
app.use(cors())
app.use(express.json())
app.use(cookieParser())

// Routes
app.use('/api/auth', authRoutes)
app.use('/api/user', userRoutes)
app.use('/api/blog', blogRouters)
app.use('/api/flats', flatsRoutes)
app.use('/api/upload', uploadRoutes)
app.use('/api/services', servicesRoutes)
app.use('/api/facilities', facilitiesRoutes)
app.use('/api/complaints', complaintsRouters)


app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error(err.stack)
  res.status(500).json({error: 'Something went wrong!'})
})

const startServer = async () => {
  try {
    await prisma.$connect()
    console.log('Database connected')

    app.listen(PORT, () => {
      console.log(`Server is running on http://localhost:${PORT}`)
    })
  } catch (error) {
    console.error('Database connection error', error)
    process.exit(1)
  }
}

startServer()

process.on('SIGTERM', async () => {
  await prisma.$disconnect()
  process.exit(0)
})
