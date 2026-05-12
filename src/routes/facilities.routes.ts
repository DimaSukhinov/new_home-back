import {Router} from 'express'
import {PrismaClient} from '@prisma/client'

const prisma = new PrismaClient()
const router = Router()

// Получение всех удобств
router.get('/', async (req, res) => {
  try {
    const facilities = await prisma.facility.findMany()
    res.json(facilities)
  } catch (error) {
    console.error('Error fetching facilities:', error)
    res.status(500).json({error: 'Failed to fetch facilities'})
  }
})

// Создание одного удобства
// @ts-ignore
router.post('/', async (req, res) => {
  try {
    const {name} = req.body

    if (!name) {
      return res.status(400).json({error: 'Name is required'})
    }

    const facility = await prisma.facility.create({
      data: {name}
    })

    res.status(201).json(facility)
  } catch (error) {
    console.error('Error creating facility:', error)
    res.status(500).json({error: 'Failed to create facility'})
  }
})

export default router