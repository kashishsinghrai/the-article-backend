import express from 'express';
import * as articleController from '../controllers/articleController';
import { authenticate } from '../middlewares/auth';

const router = express.Router();

router.get('/', articleController.getAllArticles);
router.post('/', authenticate, articleController.createArticle);
router.post('/:id/signal', authenticate, articleController.signalArticle);

export default router;