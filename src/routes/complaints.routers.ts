import express from 'express';
import {PrismaClient} from '@prisma/client';
import {authenticateUser} from '../middlewares/auth';

const prisma = new PrismaClient();
const router = express.Router();

// Создание жалобы
// @ts-ignore
router.post('/', authenticateUser, async (req, res) => {
  try {
    const {flatId, description} = req.body;
    const userId = req.user!.id;

    const complaint = await prisma.complaint.create({
      data: {
        description,
        userId,
        flatId,
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        flat: {
          select: {
            id: true,
            slug: true,
          },
        },
      },
    });

    res.status(201).json(complaint);
  } catch (error) {
    console.error('Error creating complaint:', error);
    res.status(500).json({error: 'Failed to create complaint'});
  }
});

// Получение всех жалоб (с фильтрацией по isActive)
// @ts-ignore
router.get('/', authenticateUser, async (req, res) => {
  try {
    const {isActive} = req.query;
    const where = isActive ? {isActive: isActive === 'true'} : {};

    const complaints = await prisma.complaint.findMany({
      where,
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        flat: {
          select: {
            id: true,
            slug: true,
            price: true,
            description: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    res.json(complaints);
  } catch (error) {
    console.error('Error fetching complaints:', error);
    res.status(500).json({error: 'Failed to fetch complaints'});
  }
});

// Изменение статуса жалобы
// @ts-ignore
router.patch('/:id/status', authenticateUser, async (req, res) => {
  try {
    const {id} = req.params;
    const {isActive} = req.body;

    const complaint = await prisma.complaint.update({
      where: {id: Number(id)},
      data: {isActive},
    });

    res.json(complaint);
  } catch (error) {
    console.error('Error updating complaint status:', error);
    res.status(500).json({error: 'Failed to update complaint status'});
  }
});

// Удаление жалобы
// @ts-ignore
router.delete('/:id', authenticateUser, async (req, res) => {
  try {
    const {id} = req.params;

    await prisma.complaint.delete({
      where: {id: Number(id)},
    });

    res.status(204).send();
  } catch (error) {
    console.error('Error deleting complaint:', error);
    res.status(500).json({error: 'Failed to delete complaint'});
  }
});

export default router;
