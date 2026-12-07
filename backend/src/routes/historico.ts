import { Router } from 'express';
import { pool } from '../db';
import { getPatrimonioAccess, patrimonioScope, protectFinancialResponse } from '../utils/patrimonioAccess';

const router = Router();

// GET /api/historico?patrimonio_id=&limit=
router.get('/', async (req: any, res) => {
  const limit = Math.min(Number(req.query.limit) || 500, 5000);
  const patrimonioId = (req.query.patrimonio_id as string) || null;
  try {
    const access = await getPatrimonioAccess(req.auth);
    const scope = patrimonioScope(access, 'p', 3);
    const historicoScope = access.restrictToOwnAssets
      ? `(${scope.clause} OR LOWER(BTRIM(COALESCE(h.patrimonio_responsavel_email, ''))) = LOWER(BTRIM($3)))`
      : 'TRUE';
    const result = await pool.query(
      `SELECT h.*, COALESCE(h.patrimonio_codigo, p.codigo) AS patrimonio_codigo,
        COALESCE(h.patrimonio_nome, p.nome) AS patrimonio_nome,
        COALESCE(h.patrimonio_categoria, p.categoria) AS categoria,
        r.nome AS responsavel_nome, u.nome AS usuario_nome,
        json_build_object(
          'codigo', COALESCE(h.patrimonio_codigo, p.codigo),
          'nome', COALESCE(h.patrimonio_nome, p.nome),
          'categoria', COALESCE(h.patrimonio_categoria, p.categoria)
        ) AS patrimonios
       FROM historico_patrimonio h LEFT JOIN patrimonios p ON p.id = h.patrimonio_id
       LEFT JOIN responsaveis r ON r.id = p.responsavel_id
       LEFT JOIN users u ON u.id = h.usuario_id
       WHERE ($1::uuid IS NULL OR h.patrimonio_id = $1::uuid) AND ${historicoScope}
       ORDER BY h.created_at DESC LIMIT $2`,
      [patrimonioId, limit, ...scope.values]
    );
    res.json(protectFinancialResponse(result.rows, access));
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro ao buscar histórico' });
  }
});

export default router;
