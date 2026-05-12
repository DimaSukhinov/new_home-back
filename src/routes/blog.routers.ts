import {Request, Response, Router} from 'express';
import {PrismaClient} from '@prisma/client';

const prisma = new PrismaClient();
const router = Router();

// Получение всех постов (с фильтрацией по section)
router.get('/', async (req: Request, res: Response) => {
  try {
    const {section} = req.query;

    const where = section ? {section: String(section)} : {};

    const posts = await prisma.blogPost.findMany({
      where,
      orderBy: {
        createdAt: 'desc',
      },
    });

    res.json(posts);
  } catch (error) {
    res.status(500).json({error: 'Failed to fetch blog posts'});
  }
});

// Получение поста по slug с проверкой добавлен в избранное
// @ts-ignore
router.get('/:slug', async (req: Request, res: Response) => {
  try {
    const {slug} = req.params;
    const {userId} = req.query; // Опционально - для проверки избранного

    const post = await prisma.blogPost.findUnique({
      where: {slug},
    });

    if (!post) {
      return res.status(404).json({error: 'Post not found'});
    }

    let isFavourite = false;

    if (userId) {
      const favourite = await prisma.userFavouriteBlogPost.findUnique({
        where: {
          userId_postId: {
            userId: Number(userId),
            postId: post.id,
          },
        },
      });
      isFavourite = !!favourite;
    }

    res.json({
      ...post,
      isFavourite,
    });
  } catch (error) {
    res.status(500).json({error: 'Failed to fetch post'});
  }
});

// Создание поста
router.post('/', async (req: Request, res: Response) => {
  try {
    const {title, content, section, timeToRead} = req.body;
    const slug = title.toLowerCase().replace(/\s+/g, '-').replace(/[^\w-]+/g, '');

    const post = await prisma.blogPost.create({
      data: {
        title,
        content,
        section,
        timeToRead,
        slug,
      },
    });

    res.status(201).json(post);
  } catch (error) {
    res.status(500).json({error: 'Failed to create blog post'});
  }
});

// Получение избранных постов пользователя
router.get('/favourites/:userId', async (req: Request, res: Response) => {
  try {
    const {userId} = req.params;

    const favouritePosts = await prisma.userFavouriteBlogPost.findMany({
      where: {
        userId: Number(userId),
      },
      include: {
        post: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    // @ts-ignore
    res.json(favouritePosts.map(fp => fp.post));
  } catch (error) {
    res.status(500).json({error: 'Failed to fetch favourite posts'});
  }
});

// Добавление поста в избранное
// @ts-ignore
router.post('/favourites', async (req: Request, res: Response) => {
  try {
    const {userId, postId} = req.body;

    // Проверяем существует ли пост
    const postExists = await prisma.blogPost.findUnique({
      where: {id: Number(postId)},
    });

    if (!postExists) {
      return res.status(404).json({error: 'Post not found'});
    }

    const favourite = await prisma.userFavouriteBlogPost.create({
      data: {
        userId: Number(userId),
        postId: Number(postId),
      },
    });

    res.status(201).json(favourite);
  } catch (error) {
    res.status(500).json({error: 'Failed to add post to favourites'});
  }
});

// Удаление поста из избранного
router.delete('/favourites/:userId/:postId', async (req: Request, res: Response) => {
  try {
    const {userId, postId} = req.params;

    await prisma.userFavouriteBlogPost.delete({
      where: {
        userId_postId: {
          userId: Number(userId),
          postId: Number(postId),
        },
      },
    });

    res.status(204).send();
  } catch (error) {
    res.status(500).json({error: 'Failed to remove post from favourites'});
  }
});

// Проверка, добавлен ли пост в избранное у пользователя
router.get('/is-favourite/:userId/:postId', async (req: Request, res: Response) => {
  try {
    const {userId, postId} = req.params;

    const favourite = await prisma.userFavouriteBlogPost.findUnique({
      where: {
        userId_postId: {
          userId: Number(userId),
          postId: Number(postId),
        },
      },
    });

    res.json({isFavourite: !!favourite});
  } catch (error) {
    res.status(500).json({error: 'Failed to check favourite status'});
  }
});

export default router;
