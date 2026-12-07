import { Pool } from 'pg';

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL não definido');
}

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

export async function ensureApplicationSchema() {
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
    await client.query(`
      CREATE TABLE IF NOT EXISTS patrimonio_modelos_config (
        id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
        modelos JSONB NOT NULL DEFAULT '[
          {"id":"notebook-padrao-1","nome":"Notebook Padrão 1","categoria":"TI","subcategoria":"Notebooks","marca":"","modelo":"","specs":{}},
          {"id":"notebook-padrao-2","nome":"Notebook Padrão 2","categoria":"TI","subcategoria":"Notebooks","marca":"","modelo":"","specs":{}}
        ]'::jsonb,
        updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await client.query(`
      DO $migration$
      BEGIN
        IF EXISTS (
          SELECT 1
          FROM information_schema.columns
          WHERE table_schema = current_schema()
            AND table_name = 'app_settings'
            AND column_name = 'patrimonio_modelos'
        ) THEN
          EXECUTE $copy$
            INSERT INTO patrimonio_modelos_config (id, modelos)
            SELECT 1, patrimonio_modelos
            FROM app_settings
            WHERE patrimonio_modelos IS NOT NULL
            ORDER BY id
            LIMIT 1
            ON CONFLICT (id) DO NOTHING
          $copy$;
        END IF;
      END
      $migration$
    `);
    await client.query(`
      INSERT INTO patrimonio_modelos_config (id)
      VALUES (1)
      ON CONFLICT (id) DO NOTHING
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

