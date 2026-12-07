import { Pool } from 'pg';

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL não definido');
}

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

export async function ensureHistoricoSchema() {
  const client = await pool.connect();
  let inTransaction = false;
  try {
    await client.query('BEGIN');
    inTransaction = true;
    await client.query(`
      ALTER TABLE responsaveis
        ADD COLUMN IF NOT EXISTS contato_email VARCHAR(255)
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS historico_patrimonio (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        patrimonio_id UUID REFERENCES patrimonios(id) ON DELETE SET NULL,
        patrimonio_codigo VARCHAR(50),
        patrimonio_nome VARCHAR(255),
        patrimonio_categoria VARCHAR(100),
        patrimonio_responsavel_email VARCHAR(255),
        acao VARCHAR(100) NOT NULL,
        descricao TEXT,
        usuario_id UUID,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await client.query(`
      ALTER TABLE historico_patrimonio
        ADD COLUMN IF NOT EXISTS patrimonio_codigo VARCHAR(50),
        ADD COLUMN IF NOT EXISTS patrimonio_nome VARCHAR(255),
        ADD COLUMN IF NOT EXISTS patrimonio_categoria VARCHAR(100),
        ADD COLUMN IF NOT EXISTS patrimonio_responsavel_email VARCHAR(255)
    `);
    await client.query(`
      DO $$
      DECLARE
        fk_name TEXT;
      BEGIN
        FOR fk_name IN
          SELECT conname
          FROM pg_constraint
          WHERE conrelid = 'historico_patrimonio'::regclass
            AND confrelid = 'patrimonios'::regclass
            AND contype = 'f'
            AND confdeltype <> 'n'
        LOOP
          EXECUTE format('ALTER TABLE historico_patrimonio DROP CONSTRAINT %I', fk_name);
        END LOOP;

        IF NOT EXISTS (
          SELECT 1
          FROM pg_constraint
          WHERE conrelid = 'historico_patrimonio'::regclass
            AND confrelid = 'patrimonios'::regclass
            AND contype = 'f'
            AND confdeltype = 'n'
        ) THEN
          ALTER TABLE historico_patrimonio
            ADD CONSTRAINT historico_patrimonio_patrimonio_id_fkey
            FOREIGN KEY (patrimonio_id) REFERENCES patrimonios(id) ON DELETE SET NULL;
        END IF;
      END $$
    `);
    await client.query(`
      UPDATE historico_patrimonio h
      SET patrimonio_codigo = COALESCE(h.patrimonio_codigo, p.codigo),
          patrimonio_nome = COALESCE(h.patrimonio_nome, p.nome),
          patrimonio_categoria = COALESCE(h.patrimonio_categoria, p.categoria),
          patrimonio_responsavel_email = COALESCE(
            h.patrimonio_responsavel_email,
            NULLIF(BTRIM(r.contato_email), ''),
            r.email
          )
      FROM patrimonios p
      LEFT JOIN responsaveis r ON r.id = p.responsavel_id
      WHERE h.patrimonio_id = p.id
        AND (
          h.patrimonio_codigo IS NULL
          OR h.patrimonio_nome IS NULL
          OR h.patrimonio_categoria IS NULL
        )
    `);
    await client.query('COMMIT');
    inTransaction = false;
  } catch (error) {
    if (inTransaction) await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

