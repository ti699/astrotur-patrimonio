-- Idempotente: pode ser executado manualmente em bancos já existentes.
ALTER TABLE responsaveis ADD COLUMN IF NOT EXISTS setor_id UUID REFERENCES setores(id) ON DELETE SET NULL;
ALTER TABLE responsaveis ADD COLUMN IF NOT EXISTS ativo BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE responsaveis ADD COLUMN IF NOT EXISTS contato_email VARCHAR(255);
ALTER TABLE responsaveis ADD COLUMN IF NOT EXISTS contato_telefone VARCHAR(50);

CREATE TABLE IF NOT EXISTS manutencoes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patrimonio_id UUID NOT NULL REFERENCES patrimonios(id) ON DELETE CASCADE,
    tipo VARCHAR(50) NOT NULL DEFAULT 'Corretiva',
    descricao TEXT,
    tecnico VARCHAR(255),
    fornecedor VARCHAR(255),
    custo NUMERIC(12, 2) DEFAULT 0.00,
    data_inicio DATE DEFAULT CURRENT_DATE,
    data_conclusao DATE,
    status VARCHAR(50) DEFAULT 'Em andamento',
    observacoes TEXT,
    usuario_id UUID,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS inventarios (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patrimonio_id UUID NOT NULL REFERENCES patrimonios(id) ON DELETE CASCADE,
    sessao_id UUID NOT NULL,
    status_verificacao VARCHAR(50) NOT NULL,
    observacao TEXT,
    usuario_responsavel UUID,
    data_verificacao TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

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
);

ALTER TABLE historico_patrimonio
    ADD COLUMN IF NOT EXISTS patrimonio_codigo VARCHAR(50),
    ADD COLUMN IF NOT EXISTS patrimonio_nome VARCHAR(255),
    ADD COLUMN IF NOT EXISTS patrimonio_categoria VARCHAR(100),
    ADD COLUMN IF NOT EXISTS patrimonio_responsavel_email VARCHAR(255);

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
    LOOP
        EXECUTE format('ALTER TABLE historico_patrimonio DROP CONSTRAINT %I', fk_name);
    END LOOP;
END $$;

ALTER TABLE historico_patrimonio
    ADD CONSTRAINT historico_patrimonio_patrimonio_id_fkey
    FOREIGN KEY (patrimonio_id) REFERENCES patrimonios(id) ON DELETE SET NULL;

UPDATE historico_patrimonio h
SET patrimonio_codigo = p.codigo,
    patrimonio_nome = p.nome,
    patrimonio_categoria = p.categoria,
    patrimonio_responsavel_email = COALESCE(NULLIF(BTRIM(r.contato_email), ''), r.email)
FROM patrimonios p
LEFT JOIN responsaveis r ON r.id = p.responsavel_id
WHERE h.patrimonio_id = p.id;
