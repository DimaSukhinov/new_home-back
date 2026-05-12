import express from 'express';
import {OrderStatus, Prisma, PrismaClient} from '@prisma/client';
import {authenticateUser} from '../middlewares/auth';

const prisma = new PrismaClient();
const router = express.Router();

// Получение всех услуг
router.get('/', async (req, res) => {
  try {
    const services = await prisma.service.findMany();
    res.json(services);
  } catch (error) {
    console.error('Error fetching services:', error);
    res.status(500).json({error: 'Failed to fetch services'});
  }
});

// Расчет стоимости
// @ts-ignore
router.post('/calculate', authenticateUser, async (req, res) => {
  try {
    const {serviceType, parameters} = req.body;

    const service = await prisma.service.findFirst({
      where: {type: serviceType}
    });

    if (!service) {
      return res.status(404).json({error: 'Service not found'});
    }

    let totalPrice = 0;

    switch (service.type) {
      case 'cleaning':
        totalPrice = calculateCleaning(service, parameters);
        break;
      case 'handyman':
        totalPrice = calculateHandyman(service, parameters);
        break;
      case 'moving':
        totalPrice = calculateMoving(service, parameters);
        break;
    }

    res.json({totalPrice, service});
  } catch (error) {
    console.error('Error calculating price:', error);
    res.status(500).json({error: 'Failed to calculate price'});
  }
});

// Создание заявки
// @ts-ignore
router.post('/orders', authenticateUser, async (req, res) => {
  try {
    const {serviceId, address, date, details, notes} = req.body;
    const userId = req.user!.id;

    const order = await prisma.order.create({
      data: {
        totalPrice: details.totalPrice,
        details,
        address,
        date: new Date(date),
        notes,
        userId,
        serviceId,
      },
      include: {
        service: true,
        user: {
          select: {
            id: true,
            name: true,
            phoneNumber: true,
          },
        },
      },
    });

    res.status(201).json(order);
  } catch (error) {
    console.error('Error creating order:', error);
    res.status(500).json({error: 'Failed to create order'});
  }
});

// Получение всех заказов (с пагинацией и фильтрацией)
// @ts-ignore
router.get('/admin-all-orders', authenticateUser, async (req, res) => {
  try {
    const {page = 1, pageSize = 10, status, serviceType} = req.query;
    const skip = (Number(page) - 1) * Number(pageSize);

    // @ts-ignore
    const where: Prisma.OrderWhereInput = {
      ...(status && {
        status: status as OrderStatus
      }),
      ...(serviceType && {
        service: {
          type: serviceType
        }
      }),
    };

    const [orders, total] = await Promise.all([
      prisma.order.findMany({
        where,
        skip,
        take: Number(pageSize),
        include: {
          service: true,
          user: {
            select: {
              id: true,
              name: true,
              phoneNumber: true,
              email: true,
            },
          },
        },
        orderBy: {
          createdAt: 'desc',
        },
      }),
      prisma.order.count({where}),
    ]);

    res.json({
      data: orders,
      pagination: {
        total,
        page: Number(page),
        pageSize: Number(pageSize),
        totalPages: Math.ceil(total / Number(pageSize)),
      },
    });
  } catch (error) {
    console.error('Error fetching orders:', error);
    res.status(500).json({error: 'Failed to fetch orders'});
  }
});

// Получение заказов конкретного пользователя
// @ts-ignore
router.get('/:userId', authenticateUser, async (req, res) => {
  try {
    const {userId} = req.params;
    const {page = 1, pageSize = 10, status} = req.query;
    const skip = (Number(page) - 1) * Number(pageSize);

    const where: Prisma.OrderWhereInput = {
      userId: Number(userId),
      ...(status && {status: status as OrderStatus}),
    };

    const [orders, total] = await Promise.all([
      prisma.order.findMany({
        where,
        skip,
        take: Number(pageSize),
        include: {
          service: true,
        },
        orderBy: {
          createdAt: 'desc',
        },
      }),
      prisma.order.count({where}),
    ]);

    res.json({
      data: orders,
      pagination: {
        total,
        page: Number(page),
        pageSize: Number(pageSize),
        totalPages: Math.ceil(total / Number(pageSize)),
      },
    });
  } catch (error) {
    console.error('Error fetching user orders:', error);
    res.status(500).json({error: 'Failed to fetch user orders'});
  }
});

// Изменение статуса заказа
// @ts-ignore
router.patch('/:id/status', async (req, res) => {
  try {
    const {id} = req.params;
    const {status} = req.body;

    const validStatuses = Object.values(OrderStatus);
    if (!validStatuses.includes(status)) {
      return res.status(400).json({error: 'Invalid status value'});
    }

    const updatedOrder = await prisma.order.update({
      where: {id: Number(id)},
      data: {status},
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phoneNumber: true,
          },
        },
        service: true,
      },
    });

    res.json(updatedOrder);
  } catch (error) {
    console.error('Error updating order status:', error);
    res.status(500).json({error: 'Failed to update order status'});
  }
});

function calculateCleaning(service: any, params: any) {
  return service.price * params.squareMeters;
}

function calculateHandyman(service: any, params: any) {
  return service.price * params.hours;
}

function calculateMoving(service: any, params: any) {
  let total = service.price;
  if (params.withHelpers) total += params.helpers * 500; // 500 руб/грузчик
  if (params.floor) total += params.floor * 200; // 200 руб/этаж
  return total;
}

export default router;
