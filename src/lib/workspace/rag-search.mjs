export const HYBRID_SEARCH_SQL = `
with params as (
  select
    $1::uuid as project_id,
    $2::text as txt,
    case when $3::text is null then null else $3::vector end as emb
),
vec as (
  select c.id, row_number() over (order by c.embedding <=> p.emb) as rank
  from ws_chunks c
  join ws_documents d on d.id = c.document_id
  cross join params p
  where d.project_id = p.project_id
    and d.status = 'ready'
    and c.embedding is not null
    and p.emb is not null
  order by c.embedding <=> p.emb
  limit 20
),
lex as (
  select c.id, row_number() over (
    order by similarity(c.content, p.txt) desc
  ) as rank
  from ws_chunks c
  join ws_documents d on d.id = c.document_id
  cross join params p
  where d.project_id = p.project_id
    and d.status = 'ready'
    and p.txt <> ''
    and c.content % p.txt
  order by similarity(c.content, p.txt) desc
  limit 20
),
fused as (
  select id, sum(1.0 / (60 + rank)) as score
  from (
    select id, rank from vec
    union all
    select id, rank from lex
  ) ranked_lists
  group by id
),
ranked as (
  select
    c.id,
    c.heading,
    c.content,
    d.title,
    d.id as document_id,
    f.score,
    row_number() over (
      partition by d.id
      order by f.score desc
    ) as doc_rank
  from fused f
  join ws_chunks c on c.id = f.id
  join ws_documents d on d.id = c.document_id
)
select id, heading, content, title, document_id, score
from ranked
where doc_rank <= 2
order by score desc, id
limit $4::int
`;

/**
 * @param {{
 *   queryFn: (text: string, params: unknown[]) => Promise<{ rows: Array<Record<string, unknown>> }>,
 *   projectId: string,
 *   queryText: string,
 *   queryEmbedding: number[] | null,
 *   limit?: number,
 * }} input
 */
export async function searchChunks({
  queryFn,
  projectId,
  queryText,
  queryEmbedding,
  limit = 6,
}) {
  const embeddingText = queryEmbedding ? JSON.stringify(queryEmbedding) : null;
  const result = await queryFn(HYBRID_SEARCH_SQL, [
    projectId,
    queryText,
    embeddingText,
    limit,
  ]);
  return result.rows;
}
