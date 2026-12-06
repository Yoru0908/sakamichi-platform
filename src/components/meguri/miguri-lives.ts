import { getSakamichiHistory } from '@/utils/auth-api';
import type { LiveRecord } from './miguri-recap.ts';

/** Every 参加ログ record of the signed-in user (paged, at most 40 pages); null when it could not be read. */
export async function loadLiveRecords(): Promise<LiveRecord[] | null> {
  try {
    const records: LiveRecord[] = [];
    for (let offset: number | null = 0, page = 0; offset !== null && page < 40; page += 1) {
      const response = await getSakamichiHistory(offset);
      if (!response.success || !response.data) return null;
      records.push(...response.data.records);
      offset = response.data.nextOffset;
    }
    return records;
  } catch {
    return null;
  }
}
