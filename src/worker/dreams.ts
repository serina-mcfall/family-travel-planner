import type { Dream, DreamInput, Picture } from '../shared/types'

// One row of the dreams table, exactly as D1 returns it.
interface DreamRow {
  id: string
  place: string
  why: string
  picture: string
  dreamers: string // JSON array of Family ids
  created_at: string
  went_on: string | null
}

const COLUMNS = 'id, place, why, picture, dreamers, created_at, went_on'

// Rows were written by insertDream or updateDream after validation,
// so their JSON and picture name are trusted here.
function toDream(row: DreamRow): Dream {
  return {
    id: row.id,
    place: row.place,
    why: row.why,
    picture: row.picture as Picture,
    dreamerIds: JSON.parse(row.dreamers) as string[],
    createdAt: row.created_at,
    wentOn: row.went_on,
  }
}

async function getDream(db: D1Database, id: string): Promise<Dream | null> {
  const row = await db
    .prepare(`SELECT ${COLUMNS} FROM dreams WHERE id = ?`)
    .bind(id)
    .first<DreamRow>()
  return row ? toDream(row) : null
}

// Newest first. The page splits dreams from dreams come true.
export async function listDreams(db: D1Database): Promise<Dream[]> {
  const { results } = await db
    .prepare(`SELECT ${COLUMNS} FROM dreams ORDER BY created_at DESC`)
    .all<DreamRow>()
  return results.map(toDream)
}

// Every value goes through .bind(), never into the SQL text.
export async function insertDream(db: D1Database, input: DreamInput): Promise<Dream> {
  const dream: Dream = {
    ...input,
    id: `d_${crypto.randomUUID().slice(0, 8)}`,
    createdAt: new Date().toISOString(),
    wentOn: null,
  }
  await db
    .prepare(
      `INSERT INTO dreams (id, place, why, picture, dreamers, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      dream.id,
      dream.place,
      dream.why,
      dream.picture,
      JSON.stringify(dream.dreamerIds),
      dream.createdAt,
    )
    .run()
  return dream
}

// Changes what someone typed. Never touches went_on: only setWentOn does.
// null means there was no such dream.
export async function updateDream(
  db: D1Database,
  id: string,
  input: DreamInput,
): Promise<Dream | null> {
  const result = await db
    .prepare('UPDATE dreams SET place = ?, why = ?, picture = ?, dreamers = ? WHERE id = ?')
    .bind(input.place, input.why, input.picture, JSON.stringify(input.dreamerIds), id)
    .run()
  return result.meta.changes > 0 ? getDream(db, id) : null
}

// A date ticks a dream off; null moves it back. null result: no such dream.
export async function setWentOn(
  db: D1Database,
  id: string,
  wentOn: string | null,
): Promise<Dream | null> {
  const result = await db
    .prepare('UPDATE dreams SET went_on = ? WHERE id = ?')
    .bind(wentOn, id)
    .run()
  return result.meta.changes > 0 ? getDream(db, id) : null
}

// true when deleted; false when there was no such dream.
export async function deleteDream(db: D1Database, id: string): Promise<boolean> {
  const result = await db.prepare('DELETE FROM dreams WHERE id = ?').bind(id).run()
  return result.meta.changes > 0
}
