import { Redis } from '@upstash/redis';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const KEY = 'shopping_list';
const DAYS_30 = 30 * 24 * 60 * 60 * 1000;

type Item = { id: number; updated?: number; deleted?: boolean };

export async function POST(request: Request) {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) {
    return NextResponse.json({ error: 'Keine Datenbank verbunden' }, { status: 503 });
  }

  const incoming = await request.json();
  if (!Array.isArray(incoming)) {
    return NextResponse.json({ error: 'Ungültige Daten' }, { status: 400 });
  }

  const redis = new Redis({ url, token });
  const stored = (await redis.get<Item[]>(KEY)) || [];

  // Pro Artikel gewinnt die neuere Änderung
  const map = new Map<number, Item>();
  for (const item of [...stored, ...(incoming as Item[])]) {
    const old = map.get(item.id);
    if (!old || (item.updated || 0) > (old.updated || 0)) map.set(item.id, item);
  }

  // Alte Löschvermerke nach 30 Tagen aufräumen
  const result = Array.from(map.values()).filter(
    item => !item.deleted || Date.now() - (item.updated || 0) < DAYS_30
  );

  await redis.set(KEY, result);
  return NextResponse.json(result);
}
