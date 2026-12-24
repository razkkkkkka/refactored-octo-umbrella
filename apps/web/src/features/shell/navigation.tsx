"use client";

import { cn } from "@clinic-os/ui";
import { House, MapPin, Settings, UsersRound } from "lucide-react";
import Link from "next/link";
import { useSelectedLayoutSegment } from "next/navigation";
import { useTranslations } from "next-intl";

const icons = { overview: House, branches: MapPin, members: UsersRound, settings: Settings };
export interface NavigationItem {
  key: keyof typeof icons;
  /** The path segment after the clinic's address, or null for the clinic's home. */
  segment: string | null;
}

/** Beside the page on wide screens, icons only on medium ones, along the bottom on phones. */
export function Navigation({ slug, items }: { slug: string; items: NavigationItem[] }) {
  const t = useTranslations("shell");
  const current = useSelectedLayoutSegment();
  return (
    <nav aria-label={t("navigation")} className="max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-30 max-md:border-t max-md:border-line max-md:bg-sunken max-md:pb-[env(safe-area-inset-bottom)]">
      <ul className="flex md:grid md:gap-1">
        {items.map(({ key, segment }) => {
          const Icon = icons[key];
          const active = segment === current;
          return (
            <li key={key} className="max-md:flex-1">
              <Link
                href={segment ? `/${slug}/${segment}` : `/${slug}`}
                aria-current={active ? "page" : undefined}
                title={t(key)}
                className={cn(
                  "flex items-center gap-3 rounded-control text-ink-2 hover:text-ink max-md:min-h-14 max-md:flex-col max-md:justify-center max-md:gap-0.5 max-md:text-caption md:min-h-11 md:px-3 md:max-wide:justify-center",
                  active && "font-semibold text-ink md:bg-accent-soft",
                )}
              >
                <Icon aria-hidden className={cn("size-5 shrink-0", active && "text-accent-text")} />
                <span className="md:max-wide:sr-only">{t(key)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
