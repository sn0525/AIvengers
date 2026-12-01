CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS health_check (
    id SERIAL PRIMARY KEY,
    message TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO health_check (message) VALUES ('docker compose で初期化されました');

CREATE TABLE IF NOT EXISTS vector_test (
    id        bigserial PRIMARY KEY,
    content   text,
    embedding vector(3)
);

INSERT INTO vector_test (content, embedding) VALUES
    ('りんご', '[0.9, 0.1, 0.2]'),
    ('みかん', '[0.8, 0.2, 0.1]'),
    ('車',     '[0.1, 0.9, 0.8]');
