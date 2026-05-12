import express from 'express';
import {PrismaClient} from '@prisma/client';
import {authenticateUser} from "../middlewares/auth";

const prisma = new PrismaClient();
const router = express.Router();

// Получение профиля пользователя по ID
// @ts-ignore
router.get('/:id', async (req, res) => {
  try {
    const userId = parseInt(req.params.id);

    const user = await prisma.user.findUnique({
      where: {id: userId},
      select: {
        id: true,
        isAdmin: true,
        email: true,
        phoneNumber: true,
        name: true,
        surname: true,
        flats: {
          select: {
            id: true,
            slug: true,
            price: true,
            description: true,
            parameters: {
              select: {
                rooms: true,
                square: true,
                renovation: true
              }
            },
            location: {
              select: {
                city: true,
                address: true,
                metroStation: true
              }
            },
            images: {
              take: 1,
              select: {
                url: true
              }
            }
          }
        },
        favouriteFlats: {
          select: {
            flat: {
              select: {
                id: true,
                slug: true,
                price: true,
                description: true,
                parameters: {
                  select: {
                    rooms: true,
                    square: true
                  }
                },
                location: {
                  select: {
                    city: true,
                    address: true
                  }
                },
                images: {
                  take: 1,
                  select: {
                    url: true
                  }
                }
              }
            }
          }
        }
      }
    });

    if (!user) {
      return res.status(404).json({error: 'User not found'});
    }

    res.json(user);
  } catch (error) {
    console.error('Error fetching user:', error);
    res.status(500).json({error: 'Internal server error'});
  }
});

// Добавление в избранное
// @ts-ignore
router.post('/favorites', authenticateUser, async (req, res) => {
  try {
    const userId = req.user!.id;
    const {flatId} = req.body;

    if (!flatId || typeof flatId !== 'number') {
      return res.status(400).json({error: 'Некорректный ID квартиры'});
    }

    const flatExists = await prisma.flat.findUnique({
      where: {id: flatId},
    });

    if (!flatExists) {
      return res.status(404).json({error: 'Квартира не найдена'});
    }

    const existingFavorite = await prisma.userFavourite.findFirst({
      where: {
        userId,
        flatId,
      },
    });

    if (existingFavorite) {
      return res.status(409).json({error: 'Квартира уже в избранном'});
    }

    const favorite = await prisma.userFavourite.create({
      data: {
        userId,
        flatId,
      },
      include: {
        flat: {
          include: {
            images: {take: 1},
            location: true,
            parameters: true,
          },
        },
      },
    });

    return res.status(201).json(favorite);
  } catch (error) {
    console.error('Ошибка при добавлении в избранное:', error);
    return res.status(500).json({error: 'Внутренняя ошибка сервера'});
  }
});

// Удаление из избранного
// @ts-ignore
router.delete('/favorites/:flatId', authenticateUser, async (req, res) => {
  try {
    const userId = req.user!.id;
    const flatId = parseInt(req.params.flatId);

    const favorite = await prisma.userFavourite.findFirst({
      where: {
        userId,
        flatId,
      },
    });

    if (!favorite) {
      return res.status(404).json({error: 'Квартира не найдена в избранном'});
    }

    await prisma.userFavourite.delete({
      where: {
        id: favorite.id,
      },
    });

    res.status(200).json({
      success: true,
      message: 'Квартира удалена из избранного',
      flatId
    });

  } catch (error) {
    console.error('Error removing from favorites:', error);
    res.status(500).json({error: 'Ошибка сервера'});
  }
});

// Проверка добавлена квартира в избранное или нет
// @ts-ignore
router.get('/:userId/favorites/:flatId', authenticateUser, async (req, res) => {
  try {
    const userId = parseInt(req.params.userId);
    const flatId = parseInt(req.params.flatId);

    if (req.user!.id !== userId) {
      return res.status(403).json({error: 'Forbidden'});
    }

    const favorite = await prisma.userFavourite.findUnique({
      where: {
        userId_flatId: {
          userId,
          flatId,
        },
      },
      select: {
        id: true,
        createdAt: true,
        flat: {
          select: {
            id: true,
            slug: true,
          },
        },
      },
    });

    res.json({
      isFavorite: !!favorite,
      favoriteId: favorite?.id,
      addedAt: favorite?.createdAt,
    });
  } catch (error) {
    console.error('Error checking favorite:', error);
    res.status(500).json({error: 'Internal server error'});
  }
});

export default router;
