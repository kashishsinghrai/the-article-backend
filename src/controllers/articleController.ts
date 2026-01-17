import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/**
 * Functional: Fetch all public articles
 */
export const getAllArticles = async (req: Request, res: Response) => {
  try {
    const articles = await prisma.article.findMany({
      where: { is_private: false },
      include: { 
        author: { 
          select: { id: true, full_name: true, username: true, serial_id: true, avatar_url: true } 
        } 
      },
      orderBy: { created_at: 'desc' }
    });

    // Frontend ke data format ke sath match karne ke liye transform karein
    const formatted = articles.map(a => ({
      ...a,
      author_name: a.author.full_name,
      author_serial: a.author.serial_id,
      author_avatar: a.author.avatar_url
    }));

    res.json(formatted);
  } catch (error) {
    res.status(500).json({ error: 'Failed to retrieve dispatches.' });
  }
};

/**
 * Functional: Create and Publish Article
 */
export const createArticle = async (req: any, res: Response) => {
  const { title, content, category, image_url, hashtags, is_private } = req.body;

  // Server-side Validation
  if (!title || title.length < 5) {
    return res.status(400).json({ error: "Headline must be at least 5 characters." });
  }
  if (!content || content.length < 20) {
    return res.status(400).json({ error: "Story content is too thin to publish. (Min 20 chars)" });
  }

  try {
    const article = await prisma.article.create({
      data: {
        title,
        content,
        category,
        image_url,
        hashtags: hashtags || [],
        is_private: is_private || false,
        author_id: req.user.id // Token se li gayi ID
      }
    });

    res.status(201).json(article);
  } catch (error) {
    console.error("Publishing Error:", error);
    res.status(500).json({ error: "Failed to publish dispatch to network." });
  }
};

/**
 * Functional: Like/Signal Article
 */
export const signalArticle = async (req: Request, res: Response) => {
  const { id } = req.params;
  const { type } = req.body;

  try {
    const updateData = type === 'like' 
      ? { likes_count: { increment: 1 } }
      : { dislikes_count: { increment: 1 } };

    await prisma.article.update({
      where: { id },
      data: updateData
    });

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: "Signal transmission failed." });
  }
};