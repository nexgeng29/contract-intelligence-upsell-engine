
-- ============================================================================
-- Database Schema: Contract Intelligence Upsell Engine
-- Description: Schema for storing documents, chunks, embeddings, and recommendations
-- ============================================================================

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================================
-- Core Tables
-- ============================================================================

-- Store uploaded contracts and documents
CREATE TABLE IF NOT EXISTS documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    bucket TEXT NOT NULL,
    object_key TEXT NOT NULL,
    version_id TEXT,
    etag TEXT,
    file_name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'PROCESSING', 'INDEXED', 'FAILED')),
    indexed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT documents_bucket_object_key_version_id_key 
        UNIQUE NULLS NOT DISTINCT (bucket, object_key, version_id)
);

CREATE TABLE IF NOT EXISTS document_details (
    document_id UUID PRIMARY KEY REFERENCES documents(id) ON DELETE CASCADE,
    contract_id TEXT,
    language TEXT,
    contract_name TEXT,
    customer_name TEXT,
    start_date DATE,
    expiry_date DATE,
    renewal_date DATE,
    auto_renewal BOOLEAN,
    notice_period_days INTEGER,
    annual_contract_value NUMERIC
);

-- Store document chunks with embeddings
CREATE TABLE IF NOT EXISTS document_chunks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    page_number INTEGER NOT NULL,
    chunk_index INTEGER NOT NULL,
    content TEXT NOT NULL,
    embedding VECTOR(768),
    created_at TIMESTAMPTZ DEFAULT NOW()
);


-- ============================================================================
-- Indexes for Performance
-- ============================================================================

-- Indexes for document searches
CREATE INDEX IF NOT EXISTS documents_status_idx
    ON documents(status);

CREATE INDEX IF NOT EXISTS document_details_contract_idx
    ON document_details(contract_id);

-- Indexes for chunk searches and vector similarity
CREATE INDEX IF NOT EXISTS document_chunks_document_idx
    ON document_chunks(document_id);

CREATE INDEX IF NOT EXISTS document_chunks_embedding_idx
    ON document_chunks
    USING hnsw (embedding vector_cosine_ops);

