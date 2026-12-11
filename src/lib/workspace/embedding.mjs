import path from 'node:path';
import { env, pipeline } from '@huggingface/transformers';

const DEFAULT_MODEL = 'Xenova/multilingual-e5-small';
const DEFAULT_DIM = 384;
const BATCH_SIZE = 8;
const CACHE_KEY = Symbol.for('aivengers.embedding.extractor');

env.cacheDir = path.join(process.cwd(), '.cache', 'transformers');
env.allowLocalModels = true;
env.allowRemoteModels = true;

function provider() {
  return (process.env.EMBEDDING_PROVIDER ?? 'local').trim().toLowerCase();
}

export function isEmbeddingConfigured() {
  return provider() !== 'none' && getEmbeddingModel().length > 0;
}

export function getEmbeddingModel() {
  return process.env.EMBEDDING_MODEL?.trim() || DEFAULT_MODEL;
}

export function getEmbeddingDimension() {
  const parsed = Number(process.env.EMBEDDING_DIM ?? DEFAULT_DIM);
  return Number.isFinite(parsed) && parsed > 0 ? Math.trunc(parsed) : DEFAULT_DIM;
}

function normalizeVector(vector) {
  let sum = 0;
  for (const value of vector) sum += value * value;
  const norm = Math.sqrt(sum);
  if (!Number.isFinite(norm) || norm <= 0) {
    throw new Error('埋め込みベクトルを正規化できませんでした');
  }
  return vector.map((value) => value / norm);
}

function getExtractor() {
  const holder = globalThis;
  if (!holder[CACHE_KEY]) {
    holder[CACHE_KEY] = pipeline('feature-extraction', getEmbeddingModel());
  }
  return holder[CACHE_KEY];
}

/**
 * e5 の作法に従って passage: / query: を付け、L2 正規化した 384 次元を返す。
 * モデルはプロセス内で 1 回だけロードする。
 */
export async function embed(texts, kind) {
  if (!isEmbeddingConfigured()) {
    throw new Error('埋め込みが無効です（EMBEDDING_PROVIDER=none）');
  }
  if (!Array.isArray(texts) || texts.length === 0) return [];
  if (kind !== 'query' && kind !== 'passage') {
    throw new Error('埋め込みの種類が正しくありません');
  }

  const extractor = await getExtractor();
  const vectors = [];
  const dimension = getEmbeddingDimension();

  for (let index = 0; index < texts.length; index += BATCH_SIZE) {
    const batch = texts
      .slice(index, index + BATCH_SIZE)
      .map((text) => `${kind}: ${text}`);
    const output = await extractor(batch, {
      pooling: 'mean',
      normalize: true,
    });
    const list = output.tolist();
    const rows = Array.isArray(list[0]) ? list : [list];
    for (const row of rows) {
      if (!Array.isArray(row) || row.length !== dimension) {
        throw new Error(
          `埋め込みの次元が想定と異なります（${Array.isArray(row) ? row.length : 'unknown'}）`,
        );
      }
      vectors.push(normalizeVector(row));
    }
  }

  if (vectors.length !== texts.length) {
    throw new Error('埋め込みの件数が入力と一致しません');
  }
  return vectors;
}
