import { timingSafeEqual } from 'crypto';
import { Router } from 'express';
import type { PoolClient } from 'pg';
import { pool } from '../db';

const router = Router();

router.post('/sync-user', async (req, res) => {
  const expectedSecret = process.env.PATRIMONIO_SSO_CLIENT_SECRET;
  if (!expectedSecret) {
    console.error('PATRIMONIO_SSO_CLIENT_SECRET não configurado');
    return res.status(500).json({ message: 'Sincronização SSO não configurada' });
  }

  const receivedBuffer = Buffer.from(req.get('x-sso-secret') ?? '');
  const expectedBuffer = Buffer.from(expectedSecret);
  if (
    receivedBuffer.length !== expectedBuffer.length ||
    !timingSafeEqual(receivedBuffer, expectedBuffer)
  ) {
    return res.status(401).json({ message: 'Não autorizado' });
  }

  const email = typeof req.body?.email === 'string'
    ? req.body.email.trim().toLowerCase()
    : '';
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const setor = typeof req.body?.setor === 'string' ? req.body.setor.trim() : '';
  const active = req.body?.active;

  if (!email || email.length > 255 || !email.includes('@')) {
    return res.status(400).json({ message: 'E-mail inválido' });
  }
  if (!name || name.length > 255 || setor.length > 100 || typeof active !== 'boolean') {
    return res.status(400).json({ message: 'Nome, setor e status válidos são obrigatórios' });
  }

  try {
    await pool.query(
      `UPDATE users
       SET nome = $1, setor = $2, status = $3
       WHERE LOWER(BTRIM(email)) = $4`,
      [name, setor, active ? 'active' : 'inactive', email]
    );
    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error('Erro ao sincronizar usuário via SSO:', error);
    return res.status(500).json({ message: 'Erro ao sincronizar usuário' });
  }
});

router.post('/delete-user', async (req, res) => {
  const expectedSecret = process.env.PATRIMONIO_SSO_CLIENT_SECRET;
  if (!expectedSecret) {
    console.error('PATRIMONIO_SSO_CLIENT_SECRET não configurado');
    return res.status(500).json({ message: 'Sincronização SSO não configurada' });
  }

  const receivedBuffer = Buffer.from(req.get('x-sso-secret') ?? '');
  const expectedBuffer = Buffer.from(expectedSecret);
  if (
    receivedBuffer.length !== expectedBuffer.length ||
    !timingSafeEqual(receivedBuffer, expectedBuffer)
  ) {
    return res.status(401).json({ message: 'Não autorizado' });
  }

  const email = typeof req.body?.email === 'string'
    ? req.body.email.trim().toLowerCase()
    : '';
  const baixarPatrimonios = req.body?.baixarPatrimonios ?? true;
  if (!email || email.length > 255 || !email.includes('@')) {
    return res.status(400).json({ message: 'E-mail inválido' });
  }
  if (typeof baixarPatrimonios !== 'boolean') {
    return res.status(400).json({ message: 'baixarPatrimonios deve ser booleano' });
  }

  let client: PoolClient | undefined;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(8432, hashtext($1))', [`hub-email:${email}`]);
    await client.query('SELECT pg_advisory_xact_lock(8432, hashtext($1))', [`responsavel-email:${email}`]);

    const users = await client.query(
      `SELECT id FROM users
       WHERE LOWER(BTRIM(email)) = $1
       FOR UPDATE`,
      [email]
    );
    if (users.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'Usuário não encontrado' });
    }
    if (users.rows.length > 1) {
      await client.query('ROLLBACK');
      return res.status(409).json({ message: 'E-mail associado a mais de um usuário' });
    }

    const responsaveis = await client.query(
      `SELECT id FROM responsaveis
       WHERE LOWER(BTRIM(email)) = $1
       FOR UPDATE`,
      [email]
    );
    const responsavelIds = responsaveis.rows.map((row) => row.id);
    const patrimonios = responsavelIds.length > 0
      ? await client.query(
        `SELECT p.id, p.codigo, p.nome, p.status, p.setor_id, p.responsavel_id, p.localizacao
         FROM patrimonios p
         WHERE p.responsavel_id = ANY($1::uuid[])
         FOR UPDATE`,
        [responsavelIds]
      )
      : { rows: [] };

    for (const patrimonio of patrimonios.rows) {
      if (baixarPatrimonios) {
        await client.query(
          `UPDATE patrimonios SET status = 'baixa', updated_at = NOW()
           WHERE id = $1`,
          [patrimonio.id]
        );
      }

      const motivo = baixarPatrimonios
        ? `Baixa por exclusão do usuário ${email}`
        : `Desvinculação por exclusão do usuário ${email}`;
      const observacoes = baixarPatrimonios
        ? `Status alterado de ${patrimonio.status ?? 'não informado'} para baixa.`
        : `Status mantido como ${patrimonio.status ?? 'não informado'}.`;
      await client.query(
        `INSERT INTO movimentacoes (
          patrimonio_id, setor_origem_id, setor_destino_id, responsavel_origem_id,
          responsavel_destino_id, localizacao_origem, localizacao_destino, motivo, observacoes
        ) VALUES ($1, $2, $2, $3, NULL, $4, $4, $5, $6)`,
        [
          patrimonio.id,
          patrimonio.setor_id,
          patrimonio.responsavel_id,
          patrimonio.localizacao,
          motivo,
          observacoes,
        ]
      );

      if (baixarPatrimonios) {
        await client.query(
          `INSERT INTO historico_patrimonio (patrimonio_id, acao, descricao)
           VALUES ($1, 'Baixa', $2)`,
          [patrimonio.id, `${motivo}. ${observacoes}`]
        );
      }
    }

    if (patrimonios.rows.length > 0) {
      await client.query(
        `UPDATE patrimonios SET responsavel_id = NULL, updated_at = NOW()
         WHERE id = ANY($1::uuid[])`,
        [patrimonios.rows.map((row) => row.id)]
      );
    }

    await client.query('DELETE FROM users WHERE id = $1', [users.rows[0].id]);
    await client.query('COMMIT');
    return res.json({
      message: 'Usuário excluído com sucesso',
      email,
      patrimoniosDesvinculados: patrimonios.rows.length,
      patrimoniosBaixados: baixarPatrimonios ? patrimonios.rows.length : 0,
    });
  } catch (error) {
    if (client) await client.query('ROLLBACK');
    console.error('Erro ao excluir usuário via SSO:', error);
    return res.status(500).json({ message: 'Erro ao excluir usuário' });
  } finally {
    client?.release();
  }
});

export default router;
