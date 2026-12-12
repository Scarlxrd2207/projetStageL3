import { Router } from 'express';
import {
  getProduits,
  getProduit,
  postProduit,
  putProduit,
  deleteProduit,
} from '../controllers/produit.controller';

const router = Router();

router.get('/', getProduits);
router.post('/', postProduit);
router.get('/:id', getProduit);
router.put('/:id', putProduit);
router.delete('/:id', deleteProduit);

export default router;