import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { CircleHelp, Download, LogOut, MessagesSquare, Moon, NotebookPen, Sun, UserRound, Users, type LucideIcon } from 'lucide-react';
import { BrandMark } from '@/components/BrandMark';
import { GuideModal, hasSeenGuide } from '@/components/GuideModal';
import { Button, ConfirmDialog } from '@/components/ui';
import { useAuth, useCurrentUser } from '@/features/auth/AuthContext';
import { useTheme } from '@/lib/theme';
import { usePwaInstall } from '@/lib/usePwaInstall';
import { cn } from '@/utils/cn';

type NavItem = { to: string; label: string; icon: LucideIcon };

const NAV: NavItem[] = [
  { to: '/notes', label: 'Notlar', icon: NotebookPen },
  { to: '/groups', label: 'Gruplar', icon: Users },
  { to: '/assistant', label: 'Asistan', icon: MessagesSquare },
  { to: '/profile', label: 'Profil', icon: UserRound },
];

export function AppLayout() {
  const { logout } = useAuth();
  const user = useCurrentUser();
  const { theme, toggleTheme } = useTheme();
  const { canInstall, promptInstall } = usePwaInstall();
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [guideOpen, setGuideOpen] = useState(() => !hasSeenGuide());
  const fullName = `${user.name} ${user.surName}`.trim();
  const isDark = theme === 'dark';

  return (
    <div className="min-h-dvh bg-paper lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)]">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-control focus:bg-sheet focus:px-4 focus:py-2"
      >
        İçeriğe geç
      </a>

      {/* Masaüstü kenar çubuğu */}
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-rule px-4 py-6 lg:flex">
        <div className="px-2">
          <BrandMark />
        </div>

        <nav aria-label="Ana menü" className="mt-10 flex flex-col gap-1">
          {NAV.map((item) => (
            <SidebarLink key={item.to} item={item} />
          ))}
        </nav>

        <div className="mt-auto space-y-2 border-t border-rule pt-4">
          {canInstall && (
            <button
              type="button"
              onClick={() => void promptInstall()}
              className="flex w-full items-center gap-3 rounded-control bg-quink-wash px-3 py-2 text-[0.9375rem] font-medium text-quink-deep transition-colors hover:brightness-95"
            >
              <Download className="size-[1.125rem]" />
              <span>Uygulamayı Yükle</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setGuideOpen(true)}
            className="flex w-full items-center gap-3 rounded-control px-3 py-2 text-[0.9375rem] font-medium text-graphite transition-colors hover:bg-sheet-sunk hover:text-ink"
          >
            <CircleHelp className="size-[1.125rem]" />
            <span>Kullanım Rehberi</span>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Gündüz moduna geç' : 'Gece moduna geç'}
            className="flex w-full items-center gap-3 rounded-control px-3 py-2 text-[0.9375rem] font-medium text-graphite transition-colors hover:bg-sheet-sunk hover:text-ink"
          >
            {isDark ? <Sun className="size-[1.125rem]" /> : <Moon className="size-[1.125rem]" />}
            <span>{isDark ? 'Gündüz Modu' : 'Gece Modu'}</span>
          </button>

          <div className="flex items-center gap-3 px-2">
            <Avatar name={fullName} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[0.9375rem] font-medium" title={fullName}>
                {fullName}
              </p>
              <p className="truncate text-sm text-graphite" title={user.eMail}>
                {user.eMail}
              </p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Çıkış yap"
              title="Çıkış yap"
              onClick={() => setConfirmLogout(true)}
              className="-mr-1 size-9"
            >
              <LogOut className="size-[1.125rem]" />
            </Button>
          </div>
        </div>
      </aside>

      {/* Mobil / tablet üst bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-rule bg-paper/90 px-4 backdrop-blur lg:hidden">
        <BrandMark />
        <div className="flex items-center gap-1">
          {canInstall && (
            <Button
              variant="ghost"
              size="icon"
              aria-label="Uygulamayı yükle"
              title="Uygulamayı yükle"
              onClick={() => void promptInstall()}
            >
              <Download className="size-5 text-quink" />
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            aria-label="Kullanım rehberi"
            title="Kullanım rehberi"
            onClick={() => setGuideOpen(true)}
          >
            <CircleHelp className="size-5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={isDark ? 'Gündüz moduna geç' : 'Gece moduna geç'}
            title={isDark ? 'Gündüz Modu' : 'Gece Modu'}
            onClick={toggleTheme}
          >
            {isDark ? <Sun className="size-5" /> : <Moon className="size-5" />}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Çıkış yap"
            onClick={() => setConfirmLogout(true)}
            className="-mr-2"
          >
            <LogOut className="size-5" />
          </Button>
        </div>
      </header>

      <main id="main" className="min-w-0 pb-24 lg:pb-0">
        <Outlet />
      </main>

      {/* Mobil / tablet alt sekme çubuğu */}
      <nav
        aria-label="Ana menü"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-rule bg-sheet/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
      >
        <ul className="mx-auto grid max-w-lg grid-cols-4">
          {NAV.map((item) => (
            <li key={item.to}>
              <TabLink item={item} />
            </li>
          ))}
        </ul>
      </nav>

      <GuideModal open={guideOpen} onClose={() => setGuideOpen(false)} />

      <ConfirmDialog
        open={confirmLogout}
        title="Çıkış yapılsın mı?"
        description="Tekrar girmek için e-posta ve şifreniz gerekecek."
        confirmLabel="Çıkış yap"
        tone="primary"
        onConfirm={() => {
          setConfirmLogout(false);
          logout();
        }}
        onCancel={() => setConfirmLogout(false)}
      />
    </div>
  );
}

function SidebarLink({ item }: { item: NavItem }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      className={({ isActive }) =>
        cn(
          'group flex h-11 items-center gap-3 rounded-control px-3 text-[0.9375rem] transition-colors',
          isActive ? 'text-ink' : 'text-graphite hover:bg-sheet-sunk hover:text-ink',
        )
      }
    >
      {({ isActive }) => (
        <>
          <Icon className={cn('size-[1.125rem] shrink-0', isActive && 'text-ink')} strokeWidth={isActive ? 2.25 : 1.75} />
          <span className={cn(isActive && 'marker-stroke font-semibold')}>{item.label}</span>
        </>
      )}
    </NavLink>
  );
}

function TabLink({ item }: { item: NavItem }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      className={({ isActive }) =>
        cn(
          'flex h-16 flex-col items-center justify-center gap-1 text-[0.75rem]',
          isActive ? 'font-semibold text-ink' : 'text-graphite',
        )
      }
    >
      {({ isActive }) => (
        <>
          <span
            className={cn(
              'grid h-7 w-12 place-items-center rounded-chip transition-colors',
              isActive && 'bg-marker text-marker-ink',
            )}
          >
            <Icon className="size-5" strokeWidth={isActive ? 2.25 : 1.75} />
          </span>
          {item.label}
        </>
      )}
    </NavLink>
  );
}

function Avatar({ name }: { name: string }) {
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]!.toLocaleUpperCase('tr-TR'))
      .join('') || '?';
  return (
    <span
      aria-hidden
      className="grid size-9 shrink-0 place-items-center rounded-full bg-ink font-serif text-sm font-semibold text-sheet"
    >
      {initials}
    </span>
  );
}
