// Migrações do banco. Cada item roda uma vez, em ordem; a versão fica em PRAGMA user_version.
// Para mudar o esquema no futuro: ADICIONE um novo item no fim (nunca edite um já aplicado).
export const MIGRATIONS: string[] = [
  /* 1 — esquema inicial de todo o projeto */ `
  -- Configurações soltas (chave da YouTube Data API, chaves Pexels/Pixabay, pasta de músicas…)
  CREATE TABLE settings (
    key        TEXT PRIMARY KEY,
    value      TEXT,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- Canais do YouTube conectados (um perfil de Chrome por canal)
  CREATE TABLE channels (
    id                      INTEGER PRIMARY KEY AUTOINCREMENT,
    slug                    TEXT NOT NULL UNIQUE,          -- nome da pasta em data/browser-profiles/<slug>
    name                    TEXT NOT NULL,                 -- nome dado pelo dono
    yt_channel_id           TEXT,                          -- lido do Studio após o login
    yt_channel_name         TEXT,
    connected_at            TEXT,
    review_before_schedule  INTEGER NOT NULL DEFAULT 1,    -- "Revisar antes de agendar"
    daily_upload_blocked_until TEXT,                       -- quando o Studio avisa limite diário
    created_at              TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at              TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- Moldes (um por canal)
  CREATE TABLE templates (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    channel_id          INTEGER REFERENCES channels(id) ON DELETE SET NULL,
    name                TEXT NOT NULL,
    niche               TEXT,
    language            TEXT NOT NULL DEFAULT 'pt-BR',
    goal                TEXT,
    audience            TEXT,
    target_minutes      INTEGER NOT NULL DEFAULT 10,
    voice_id            TEXT,                              -- id da voz edge-tts
    voice_rate          TEXT NOT NULL DEFAULT '+0%',
    visual_style        TEXT NOT NULL DEFAULT 'documentario',
    script_rules        TEXT,                              -- JSON: gancho, estrutura, CTA de inscrição
    thumbnail_style     TEXT,
    product_name        TEXT,
    product_url         TEXT,
    product_pitch       TEXT,
    product_moment      TEXT,                              -- ex.: "após o 2º capítulo"
    synthetic_content   INTEGER NOT NULL DEFAULT 0,        -- marca divulgação de IA no Studio
    burn_subtitles      INTEGER NOT NULL DEFAULT 0,
    notes               TEXT,
    reference_links     TEXT,                              -- JSON array de URLs
    mode                TEXT NOT NULL DEFAULT 'manual' CHECK (mode IN ('manual','auto')),
    created_at          TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at          TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- Cache das buscas da YouTube Data API (search.list custa 100 unidades)
  CREATE TABLE idea_searches (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    query_text   TEXT NOT NULL,                            -- pedido em linguagem natural
    params_json  TEXT NOT NULL,                            -- parâmetros gerados pelo Claude
    params_hash  TEXT NOT NULL UNIQUE,
    results_json TEXT,
    quota_units  INTEGER NOT NULL DEFAULT 0,
    created_at   TEXT NOT NULL DEFAULT (datetime('now')),
    expires_at   TEXT
  );

  -- Ideias encontradas (vídeos de referência)
  CREATE TABLE ideas (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    search_id           INTEGER REFERENCES idea_searches(id) ON DELETE SET NULL,
    youtube_video_id    TEXT NOT NULL UNIQUE,
    title               TEXT NOT NULL,
    description         TEXT,
    thumbnail_url       TEXT,
    channel_youtube_id  TEXT,
    channel_title       TEXT,
    channel_subscribers INTEGER,
    channel_avg_views   REAL,
    views               INTEGER,
    outlier_score       REAL,                              -- views ÷ média de views do canal
    language            TEXT,
    published_at        TEXT,
    status              TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','queued','discarded')),
    created_at          TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX idx_ideas_score ON ideas(outlier_score DESC);

  -- Fila de produção: cada job = ideia + molde
  CREATE TABLE jobs (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    idea_id       INTEGER REFERENCES ideas(id) ON DELETE SET NULL,
    template_id   INTEGER REFERENCES templates(id) ON DELETE SET NULL,
    topic         TEXT,                                    -- tema livre (quando não vem de uma ideia)
    status        TEXT NOT NULL DEFAULT 'queued'
                  CHECK (status IN ('queued','running','paused','error','ready','cancelled')),
    current_step  TEXT,                                    -- research|script|voice|visuals|render|thumbnail|metadata
    steps_done    TEXT NOT NULL DEFAULT '[]',              -- JSON array de etapas concluídas (retomada)
    error         TEXT,
    attempts      INTEGER NOT NULL DEFAULT 0,
    priority      INTEGER NOT NULL DEFAULT 0,
    created_at    TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at    TEXT NOT NULL DEFAULT (datetime('now')),
    started_at    TEXT,
    finished_at   TEXT
  );
  CREATE INDEX idx_jobs_status ON jobs(status, priority DESC, id);

  CREATE TABLE job_logs (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    job_id     INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    step       TEXT,
    level      TEXT NOT NULL DEFAULT 'info' CHECK (level IN ('info','warn','error')),
    message    TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX idx_job_logs_job ON job_logs(job_id, id);

  -- Vídeos prontos (aba Upload)
  CREATE TABLE videos (
    id                 INTEGER PRIMARY KEY AUTOINCREMENT,
    job_id             INTEGER UNIQUE REFERENCES jobs(id) ON DELETE SET NULL,
    channel_id         INTEGER REFERENCES channels(id) ON DELETE SET NULL,
    title              TEXT,
    title_options      TEXT,                               -- JSON (3 opções)
    description        TEXT,
    tags               TEXT,                               -- JSON array
    video_path         TEXT,
    thumbnail_path     TEXT,
    thumbnail_options  TEXT,                               -- JSON array de caminhos
    duration_sec       REAL,
    visibility         TEXT NOT NULL DEFAULT 'scheduled'
                       CHECK (visibility IN ('scheduled','public','unlisted','private')),
    scheduled_at       TEXT,
    status             TEXT NOT NULL DEFAULT 'ready'
                       CHECK (status IN ('ready','queued_upload','uploading','awaiting_review','scheduled','published','needs_attention')),
    youtube_video_id   TEXT,
    youtube_url        TEXT,
    uploaded_at        TEXT,
    error              TEXT,
    created_at         TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at         TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- Cada tentativa de upload pelo navegador (com screenshots em data/logs/upload/)
  CREATE TABLE uploads (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    video_id        INTEGER NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
    channel_id      INTEGER REFERENCES channels(id) ON DELETE SET NULL,
    status          TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running','success','error','aborted')),
    step            TEXT,
    screenshot_dir  TEXT,
    error           TEXT,
    started_at      TEXT NOT NULL DEFAULT (datetime('now')),
    finished_at     TEXT
  );

  -- Painel: leitura diária do Analytics do Studio
  CREATE TABLE analytics_snapshots (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    channel_id    INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
    date          TEXT NOT NULL,                           -- AAAA-MM-DD
    views         INTEGER,
    subscribers   INTEGER,
    watch_hours   REAL,
    revenue       REAL,
    period        TEXT,                                    -- ex.: "28 dias"
    raw_json      TEXT,
    ok            INTEGER NOT NULL DEFAULT 1,              -- 0 = leitura falhou
    created_at    TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (channel_id, date)
  );

  -- Vendas (campo manual por enquanto)
  CREATE TABLE sales (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    channel_id  INTEGER REFERENCES channels(id) ON DELETE SET NULL,
    date        TEXT NOT NULL,
    quantity    INTEGER NOT NULL DEFAULT 1,
    amount      REAL NOT NULL DEFAULT 0,
    note        TEXT,
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- Registro de consumo do Claude (cada chamada a claude -p)
  CREATE TABLE claude_calls (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    job_id        INTEGER REFERENCES jobs(id) ON DELETE SET NULL,
    purpose       TEXT NOT NULL,                           -- ex.: ideas-params, research, script…
    model         TEXT,
    prompt_chars  INTEGER,
    duration_ms   INTEGER,
    success       INTEGER NOT NULL DEFAULT 0,
    rate_limited  INTEGER NOT NULL DEFAULT 0,
    error         TEXT,
    log_path      TEXT,
    created_at    TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- Estado do worker (uma linha só)
  CREATE TABLE worker_state (
    id              INTEGER PRIMARY KEY CHECK (id = 1),
    status          TEXT NOT NULL DEFAULT 'stopped' CHECK (status IN ('stopped','idle','running','paused')),
    current_job_id  INTEGER,
    paused_until    TEXT,                                  -- limite do Pro: tenta de novo depois
    pause_reason    TEXT,
    night_mode      INTEGER NOT NULL DEFAULT 0,
    pid             INTEGER,
    heartbeat_at    TEXT,
    updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
  );
  INSERT INTO worker_state (id) VALUES (1);
  `,
  /* 2 — consumo do Claude: tokens e tentativas por chamada */ `
  ALTER TABLE claude_calls ADD COLUMN input_tokens INTEGER;
  ALTER TABLE claude_calls ADD COLUMN output_tokens INTEGER;
  ALTER TABLE claude_calls ADD COLUMN attempts INTEGER NOT NULL DEFAULT 1;
  `,
  /* 3 — produção (Fase 5): título, duração/estilo por job e progresso da etapa */ `
  ALTER TABLE jobs ADD COLUMN title TEXT;
  ALTER TABLE jobs ADD COLUMN target_minutes REAL;            -- se vazio, usa a duração do molde
  ALTER TABLE jobs ADD COLUMN visual_style TEXT;              -- se vazio, usa o estilo do molde
  ALTER TABLE jobs ADD COLUMN step_progress REAL;             -- 0..1 da etapa atual (ex.: render)
  ALTER TABLE jobs ADD COLUMN video_path TEXT;
  ALTER TABLE jobs ADD COLUMN duration_sec REAL;
  `,
  /* 4 — modo noturno (Fase 9): cada noite de produção e o resumo da manhã */ `
  CREATE TABLE night_runs (
    id                 INTEGER PRIMARY KEY AUTOINCREMENT,
    status             TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running','done','deadline','stopped')),
    started_at         TEXT NOT NULL,                     -- ISO (UTC)
    ends_by            TEXT,                              -- ISO: não começa vídeo novo depois disso (opcional)
    finished_at        TEXT,
    prev_queue_running INTEGER NOT NULL DEFAULT 0,         -- estado da fila antes da noite
    job_ids            TEXT NOT NULL DEFAULT '[]',         -- JSON: jobs que fazem parte da noite
    events             TEXT NOT NULL DEFAULT '[]',         -- JSON: pausas, retomadas, fim de cada job…
    summary_json       TEXT,                              -- resumo gravado no fim da noite
    seen_at            TEXT                               -- o dono já viu o resumo
  );
  `,
  /* 5 — caçada de ideias (Fase 3): duração do vídeo, nº de vídeos do canal e data da última atualização */ `
  ALTER TABLE ideas ADD COLUMN duration_sec INTEGER;
  ALTER TABLE ideas ADD COLUMN channel_video_count INTEGER;
  ALTER TABLE ideas ADD COLUMN updated_at TEXT;
  CREATE INDEX idx_idea_searches_text ON idea_searches(query_text, id DESC);
  `,
  /* 6 — upload pelo navegador (Fase 7): estado do "Conectar canal" e detalhes de cada tentativa de upload */ `
  ALTER TABLE channels ADD COLUMN connect_status TEXT;        -- waiting_login | connected | error
  ALTER TABLE channels ADD COLUMN connect_message TEXT;
  ALTER TABLE uploads ADD COLUMN message TEXT;                -- última mensagem para o dono
  ALTER TABLE uploads ADD COLUMN review INTEGER NOT NULL DEFAULT 1;
  ALTER TABLE uploads ADD COLUMN visibility TEXT;
  ALTER TABLE uploads ADD COLUMN scheduled_at TEXT;
  ALTER TABLE uploads ADD COLUMN youtube_url TEXT;
  `,
  /* 7 — fila automática de upload: ordem da fila, horário livre automático e agenda padrão por canal */ `
  ALTER TABLE videos ADD COLUMN upload_queued_at TEXT;       -- quando entrou na fila (ordem)
  ALTER TABLE videos ADD COLUMN auto_slot INTEGER NOT NULL DEFAULT 0;  -- 1 = data escolhida pelo Gênio (próximo horário livre)
  ALTER TABLE channels ADD COLUMN upload_time TEXT NOT NULL DEFAULT '10:00';  -- horário padrão de publicação (PC)
  ALTER TABLE channels ADD COLUMN upload_every_days INTEGER NOT NULL DEFAULT 1;  -- 1 vídeo a cada N dias
  `,
  /* 8 — Shorts: formato do vídeo (long/short) e o vídeo longo de onde o Short foi recortado */ `
  ALTER TABLE jobs ADD COLUMN format TEXT NOT NULL DEFAULT 'long';
  ALTER TABLE jobs ADD COLUMN source_job_id INTEGER REFERENCES jobs(id) ON DELETE SET NULL;
  `,
  /* 9 — estilo de edição do molde + avaliações de cada vídeo (o molde "aprende" com elas) */ `
  ALTER TABLE templates ADD COLUMN edit_style TEXT;           -- JSON (EditStyle)
  CREATE TABLE template_feedback (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    template_id INTEGER NOT NULL REFERENCES templates(id) ON DELETE CASCADE,
    job_id      INTEGER REFERENCES jobs(id) ON DELETE SET NULL,
    rating      INTEGER NOT NULL CHECK (rating IN (-1, 1)),
    comment     TEXT,
    applied     INTEGER NOT NULL DEFAULT 0,                   -- já virou regra aprendida
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX idx_feedback_template ON template_feedback(template_id, id);
  `,
  /* 10 — estilos de legenda: o do molde (+ enviar .srt ao YouTube) e os estilos criados pelo dono */ `
  ALTER TABLE templates ADD COLUMN caption_style TEXT;        -- JSON { style: CaptionStyle, uploadSrt: boolean }
  CREATE TABLE caption_styles (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL,
    description TEXT,                                         -- o que o dono pediu (ou de onde veio)
    style       TEXT NOT NULL,                                -- JSON (CaptionStyle)
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );
  `,
  /* 11 — ritmo da história em escala de 1 a 5 (Fase 23): calmo/médio/rápido viram 2/3/4 no JSON do estilo de edição */ `
  UPDATE templates
     SET edit_style = json_set(edit_style, '$.pace',
           CASE json_extract(edit_style, '$.pace') WHEN 'calmo' THEN 2 WHEN 'rapido' THEN 4 ELSE 3 END)
   WHERE edit_style IS NOT NULL AND json_valid(edit_style) AND json_type(edit_style, '$.pace') = 'text';
  `,
  /* 12 — nota de qualidade com corte (Fase 27): configuração no molde e avaliações automáticas que alimentam o aprendizado */ `
  ALTER TABLE templates ADD COLUMN quality_gate TEXT;         -- JSON (QualityGate)
  ALTER TABLE template_feedback ADD COLUMN source TEXT NOT NULL DEFAULT 'owner';  -- owner | auto (avaliação do Claude)
  `,
  /* 13 — mais estilos + "aprender estilo" (Fase 12): estilos aprendidos de prints e o estilo aprendido de cada molde */ `
  CREATE TABLE learned_styles (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL,
    description TEXT,                                         -- o que o Claude viu nos prints
    spec        TEXT NOT NULL,                                -- JSON (LearnedStyleSpec, remotion/learned.ts)
    edit        TEXT,                                         -- JSON: ritmo/transição/zoom/texto sugeridos
    status      TEXT NOT NULL DEFAULT 'draft',                -- draft (esperando aprovação) | approved
    source_dir  TEXT,                                         -- pasta dos prints
    notes       TEXT,                                         -- o que não deu para imitar
    created_at  TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );
  ALTER TABLE templates ADD COLUMN learned_style_id INTEGER REFERENCES learned_styles(id) ON DELETE SET NULL;
  `,
  /* 14 — biblioteca do palitinho (Fase 24): peças novas (cenário, objeto, personagem, ação) criadas pelo Claude */ `
  CREATE TABLE stick_pieces (
    id          TEXT PRIMARY KEY,                             -- id curto (ex.: "cemiterio", "dragao")
    kind        TEXT NOT NULL,                                -- cenario | objeto | personagem | acao
    name        TEXT NOT NULL,
    description TEXT NOT NULL,
    spec        TEXT NOT NULL,                                -- JSON (StickPiece, remotion/stick/pieces.ts)
    preview     TEXT,                                         -- imagem da validação (data/stick-library/<id>.png)
    uses        INTEGER NOT NULL DEFAULT 0,                   -- quantos vídeos usaram
    source_job  INTEGER,                                      -- job que pediu a peça
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );
  `,
  /* 15 — efeitos sonoros e músicas em código (Fase 25): sons novos criados pelo Claude como receita do sintetizador */ `
  CREATE TABLE sounds (
    id          TEXT PRIMARY KEY,                             -- id curto (ex.: "rugido-dragao")
    name        TEXT NOT NULL,
    mood        TEXT NOT NULL,                                -- clima (lib/soundCatalog.ts SOUND_MOODS)
    description TEXT NOT NULL,                                -- quando usar
    spec        TEXT NOT NULL,                                -- JSON (SoundRecipe, lib/synth.ts)
    uses        INTEGER NOT NULL DEFAULT 0,                   -- quantos vídeos usaram
    source_job  INTEGER,                                      -- job que pediu o som
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );
  `,
  /* 16 — caçada gringa e thumbnails com contexto (Fase 28): mercado da busca, parâmetros crus do Claude e país do canal */ `
  ALTER TABLE idea_searches ADD COLUMN market TEXT;
  ALTER TABLE idea_searches ADD COLUMN claude_params_json TEXT;   -- o que o Claude devolveu (antes de aplicar o mercado)
  ALTER TABLE ideas ADD COLUMN channel_country TEXT;              -- país declarado pelo canal (ISO 3166-1)
  `,
  /* 17 — kit do canal (Fase 15): banner, foto de perfil, marca d'água, "Sobre" e 3 playlists de cada molde, para aprovar e aplicar no Studio */ `
  CREATE TABLE channel_kits (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    template_id    INTEGER NOT NULL UNIQUE REFERENCES templates(id) ON DELETE CASCADE,
    spec           TEXT NOT NULL,                             -- JSON (ChannelKitSpec, lib/channelKitSchema.ts)
    notes          TEXT,                                      -- por que o Claude escolheu assim
    status         TEXT NOT NULL DEFAULT 'draft',             -- draft (esperando aprovação) | approved
    approved_at    TEXT,
    render_error   TEXT,                                      -- falha ao desenhar as imagens
    apply_status   TEXT NOT NULL DEFAULT 'idle',              -- idle | running | success | partial | error
    apply_message  TEXT,
    apply_result   TEXT,                                      -- JSON (KitApplyResult): o que entrou no Studio
    applied_at     TEXT,
    screenshot_dir TEXT,
    created_at     TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at     TEXT NOT NULL DEFAULT (datetime('now'))
  );
  `,
  /* 18 — infoproduto + divulgação (Fase 13): produtos digitais escritos pelo Claude, opções de divulgação do molde e comentário fixado */ `
  CREATE TABLE infoproducts (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    template_id   INTEGER REFERENCES templates(id) ON DELETE SET NULL,
    kind          TEXT NOT NULL,                              -- ebook | checklist | guia | planner | minicurso
    title         TEXT NOT NULL,
    language      TEXT NOT NULL DEFAULT 'pt-BR',
    idea          TEXT NOT NULL,                              -- JSON (InfoIdea): a ideia escolhida
    outline       TEXT,                                       -- JSON (InfoOutline): sumário para aprovar
    chapters      TEXT,                                       -- JSON (InfoChapter[]): capítulos já escritos (progresso salvo)
    sales         TEXT,                                       -- JSON (InfoSales): texto de vendas
    design        TEXT,                                       -- JSON (InfoDesign): cores e capa
    status        TEXT NOT NULL DEFAULT 'idea',               -- idea | outline | writing | paused | building | ready | error
    message       TEXT,                                       -- o que está acontecendo / erro
    files_at      TEXT,                                       -- quando o PDF/capa/mockup foram gerados
    created_at    TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
  );
  ALTER TABLE templates ADD COLUMN product_promo TEXT;      -- JSON (ProductPromo): CTA na tela, comentário fixado, utm
  ALTER TABLE videos ADD COLUMN pin_comment TEXT;            -- texto do comentário fixado (null = sem comentário)
  ALTER TABLE videos ADD COLUMN pin_status TEXT;             -- null | pending | running | done | error | off
  ALTER TABLE videos ADD COLUMN pin_message TEXT;
  ALTER TABLE videos ADD COLUMN pin_due_at TEXT;             -- a partir de quando dá para comentar (ISO; vídeo agendado = hora da estreia)
  ALTER TABLE videos ADD COLUMN pin_attempts INTEGER NOT NULL DEFAULT 0;
  `,
  /* 19 — títulos inteligentes (Fase 30): opções de título do molde, ângulo de cada título e números por vídeo (views/CTR) */ `
  ALTER TABLE templates ADD COLUMN title_style TEXT;         -- JSON (TitleStyle): tamanho máximo, maiúsculas, emojis
  ALTER TABLE videos ADD COLUMN title_angle TEXT;            -- ângulo do título em uso (curiosidade, número…; "manual" = escrito pelo dono)
  CREATE TABLE video_stats (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    video_id          INTEGER NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
    date              TEXT NOT NULL,                          -- AAAA-MM-DD da leitura
    views             INTEGER,                                -- views públicas (YouTube Data API) ou do Studio
    impressions       INTEGER,                                -- impressões (Studio → Alcance)
    ctr               REAL,                                   -- taxa de cliques de impressões, em % (Studio → Alcance)
    ok                INTEGER NOT NULL DEFAULT 1,
    created_at        TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (video_id, date)
  );
  CREATE INDEX idx_video_stats_video ON video_stats(video_id, date DESC);
  `,
  /* 20 — versão do Claude por molde (padrão Opus 5.6; todos os moldes existentes passam para ele) e troca por vídeo na Produção */ `
  ALTER TABLE templates ADD COLUMN ai_model TEXT NOT NULL DEFAULT 'claude-opus-5-6';
  UPDATE templates SET ai_model = 'claude-opus-5-6';
  ALTER TABLE jobs ADD COLUMN ai_model TEXT;                  -- null = a versão do molde
  `,
  /* 21 — molde de Short: formato padrão do molde e duração em segundos */ `
  ALTER TABLE templates ADD COLUMN format TEXT NOT NULL DEFAULT 'long';        -- long | short
  ALTER TABLE templates ADD COLUMN short_seconds INTEGER NOT NULL DEFAULT 40;
  `,
];
