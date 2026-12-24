"use client";

import type { OrganizationSummary } from "@clinic-os/domain";
import { Avatar, Button, Menu, MenuItem } from "@clinic-os/ui";
import { Check, ChevronsUpDown, LogOut, Plus, UserRound } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { signOut } from "../auth/actions";

export function ClinicMenu({ current, clinics }: { current: OrganizationSummary; clinics: OrganizationSummary[] }) {
  const t = useTranslations("clinics");
  return (
    <Menu
      align="start"
      trigger={
        <Button variant="quiet" aria-label={`${t("switch")}: ${current.name}`} className="min-w-0 px-2">
          <span className="truncate">{current.name}</span>
          <ChevronsUpDown aria-hidden className="text-ink-2" />
        </Button>
      }
    >
      {clinics.map((clinic) => (
        <MenuItem key={clinic.slug} asChild>
          <Link href={`/${clinic.slug}`} aria-current={clinic.slug === current.slug ? "true" : undefined}>
            <span className="max-w-72 flex-1 truncate">{clinic.name}</span>
            {clinic.slug === current.slug ? <Check aria-hidden /> : null}
          </Link>
        </MenuItem>
      ))}
      <MenuItem asChild className="mt-1 border-t border-line">
        <Link href="/onboarding">
          <Plus aria-hidden />
          {t("create")}
        </Link>
      </MenuItem>
    </Menu>
  );
}

export function AccountMenu({ name }: { name: string }) {
  const t = useTranslations("shell");
  const c = useTranslations("common");
  const [pending, start] = useTransition();
  return (
    <Menu
      trigger={
        <Button variant="quiet" size="icon" aria-label={t("accountMenu")} pending={pending} className="rounded-full">
          {pending ? null : <Avatar name={name} />}
        </Button>
      }
    >
      <MenuItem asChild>
        <Link href="/account">
          <UserRound aria-hidden />
          {t("account")}
        </Link>
      </MenuItem>
      <MenuItem onSelect={() => start(() => signOut())}>
        <LogOut aria-hidden />
        {c("signOut")}
      </MenuItem>
    </Menu>
  );
}
