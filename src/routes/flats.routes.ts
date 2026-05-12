import {Router, Request, Response} from 'express'
import {MetroLine, PrismaClient, RenovationType, ToiletType} from '@prisma/client'
import {z} from 'zod'

const prisma = new PrismaClient()
const router = Router()

// Валидация данных
const createFlatSchema = z.object({
  slug: z.string().min(3),
  price: z.number().positive(),
  description: z.string().min(20),
  userId: z.number().int().positive(),
  location: z.object({
    city: z.string().min(2),
    address: z.string().min(5),
    area: z.string().optional(),
    metroLine: z.nativeEnum(MetroLine).optional(),
    metroStation: z.string().optional(),
    latitude: z.number().optional(),
    longitude: z.number().optional(),
  }),
  parameters: z.object({
    rooms: z.number().int().positive(),
    square: z.number().positive(),
    livingSquare: z.number().positive(),
    kitchenSquare: z.number().positive(),
    deposit: z.number().nonnegative(),
    prepayment: z.number().nonnegative(),
    utilityBills: z.boolean(),
    balconyNum: z.number().int().nonnegative(),
    liftNum: z.number().int().nonnegative(),
    wasteChute: z.boolean(),
    floor: z.number().int().positive(),
    maxFloor: z.number().int().positive(),
    toilet: z.nativeEnum(ToiletType),
    renovation: z.nativeEnum(RenovationType),
  }),
  images: z.array(z.string()).min(1),
  facilityIds: z.array(z.number().int().positive()).optional(),
});

// Создание квартиры
// @ts-ignore
router.post('/', async (req: Request, res: Response) => {
  try {
    const data = createFlatSchema.parse(req.body);

    // Проверка существования пользователя
    const userExists = await prisma.user.findUnique({
      where: {id: data.userId},
    });
    if (!userExists) {
      return res.status(400).json({error: 'User not found'});
    }

    // Проверка уникальности slug
    const slugExists = await prisma.flat.findUnique({
      where: {slug: data.slug},
    });
    if (slugExists) {
      return res.status(400).json({error: 'Slug already exists'});
    }

    // Проверка существования удобств
    if (data.facilityIds && data.facilityIds.length > 0) {
      const facilitiesCount = await prisma.facility.count({
        where: {id: {in: data.facilityIds}},
      });
      if (facilitiesCount !== data.facilityIds.length) {
        return res.status(400).json({error: 'Some facilities not found'});
      }
    }

    const flat = await prisma.$transaction(async (tx) => {
      const newFlat = await tx.flat.create({
        data: {
          slug: data.slug,
          price: data.price,
          description: data.description,
          userId: data.userId,
        },
      });

      await Promise.all([
        tx.flatLocation.create({
          data: {
            flatId: newFlat.id,
            ...data.location,
          },
        }),
        tx.flatParameters.create({
          data: {
            flatId: newFlat.id,
            ...data.parameters,
          },
        }),
        tx.image.createMany({
          data: data.images.map((url) => ({
            url,
            flatId: newFlat.id,
          })),
        }),
        ...(data.facilityIds
          ? [
            tx.flat.update({
              where: {id: newFlat.id},
              data: {
                facilities: {
                  connect: data.facilityIds.map((id) => ({id})),
                },
              },
            }),
          ]
          : []),
      ]);

      return tx.flat.findUnique({
        where: {id: newFlat.id},
        include: {
          location: true,
          parameters: true,
          images: true,
          facilities: true,
          user: {
            select: {
              id: true,
              name: true,
              surname: true,
              userType: true,
            },
          },
        },
      });
    });

    res.status(201).json(flat);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        error: 'Validation error',
        details: error.errors,
      });
    }
    console.error('Error creating flat:', error);
    res.status(500).json({error: 'Failed to create flat'});
  }
});

// Получение всех квартир с пагинацией и фильтрацией
router.get('/', async (req, res) => {
  try {
    const {
      page = 1,
      limit = 50,
      city,
      priceMin,
      priceMax,
      areaMin,
      areaMax,
      floorMin,
      floorMax,
      rooms,
      renovation,
      toilet,
      facilities
    } = req.query;

    const facilitiesArray = facilities
      ? Array.isArray(facilities)
        ? facilities.map(Number)
        : [Number(facilities)]
      : undefined;

    const where = {
      location: {
        city: city as string || undefined,
      },
      price: {
        gte: priceMin ? Number(priceMin) : undefined,
        lte: priceMax ? Number(priceMax) : undefined,
      },
      parameters: {
        square: {
          gte: areaMin ? Number(areaMin) : undefined,
          lte: areaMax ? Number(areaMax) : undefined,
        },
        floor: {
          gte: floorMin ? Number(floorMin) : undefined,
          lte: floorMax ? Number(floorMax) : undefined,
        },
        rooms: rooms ? Number(rooms) : undefined,
        renovation: renovation as RenovationType || undefined,
        toilet: toilet as ToiletType || undefined,
      },
      facilities: facilitiesArray
        ? {some: {id: {in: facilitiesArray}}}
        : undefined,
    };

    const [flats, total] = await Promise.all([
      prisma.flat.findMany({
        skip: (Number(page) - 1) * Number(limit),
        take: Number(limit),
        where,
        include: {
          location: true,
          parameters: true,
          images: {take: 1},
          facilities: true,
          user: {
            select: {
              id: true,
              name: true,
              surname: true,
              userType: true,
              phoneNumber: true,
            },
          },
        },
        orderBy: {createdAt: 'desc'},
      }),
      prisma.flat.count({where}),
    ]);

    res.json({
      data: flats,
      meta: {
        total,
        page: Number(page),
        limit: Number(limit),
        totalPages: Math.ceil(total / Number(limit)),
      },
    });
  } catch (error) {
    console.error('Error fetching flats:', error);
    res.status(500).json({error: 'Failed to fetch flats'});
  }
});

// Получение одной квартиры по slug
// @ts-ignore
router.get('/:slug', async (req, res) => {
  try {
    const {slug} = req.params

    // @ts-ignore
    const flat = await prisma.flat.findUnique({
      where: {slug},
      include: {
        location: true,
        parameters: true,
        images: true,
        facilities: true,
        user: {
          select: {
            id: true,
            name: true,
            surname: true,
            userType: true,
            email: true,
            phoneNumber: true
          }
        }
      }
    })

    if (!flat) {
      return res.status(404).json({error: 'Flat not found'})
    }

    res.json(flat)
  } catch (error) {
    console.error('Error fetching flat:', error)
    res.status(500).json({error: 'Failed to fetch flat'})
  }
})

// Удаление квартиры по slug
// router.delete('/:slug', async (req, res) => {
//   try {
//     const { slug } = req.params
//
//     // Находим квартиру чтобы получить ID
//     const flat = await prisma.flat.findUnique({
//       where: { slug },
//       select: { id: true }
//     })
//
//     if (!flat) {
//       return res.status(404).json({ error: 'Flat not found' })
//     }
//
//     // Удаляем связанные записи (Prisma сделает это каскадно)
//     await prisma.flat.delete({
//       where: { id: flat.id }
//     })
//
//     res.status(204).end()
//   } catch (error) {
//     console.error('Error deleting flat:', error)
//     res.status(500).json({ error: 'Failed to delete flat' })
//   }
// })

export default router;
