import { useEffect, useState } from 'react';
import { useStore } from '@nanostores/react';
import { $mobileDrawerOpen, closeDrawer } from '@/stores/ui';
import { useLanguage } from '@/i18n/use-language';
import { $theme, toggleTheme } from '@/stores/theme';
import { $auth } from '@/stores/auth';
import { setLanguage, LANGUAGE_LABELS, type Language } from '@/stores/language';
import { t } from '@/i18n';
import { pageHref, MOBILE_NAV_GROUPS } from '@/utils/navigation';
import { X, Moon, Sun, Globe, User, LogIn, ChevronRight } from 'lucide-react';

const LANGUAGES: Language[] = ['zh', 'en', 'ja'];
const RELOAD_HREFS = new Set(['/blog', '/repo']);

interface Props {
  currentPath: string;
}

export default function MobileDrawer({ currentPath }: Props) {
  const isOpen = useStore($mobileDrawerOpen);
  const lang = useLanguage();
  const storedTheme = useStore($theme);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  // Static SSR is logged out/light; other islands may hydrate the stores first.
  const theme = mounted ? storedTheme : 'light';
  const auth = useStore($auth);

  return (
    <>
      {/* Overlay */}
      {isOpen && (
        <div
          className="fixed inset-x-0 bottom-0 top-14 z-40 bg-black/40 backdrop-blur-sm transition-opacity xl:hidden"
          onClick={closeDrawer}
        />
      )}

      {/* Drawer */}
      <div
        className={`fixed bottom-2 right-2 top-14 z-50 w-[min(22rem,calc(100vw-1rem))] overflow-hidden rounded-3xl border border-[var(--border-primary)] bg-[var(--bg-primary)] shadow-2xl transition-transform duration-300 ease-out xl:hidden ${
          isOpen ? 'translate-x-0' : 'translate-x-[calc(100%+2rem)]'
        }`}
      >
        <button
          onClick={closeDrawer}
          className="absolute right-3 top-3 z-10 rounded-full p-2 text-[var(--text-tertiary)] transition-colors hover:bg-[var(--bg-tertiary)]"
          aria-label={t('nav.close_menu', lang)}
        >
          <X size={20} />
        </button>

        <div className="h-full overflow-y-auto pb-6 pt-4">
          {/* Navigation groups */}
          {MOBILE_NAV_GROUPS.map((group) => (
            <div key={group.groupKey} className="mt-5 first:mt-4">
              <div className="px-5 py-1 text-xs font-semibold text-[var(--text-tertiary)] uppercase tracking-wider">
                {t(group.groupKey, lang)}
              </div>
              {group.items.map((item) => (
                <a
                  key={item.href}
                  href={pageHref(item.href)}
                  target={item.external ? '_blank' : undefined}
                  rel={item.external ? 'noopener noreferrer' : undefined}
                  onClick={closeDrawer}
                  {...(RELOAD_HREFS.has(item.href) ? { 'data-astro-reload': true } : {})}
                  className={`mx-2 flex items-center gap-3 rounded-2xl px-3 py-3 text-sm transition-colors ${
                    currentPath === item.href || currentPath.startsWith(item.href + '/')
                      ? 'text-[var(--color-brand-nogi)] bg-[var(--bg-secondary)] font-medium'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)]'
                  }`}
                >
                  <span>{t(item.labelKey, lang)}</span>
                </a>
              ))}
            </div>
          ))}

          {/* Account section */}
          <div className="mt-4">
            <div className="px-5 py-1 text-xs font-semibold text-[var(--text-tertiary)] uppercase tracking-wider">
              {t('nav.group.account', lang)}
            </div>
            {mounted && auth.isLoggedIn ? (
              <>
                <a
                  href="/user"
                  onClick={closeDrawer}
                  className="mx-2 flex items-center gap-3 rounded-2xl px-3 py-3 text-sm text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-tertiary)]"
                >
                  <User size={16} />
                  <span>{t('nav.user.profile', lang)}</span>
                  <ChevronRight size={14} className="ml-auto text-[var(--text-tertiary)]" />
                </a>
                <a
                  href="/account/favorites"
                  onClick={closeDrawer}
                  className="mx-2 flex items-center gap-3 rounded-2xl px-3 py-3 text-sm text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-tertiary)]"
                >
                  <span>{t('nav.user.favorites', lang)}</span>
                </a>
                <a
                  href="/account/settings"
                  onClick={closeDrawer}
                  className="mx-2 flex items-center gap-3 rounded-2xl px-3 py-3 text-sm text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-tertiary)]"
                >
                  <span>{t('nav.user.settings', lang)}</span>
                </a>
              </>
            ) : (
              <a
                href="/auth/login"
                onClick={closeDrawer}
                data-astro-reload
                className="mx-2 flex items-center gap-3 rounded-2xl px-3 py-3 text-sm text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-tertiary)]"
              >
                <LogIn size={16} />
                <span>{t('nav.login', lang)}</span>
              </a>
            )}
          </div>

          {/* Settings: theme + language */}
          <div className="mx-4 mt-6 space-y-2 border-t border-[var(--border-primary)] pt-4">
            <button
              onClick={toggleTheme}
              className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-sm text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-tertiary)]"
            >
              {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
              <span>{theme === 'light' ? t('theme.dark', lang) : t('theme.light', lang)}</span>
            </button>

            <div className="flex items-center gap-3 px-3 py-2.5 text-sm text-[var(--text-secondary)]">
              <Globe size={16} />
              <div className="flex gap-1">
                {LANGUAGES.map((l) => (
                  <button
                    key={l}
                    onClick={() => setLanguage(l)}
                    className={`px-2 py-1 rounded text-xs transition-colors ${
                      l === lang
                        ? 'bg-[var(--color-brand-nogi)] text-white'
                        : 'bg-[var(--bg-tertiary)] text-[var(--text-tertiary)] hover:text-[var(--text-secondary)]'
                    }`}
                  >
                    {LANGUAGE_LABELS[l]}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Version */}
          <div className="mt-6 px-5 text-xs text-[var(--text-tertiary)]">
            v0.1.0
          </div>
        </div>
      </div>
    </>
  );
}
