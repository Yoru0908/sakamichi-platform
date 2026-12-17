// 46log data adapter. Keep the calculation independent of transport, account data and the display layer.
import type { DashboardEntryLike } from './meguri-helpers.ts';
export type { MiguriGroupId } from '@/utils/auth-api';
export type ReplayEntry = DashboardEntryLike & { eventSlug?: string | null };
export { heldOf, entryLotteryCounts, isMiguriLotteryResult, laneMembers, lotteryResultCounts } from './meguri-helpers.ts';
export { attendedLives, SIGN_MINUTES, talkSecondsPerTicket, type LiveRecord } from './miguri-recap.ts';
export { yearOf } from './miguri-share.ts';
export const brand = { name: '46log', tag: '46log', url: '46log.com/miguri', sign: true, canvasPreview: false, languageSwitch: true };
