import type { EventMemoData, EventPublicProfile, EventHistoryPayload, EventRankingEntry, AttendanceGroup } from '../../workers/shared/event-attendance.ts';
import { API_CONFIG } from './constants.ts';

// ── Types ──
export interface AuthUser {
  id: string;
  email: string;
  displayName: string | null;
  avatarUrl: string | null;
  role: 'guest' | 'member' | 'verified' | 'translator' | 'admin';
  isFirstLogin: boolean;
  oshiMember: string | null;
  verificationStatus: 'none' | 'pending' | 'approved' | 'rejected';
  geoStatus: string | null;
  paymentStatus: string | null;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
  displayName?: string;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  message?: string;
  error?: string;
  data?: T;
}

export interface LoginResponse {
  user: AuthUser;
}

export interface RegisterResponse {
  message: string;
}

// ── Base fetch helpers ──
const AUTH_BASE = `${API_CONFIG.baseUrl}${API_CONFIG.endpoints.auth}`;
const USER_BASE = `${API_CONFIG.baseUrl}/api/user`;
const ADMIN_BASE = `${API_CONFIG.baseUrl}/api/manage`;
const MIGURI_BASE = `${API_CONFIG.baseUrl}${API_CONFIG.endpoints.miguri}`;

export type MiguriGroupId = 'nogizaka' | 'hinatazaka' | 'sakurazaka';
export type MiguriEntryStatus = 'planned' | 'won' | 'lost' | 'paid';
export type MiguriEntrySource = 'manual' | 'fortunemusic' | 'fortunemeets';
export type MiguriEntryCategory = '個別ミーグリ' | '全国ミーグリ' | 'リアミ' | 'サイン会' | 'その他';

export interface MiguriWindow {
  label: string;
  start: string;
  end: string;
}

export interface MiguriSlot {
  date: string;
  slotNumber: number;
  receptionStart: string;
  startTime: string;
  receptionEnd: string;
  endTime: string;
  members: string[];
}

export interface MiguriEvent {
  slug: string;
  group: MiguriGroupId;
  title: string;
  sourceUrl: string;
  saleType: string;
  windows: MiguriWindow[];
  dates: string[];
  members: string[];
  slots: MiguriSlot[];
  syncedAt: string;
}

export interface MiguriEntry {
  id: string;
  eventSlug: string;
  eventTitle: string | null;
  group: MiguriGroupId | null;
  member: string;
  date: string;
  slot: number;
  tickets: number;
  status: MiguriEntryStatus;
  startTime: string | null;
  endTime: string | null;
  source: MiguriEntrySource;
  sourceKey: string | null;
  category: MiguriEntryCategory | null;
  venue: string | null;
  appliedTickets: number;
  wonTickets: number;
  paidTickets: number;
  /** 失効：未付款而失効的中签张数；Music 保有还须以 paidTickets 为上限 */
  lapsedTickets?: number;
  /** Meets 保障：用 1 次落选后发的 R 序列号应募的张数（那张碟已在落选时算过）。null = 旧扩展同步，不知道 */
  rescueTickets?: number | null;
  /** 保障应募里中签的张数；null = 不知道 */
  rescueWonTickets?: number | null;
  unitPriceYen: number;
  spendYen: number;
  signLots: number;
  applicationRound: string | null;
  sourceSyncedAt: string | null;
}

export interface MiguriGoogleCalendarStatus {
  connected: boolean;
  email: string | null;
  calendarId: string | null;
  syncEnabled: boolean;
}

export interface MiguriEventsPayload {
  authenticated: boolean;
  events: MiguriEvent[];
  favorites: string[];
  entries: MiguriEntry[];
  googleCalendar: MiguriGoogleCalendarStatus;
}

export interface CreateMiguriEntriesRequest {
  eventSlug: string;
  date: string;
  slots: number[];
  members: string[];
  tickets: number;
  status: MiguriEntryStatus;
}

export interface UpdateMiguriEntryRequest {
  member: string;
  date: string;
  slot: number;
  tickets: number;
  status: MiguriEntryStatus;
}

export interface MiguriGoogleCalendarUrlPayload {
  url: string;
}

export type MiguriCalendarFeedGroup = MiguriGroupId | 'all';

export interface MiguriCalendarSubscription {
  active: boolean;
  httpsUrl?: string;
  webcalUrl?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface MiguriEntriesPayload {
  entries: MiguriEntry[];
}

export interface MiguriEntryPayload {
  entry: MiguriEntry;
}

export interface MiguriImportRecord {
  source: Exclude<MiguriEntrySource, 'manual'>;
  sourceKey: string;
  category: MiguriEntryCategory;
  member: string;
  date: string;
  slot: number;
  appliedTickets: number;
  wonTickets: number;
  paidTickets: number;
  /** 失効：未付款而失效的中签张数；Music 保有还须以 paidTickets 为上限 */
  lapsedTickets?: number;
  unitPriceYen: number;
  spendYen: number;
  signLots: number;
  applicationRound: string;
  sourceSyncedAt: string;
  eventSlug: string;
  title: string;
  venue: string;
  group: MiguriGroupId | null;
  resultStatus?: 'pending' | 'won' | 'lost' | 'paid';
}

export interface MiguriImportPayload {
  entries: MiguriEntry[];
  imported: number;
  created: number;
  updated: number;
  duplicates: number;
}

function miguriFetch<T>(path: string, options?: RequestInit): Promise<ApiResponse<T>> {
  return apiFetch<T>(`${MIGURI_BASE}${path}`, options);
}

function miguriUrl(path: string): string {
  return `${MIGURI_BASE}${path}`;
}

/** 46log 参加ログ: the signed-in user's marked days of one group-year (401 → token refresh, then logged out). */
export function getSakamichiEventMarks(grp: string, year: number): Promise<ApiResponse<{ mine: string[] }>> {
  return miguriFetch(`/sakamichi-events/marks?grp=${grp}&year=${year}`);
}

export function setSakamichiEventMark(id: string, on: boolean): Promise<ApiResponse<{ id: string; marked: boolean }>> {
  return miguriFetch(`/sakamichi-events/marks/${encodeURIComponent(id)}`, { method: on ? 'PUT' : 'DELETE' });
}

export function getSakamichiHistory(offset = 0): Promise<ApiResponse<EventHistoryPayload>> {
  return miguriFetch(`/sakamichi-events/history?offset=${offset}`);
}
export function getSakamichiEventMemo(id: string): Promise<ApiResponse<{ marked: boolean; memo: EventMemoData; updatedAt: number | null }>> {
  return miguriFetch(`/sakamichi-events/memos/${encodeURIComponent(id)}`);
}
export interface EventMemoWriteRequest extends EventMemoData { expectedUpdatedAt: number | null }
export function saveSakamichiEventMemo(id: string, memo: EventMemoData, expectedUpdatedAt: number | null): Promise<ApiResponse<{ marked: boolean; memo: EventMemoData; updatedAt: number }>> {
  const body: EventMemoWriteRequest = { ...memo, expectedUpdatedAt };
  return miguriFetch(`/sakamichi-events/memos/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(body) });
}
export function getSakamichiEventProfile(): Promise<ApiResponse<EventPublicProfile>> {
  return miguriFetch('/sakamichi-events/profile');
}
export function setSakamichiEventProfile(profile: EventPublicProfile): Promise<ApiResponse<EventPublicProfile>> {
  return miguriFetch('/sakamichi-events/profile', { method: 'PUT', body: JSON.stringify(profile) });
}
export function getSakamichiRanking(grp?: AttendanceGroup): Promise<ApiResponse<{ ranking: EventRankingEntry[]; asOf: string }>> {
  return miguriFetch(`/sakamichi-events/ranking${grp ? `?grp=${grp}` : ''}`);
}

export function getMiguriCalendarIcsUrl(): string {
  return miguriUrl('/calendar.ics');
}

export function getMiguriLotteryCalendarUrls(group: MiguriCalendarFeedGroup): {
  httpsUrl: string;
  webcalUrl: string;
} {
  const feedPath = group === 'all' ? 'all-groups' : group;
  const httpsUrl = miguriUrl(`/calendar/lottery/${feedPath}.ics`);
  return {
    httpsUrl,
    webcalUrl: httpsUrl.replace(/^https:/, 'webcal:'),
  };
}

function getPublicCalendarUrls(path: string): {
  httpsUrl: string;
  webcalUrl: string;
} {
  const httpsUrl = miguriUrl(`/calendar/${path}`);
  return {
    httpsUrl,
    webcalUrl: httpsUrl.replace(/^https:/, 'webcal:'),
  };
}

export function getOfficialScheduleCalendarUrls(group: MiguriGroupId): {
  httpsUrl: string;
  webcalUrl: string;
} {
  return getPublicCalendarUrls(`official/${group}.ics`);
}

export function getCompleteGroupCalendarUrls(group: MiguriGroupId): {
  httpsUrl: string;
  webcalUrl: string;
} {
  return getPublicCalendarUrls(`complete/${group}.ics`);
}

export function getMiguriCalendarSubscription(): Promise<ApiResponse<MiguriCalendarSubscription>> {
  return miguriFetch<MiguriCalendarSubscription>('/calendar/subscription');
}

export function createMiguriCalendarSubscription(): Promise<ApiResponse<MiguriCalendarSubscription>> {
  return miguriFetch<MiguriCalendarSubscription>('/calendar/subscription', { method: 'POST' });
}

export function regenerateMiguriCalendarSubscription(): Promise<ApiResponse<MiguriCalendarSubscription>> {
  return miguriFetch<MiguriCalendarSubscription>('/calendar/subscription/regenerate', { method: 'POST' });
}

export function revokeMiguriCalendarSubscription(): Promise<ApiResponse<MiguriCalendarSubscription>> {
  return miguriFetch<MiguriCalendarSubscription>('/calendar/subscription', { method: 'DELETE' });
}

export function getGoogleCalendarConnectUrl(returnTo = '/prototypes/miguri'): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${AUTH_BASE}/google/calendar?origin=${encodeURIComponent(origin)}&returnTo=${encodeURIComponent(returnTo)}`;
}

export function getMiguriGoogleCalendarUrl(entryId: string): Promise<ApiResponse<MiguriGoogleCalendarUrlPayload>> {
  return miguriFetch<MiguriGoogleCalendarUrlPayload>(`/calendar/google-url?entryId=${encodeURIComponent(entryId)}`);
}

export function disconnectGoogleCalendar(): Promise<ApiResponse<{ disconnected: boolean }>> {
  return miguriFetch<{ disconnected: boolean }>('/calendar/google-disconnect', { method: 'POST' });
}

export function getMiguriEvents(): Promise<ApiResponse<MiguriEventsPayload>> {
  return miguriFetch<MiguriEventsPayload>('/events');
}

export function createMiguriEntries(payload: CreateMiguriEntriesRequest): Promise<ApiResponse<MiguriEntriesPayload>> {
  return miguriFetch<MiguriEntriesPayload>('/entries', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export type AppPayLedger = {
  owner: string;
  totals: { year: string; game: string; count: number; yen: number }[];
};
export type LedgerRow = { year:string; source:string; count:number; yen:number };
export const ledgerTotals = () => miguriFetch<{shopOwner:string; totals:LedgerRow[]}>('/ledger', {cache:'no-store'});
export const clearShop = (owner:string) => miguriFetch<{cleared:boolean}>('/shop', {
  method:'DELETE', body:JSON.stringify({owner}),
});
export const appPayTotals = () => miguriFetch<AppPayLedger>('/app-pay');
export const clearAppPay = (owner: string) => miguriFetch<{cleared: boolean}>('/app-pay', {
  method: 'DELETE', body: JSON.stringify({owner}),
});

export function importMiguriEntries(records: MiguriImportRecord[]): Promise<ApiResponse<MiguriImportPayload>> {
  return miguriFetch<MiguriImportPayload>('/entries/import', {
    method: 'POST',
    body: JSON.stringify({ records }),
  });
}

export function updateMiguriEntry(entryId: string, payload: UpdateMiguriEntryRequest): Promise<ApiResponse<MiguriEntryPayload>> {
  return miguriFetch<MiguriEntryPayload>(`/entries/${encodeURIComponent(entryId)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function deleteMiguriEntry(entryId: string): Promise<ApiResponse> {
  return miguriFetch(`/entries/${encodeURIComponent(entryId)}`, {
    method: 'DELETE',
  });
}

export async function downloadMiguriCalendarIcs(): Promise<{ success: boolean; error?: string; blob?: Blob }> {
  try {
    const res = await fetch(getMiguriCalendarIcsUrl(), {
      credentials: 'include',
    });

    if (res.status === 401) {
      const refreshed = await refreshToken();
      if (refreshed) {
        const retry = await fetch(getMiguriCalendarIcsUrl(), { credentials: 'include' });
        if (!retry.ok) return { success: false, error: 'calendar_export_failed' };
        return { success: true, blob: await retry.blob() };
      }
    }

    if (!res.ok) return { success: false, error: 'calendar_export_failed' };
    return { success: true, blob: await res.blob() };
  } catch {
    return { success: false, error: 'network_error' };
  }
}

export async function openMiguriCalendarIcs(): Promise<boolean> {
  const result = await downloadMiguriCalendarIcs();
  if (!result.success || !result.blob) return false;

  const url = URL.createObjectURL(result.blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'miguri.ics';
  link.click();
  URL.revokeObjectURL(url);
  return true;
}

export async function openMiguriGoogleCalendar(entryId: string): Promise<boolean> {
  const res = await getMiguriGoogleCalendarUrl(entryId);
  const url = res.data?.url;
  if (!res.success || !url) return false;
  window.open(url, '_blank', 'noopener,noreferrer');
  return true;
}

export function canUseBrowserCalendarActions(): boolean {
  return typeof window !== 'undefined' && typeof document !== 'undefined';
}

// ── Sold-out analysis ──

export interface MiguriSoldOutRound {
  round: number;
  windowLabel: string;
  capturedAt: string;
  memberCount: number;
  cellCount: number;
}

export interface MiguriSoldOutCell {
  round: number;
  date: string;
  slot: number;
  member: string;
}

export interface MiguriSoldOutPayload {
  event: {
    slug: string;
    group: string;
    title: string;
    sourceUrl: string;
  };
  dates: string[];
  slotNumbers: number[];
  members: string[];
  rounds: MiguriSoldOutRound[];
  cells: MiguriSoldOutCell[];
  memberTotals: Record<string, number>;
  structureAvailable?: boolean;
  slotsByDate?: Record<string, number[]>;
  memberSlotKeys?: Record<string, string[]>;
}

export interface MiguriSoldOutHistoryEvent {
  slug: string;
  group: MiguriGroupId;
  title: string;
  sourceUrl: string;
  archived: boolean;
  roundCount: number;
  latestRound: number | null;
  lastCapturedAt: string | null;
  firstDate: string | null;
  lastDate: string | null;
}

export function getMiguriSoldOutHistory(): Promise<ApiResponse<{ events: MiguriSoldOutHistoryEvent[] }>> {
  return miguriFetch<{ events: MiguriSoldOutHistoryEvent[] }>('/soldout-history', { credentials: 'omit' });
}

export function getMiguriSoldOut(eventSlug: string): Promise<ApiResponse<MiguriSoldOutPayload>> {
  return miguriFetch<MiguriSoldOutPayload>(`/soldout?event=${encodeURIComponent(eventSlug)}`);
}

export type FortuneMeetsMode = 'real' | 'online';

export interface FortuneMeetsSlot {
  id: string;
  date: string;
  dateLabel: string;
  venue: string;
  part: number;
  partLabel: string;
  members: string[];
  closedMembers: string[];
}

export interface FortuneMeetsMemberSummary {
  name: string;
  closedCount: number;
  totalCount: number;
}

export interface FortuneMeetsAwardAnalysis {
  awardId: number;
  mode: FortuneMeetsMode;
  name: string;
  title: string;
  group: MiguriGroupId;
  groupName: string;
  sourceUrl: string;
  sourceConfigUrl: string;
  slots: FortuneMeetsSlot[];
  members: string[];
  memberTotals: Record<string, number>;
  memberClosedTotals: Record<string, number>;
  memberSummaries: FortuneMeetsMemberSummary[];
  totalCells: number;
  closedCells: number;
  openCells: number;
  closedRate: number;
  updatedAt: string;
}

export interface FortuneMeetsLotteryPayload {
  eventId: string;
  eventName: string;
  artistName: string;
  group: MiguriGroupId;
  groupName: string;
  sourceUrl: string;
  sourceConfigUrl: string;
  awards: FortuneMeetsAwardAnalysis[];
  updatedAt: string;
}

export function getMiguriLottery(artist = 'sakurazaka46', event = '15th'): Promise<ApiResponse<FortuneMeetsLotteryPayload>> {
  return miguriFetch<FortuneMeetsLotteryPayload>(`/lottery?artist=${encodeURIComponent(artist)}&event=${encodeURIComponent(event)}`);
}


async function apiFetch<T>(
  url: string,
  options: RequestInit = {},
): Promise<ApiResponse<T>> {
  try {
    const res = await fetch(url, {
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
      ...options,
    });

    const data = await res.json() as ApiResponse<T>;

    // Auto-refresh: if 401 and not already refreshing
    if (res.status === 401 && !url.includes('/refresh')) {
      const refreshed = await refreshToken();
      if (refreshed) {
        const retry = await fetch(url, {
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            ...options.headers,
          },
          ...options,
        });
        return await retry.json() as ApiResponse<T>;
      }
    }

    return data;
  } catch (err) {
    console.error('[apiFetch]', url, err);
    return { success: false, error: 'network_error', message: '网络连接失败，请检查网络或稍后重试' };
  }
}

function authFetch<T>(path: string, options?: RequestInit): Promise<ApiResponse<T>> {
  return apiFetch<T>(`${AUTH_BASE}${path}`, options);
}

function userFetch<T>(path: string, options?: RequestInit): Promise<ApiResponse<T>> {
  return apiFetch<T>(`${USER_BASE}${path}`, options);
}

function adminFetch<T>(path: string, options?: RequestInit): Promise<ApiResponse<T>> {
  return apiFetch<T>(`${ADMIN_BASE}${path}`, options);
}

// ── Auth API ──

export async function login(req: LoginRequest): Promise<ApiResponse<LoginResponse>> {
  return authFetch<LoginResponse>('/login', {
    method: 'POST',
    body: JSON.stringify(req),
  });
}

export async function register(req: RegisterRequest): Promise<ApiResponse<RegisterResponse>> {
  return authFetch<RegisterResponse>('/register', {
    method: 'POST',
    body: JSON.stringify(req),
  });
}

export async function logout(): Promise<ApiResponse> {
  return authFetch('/logout', { method: 'POST' });
}

export async function fetchMe(): Promise<ApiResponse<{ user: AuthUser }>> {
  return authFetch<{ user: AuthUser }>('/me');
}

// Refresh tokens are single-use (the server revokes the old one on rotation). Requests that hit 401 at the same
// time must share one refresh call; otherwise the second call presents an already-revoked token, fails, and its
// caller looks signed out until a full reload.
let pendingRefresh: Promise<boolean> | null = null;

export function refreshToken(): Promise<boolean> {
  if (!pendingRefresh) {
    // The timeout guarantees the shared promise settles, so one stalled connection cannot block every later refresh.
    pendingRefresh = fetch(`${AUTH_BASE}/refresh`, { method: 'POST', credentials: 'include', signal: AbortSignal.timeout(10000) })
      .then((res) => res.ok, () => false)
      .finally(() => { pendingRefresh = null; });
  }
  return pendingRefresh;
}

export async function verifyEmail(token: string): Promise<ApiResponse> {
  return authFetch(`/verify?token=${encodeURIComponent(token)}`);
}

// ── OAuth ──

export function getOAuthUrl(provider: 'discord' | 'google' | 'twitter', options: { returnTo?: string } = {}): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const params = new URLSearchParams({ origin });
  if (options.returnTo) params.set('returnTo', options.returnTo);
  return `${AUTH_BASE}/${provider}?${params.toString()}`;
}

// ── User Profile ──

export interface OAuthLink {
  provider: string;
  email: string;
  name: string;
  avatar: string | null;
  linkedAt: string;
}

export interface SubscriptionInfo {
  plan: string;
  status: string;
  payment_method: string;
  paid_at: string;
  expires_at: string | null;
}

export interface PaymentLinkInfo {
  platform: string;
  email: string | null;
  linkedAt: string;
}

export interface UserProfile {
  user: AuthUser;
  oauthLinks: OAuthLink[];
  subscription: SubscriptionInfo | null;
  paymentLinks: PaymentLinkInfo[];
  createdAt: string;
  lastLoginAt: string | null;
}

export interface DiscordMembershipStatus {
  configured: boolean;
  linked: boolean;
  discordUserId: string | null;
  inviteUrl: string;
  activePlans: string[];
  targetRoleIds: string[];
  appliedRoleIds: string[];
  removedRoleIds: string[];
  errors: string[];
  inGuild: boolean | null;
}

export async function getProfile(): Promise<ApiResponse<UserProfile>> {
  return userFetch<UserProfile>('/profile');
}

export async function updateProfile(
  data: { displayName?: string },
): Promise<ApiResponse> {
  return userFetch('/profile', {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

export async function getDiscordMembershipStatus(): Promise<ApiResponse<DiscordMembershipStatus>> {
  return userFetch<DiscordMembershipStatus>('/discord/status');
}

export async function syncDiscordMembershipRoles(): Promise<ApiResponse<DiscordMembershipStatus>> {
  return userFetch<DiscordMembershipStatus>('/discord/sync', { method: 'POST' });
}

// ── Password Change ──

export async function changePassword(
  data: { currentPassword: string; newPassword: string },
): Promise<ApiResponse> {
  return userFetch('/password', {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

// ── User Preferences ──

export interface UserPreferences {
  oshiMember: string | null;
  followedMembers: string[];
}

export interface UserFavoritesPayload {
  favorites: { name: string; group: string; addedAt: string }[];
}

export async function getPreferences(): Promise<ApiResponse<UserPreferences>> {
  return authFetch<UserPreferences>('/preferences');
}

export async function updatePreferences(
  prefs: Partial<UserPreferences>,
): Promise<ApiResponse> {
  return userFetch('/preferences', {
    method: 'PUT',
    body: JSON.stringify(prefs),
  });
}

export async function getFavorites(): Promise<ApiResponse<UserFavoritesPayload>> {
  return userFetch<UserFavoritesPayload>('/favorites');
}

export async function syncFavorites(
  favorites: { name: string; group: string }[],
): Promise<ApiResponse> {
  return userFetch('/favorites', {
    method: 'PUT',
    body: JSON.stringify({ favorites }),
  });
}

// ── Episode Bookmarks (Sakumimi) ──

export async function getBookmarks(): Promise<ApiResponse<{ bookmarks: { episodeId: number; note: string | null; addedAt: string }[] }>> {
  return userFetch<{ bookmarks: { episodeId: number; note: string | null; addedAt: string }[] }>('/bookmarks');
}

export async function addBookmark(episodeId: number): Promise<ApiResponse> {
  return userFetch('/bookmarks', {
    method: 'POST',
    body: JSON.stringify({ episodeId }),
  });
}

// ── Payment Links ──

export interface PaymentLink {
  id: string;
  platform: string;
  platform_user_id: string | null;
  platform_email: string | null;
  linked_at: string;
}

export async function getPaymentLinks(): Promise<ApiResponse<{ links: PaymentLink[] }>> {
  return userFetch<{ links: PaymentLink[] }>('/payment-links');
}

export async function addPaymentLink(
  data: { platform: string; platformUserId?: string; platformEmail?: string },
): Promise<ApiResponse> {
  return userFetch('/payment-links', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function removePaymentLink(platform: string): Promise<ApiResponse> {
  return userFetch(`/payment-links?platform=${platform}`, {
    method: 'DELETE',
  });
}

// ── Invite Codes ──

export async function redeemInviteCode(code: string): Promise<ApiResponse<{ plan: string; expiresAt: string | null }>> {
  return authFetch<{ plan: string; expiresAt: string | null }>('/redeem-invite', {
    method: 'POST',
    body: JSON.stringify({ code }),
  });
}

// ── Episode Bookmarks (Sakumimi) ──

export async function removeBookmark(episodeId: number): Promise<ApiResponse> {
  return userFetch('/bookmarks', {
    method: 'DELETE',
    body: JSON.stringify({ episodeId }),
  });
}

// ── User Verification Request ──

export async function requestVerification(reason: string): Promise<ApiResponse<{ status: string }>> {
  return userFetch<{ status: string }>('/request-verification', {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

// ── Admin API ──

export interface AdminStats {
  total_users: number;
  paid_users: number;
  pending_users: number;
  active_subs: number;
  expired_subs: number;
  unmatched_pending: number;
  active_codes: number;
}

export interface AdminUser {
  id: string;
  email: string;
  display_name: string | null;
  avatar_url: string | null;
  role: string;
  verification_status: string;
  geo_status: string | null;
  payment_status: string | null;
  verification_reason: string | null;
  verification_requested_at: string | null;
  verification_resolved_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminSubscription {
  id: string;
  user_id: string;
  email: string;
  display_name: string | null;
  plan: string;
  status: string;
  payment_method: string | null;
  payment_ref: string | null;
  amount_cents: number | null;
  currency: string | null;
  paid_at: string | null;
  expires_at: string | null;
  created_at: string;
}

export interface AdminInviteCode {
  code: string;
  created_by: string;
  plan: string;
  max_uses: number;
  used_count: number;
  duration_days: number | null;
  expires_at: string | null;
  created_at: string;
  used_by_users: string | null;
}

export interface AdminUnmatchedPayment {
  id: string;
  platform: string;
  order_id: string | null;
  platform_user_id: string | null;
  amount: string | null;
  remark: string | null;
  resolved_at: string | null;
  resolved_user_id: string | null;
  created_at: string;
}

/** 46log 活跃度 (workers/auth routes/activity.ts). 403 for every admin except the configured viewer. */
export interface AdminActivity {
  days: number;
  summary: Record<'users' | 'visitors', { people: number; returning: number; views: number; ms: number }>;
  daily: { day: string; users: number; visitors: number; views: number; ms: number }[];
  devices: { mobile: number; desktop: number };
  users: { id: string; name: string | null; lastDay: string; activeDays: number; views: number; ms: number }[];
  pages: { path: string; views: number; ms: number }[];
  sections: { section: string; views: number; ms: number }[];
}

export async function getAdminActivity(days = 30): Promise<ApiResponse<AdminActivity>> {
  return adminFetch<AdminActivity>(`/activity?days=${days}`, { cache: 'no-store' });
}

export async function getAdminStats(): Promise<ApiResponse<{ stats: AdminStats }>> {
  return adminFetch<{ stats: AdminStats }>('/stats');
}

export async function getAdminVerifications(status = 'pending'): Promise<ApiResponse<{ users: AdminUser[] }>> {
  return adminFetch<{ users: AdminUser[] }>(`/verifications?status=${status}`, { cache: 'no-store' });
}

export async function resolveVerification(userId: string, action: 'approve' | 'reject'): Promise<ApiResponse> {
  return adminFetch('/verifications/resolve', {
    method: 'POST',
    body: JSON.stringify({ userId, action }),
  });
}

export async function getAdminSubscriptions(status = 'active'): Promise<ApiResponse<{ subscriptions: AdminSubscription[] }>> {
  return adminFetch<{ subscriptions: AdminSubscription[] }>(`/subscriptions?status=${status}`);
}

export async function getAdminInviteCodes(): Promise<ApiResponse<{ codes: AdminInviteCode[] }>> {
  return adminFetch<{ codes: AdminInviteCode[] }>('/invite-codes');
}

export async function createInviteCode(data: {
  plan?: string;
  maxUses?: number;
  durationDays?: number | null;
  expiresInDays?: number | null;
}): Promise<ApiResponse<{ code: string; plan: string; maxUses: number }>> {
  return adminFetch('/invite-codes', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function getAdminUnmatchedPayments(pendingOnly = true): Promise<ApiResponse<{ payments: AdminUnmatchedPayment[] }>> {
  return adminFetch<{ payments: AdminUnmatchedPayment[] }>(`/unmatched-payments?pending=${pendingOnly}`);
}

export async function resolveUnmatchedPayment(paymentId: string, userId: string, plan?: string): Promise<ApiResponse> {
  return adminFetch('/unmatched-payments/resolve', {
    method: 'POST',
    body: JSON.stringify({ paymentId, userId, plan }),
  });
}

// ── Repo Community API ──

const REPO_BASE = `${API_CONFIG.baseUrl}/api/repo`;

function repoFetch<T>(path: string, options?: RequestInit): Promise<ApiResponse<T>> {
  return apiFetch<T>(`${REPO_BASE}${path}`, options);
}

export interface RepoReaction {
  lemon: number;
  sweet: number;
  funny: number;
  pray: number;
}

export type RepoWorkStatus = 'draft' | 'published';

export interface RepoWorkItem {
  id: string;
  userId: string | null;
  userName: string;
  memberId: string;
  memberName: string;
  groupId: string;
  customMemberAvatar?: string;
  userAvatar?: string;
  eventDate: string;
  eventType: string;
  slotNumber: number;
  ticketCount: number;
  nickname: string;
  messages: Array<{ id: string; speaker: 'me' | 'member' | 'narration'; text: string; imageUrl?: string; imagePairWithPrevious?: boolean; narrationColor?: string }>;
  tags: string[];
  template: string;
  reactions: RepoReaction;
  myReactions: string[];
  isPublic: boolean;
  createdAt: string;
  updatedAt?: string;
  status?: RepoWorkStatus;
}

export interface ListRepoParams {
  group?: string;
  memberId?: string;
  tag?: string;
  query?: string;
  status?: RepoWorkStatus | 'all';
  sort?: 'latest' | 'popular';
  page?: number;
  limit?: number;
}

export interface ListRepoResponse {
  repos: RepoWorkItem[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export interface RepoStatsResponse {
  total: number;
  creators: number;
  today: number;
}

export interface CreateRepoPayload {
  memberId: string;
  memberName: string;
  groupId: string;
  customMemberAvatar?: string;
  userAvatar?: string;
  eventDate: string;
  eventType: string;
  slotNumber: number;
  ticketCount: number;
  nickname: string;
  messages: Array<{ speaker: string; text: string; imageUrl?: string; imagePairWithPrevious?: boolean; narrationColor?: string }>;
  tags: string[];
  template: string;
  isPublic: boolean;
}

export async function listRepoWorks(params: ListRepoParams = {}): Promise<ApiResponse<ListRepoResponse>> {
  const q = new URLSearchParams();
  if (params.group) q.set('group', params.group);
  if (params.memberId) q.set('memberId', params.memberId);
  if (params.tag) q.set('tag', params.tag);
  if (params.query) q.set('q', params.query);
  if (params.status) q.set('status', params.status);
  if (params.sort) q.set('sort', params.sort);
  if (params.page) q.set('page', String(params.page));
  if (params.limit) q.set('limit', String(params.limit));
  const qs = q.toString();
  return repoFetch<ListRepoResponse>(`/works${qs ? `?${qs}` : ''}`);
}

export async function createRepoWork(payload: CreateRepoPayload): Promise<ApiResponse<{ id: string }>> {
  return repoFetch<{ id: string }>('/works', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateRepoWork(id: string, payload: CreateRepoPayload): Promise<ApiResponse<{ id: string; created: boolean; status: RepoWorkStatus }>> {
  return repoFetch<{ id: string; created: boolean; status: RepoWorkStatus }>(`/works/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function deleteRepoWork(id: string): Promise<ApiResponse> {
  return repoFetch(`/works/${id}`, { method: 'DELETE' });
}

export async function reactToRepo(workId: string, type: 'lemon' | 'sweet' | 'funny' | 'pray'): Promise<ApiResponse<{ type: string; reacted: boolean; count: number }>> {
  return repoFetch<{ type: string; reacted: boolean; count: number }>(`/works/${workId}/react`, {
    method: 'POST',
    body: JSON.stringify({ type }),
  });
}

export async function getMyRepoWorks(params: ListRepoParams = {}): Promise<ApiResponse<ListRepoResponse>> {
  const q = new URLSearchParams();
  if (params.group) q.set('group', params.group);
  if (params.memberId) q.set('memberId', params.memberId);
  if (params.tag) q.set('tag', params.tag);
  if (params.query) q.set('q', params.query);
  if (params.status) q.set('status', params.status);
  if (params.sort) q.set('sort', params.sort);
  if (params.page) q.set('page', String(params.page));
  if (params.limit) q.set('limit', String(params.limit));
  const qs = q.toString();
  return repoFetch<ListRepoResponse>(`/my-works${qs ? `?${qs}` : ''}`);
}

export async function getRepoWork(id: string): Promise<ApiResponse<RepoWorkItem>> {
  return repoFetch<RepoWorkItem>(`/works/${id}`);
}

export async function getRepoStats(): Promise<ApiResponse<RepoStatsResponse>> {
  return repoFetch<RepoStatsResponse>('/stats');
}
