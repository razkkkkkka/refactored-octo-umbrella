"use client";

import type { GrantableRole } from "@clinic-os/domain";
import { Field, Select } from "@clinic-os/ui";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

/** A role and where it applies. An empty branch means the whole clinic. */
export interface RoleChoice {
  roleId: string;
  branchId: string;
}

/** Offers only what this person may hand out. Inside a form that is submitted as an action, that form must not reset. */
export function RoleFields({ options, value, onChange, error, scopeError }: {
  options: GrantableRole[]; value: RoleChoice; onChange: (value: RoleChoice) => void; error?: ReactNode; scopeError?: ReactNode;
}) {
  const t = useTranslations("members");
  const role = options.find((r) => r.id === value.roleId);
  const chooseRole = (roleId: string) => {
    const next = options.find((r) => r.id === roleId);
    const keep = next && (value.branchId ? next.branches.some((b) => b.id === value.branchId) : next.wholeClinic);
    onChange({ roleId, branchId: keep || !next ? value.branchId : next.wholeClinic ? "" : (next.branches[0]?.id ?? "") });
  };
  return (
    <div className="grid gap-5 sm:grid-cols-2 sm:gap-3">
      <Field label={t("role")} error={error}>
        <Select name="roleId" required value={value.roleId} onChange={(e) => chooseRole(e.target.value)}>
          <option value="" disabled>{t("chooseRole")}</option>
          {options.map((r) => (
            <option key={r.id} value={r.id}>{r.name}</option>
          ))}
        </Select>
      </Field>
      <Field label={t("scope")} error={scopeError}>
        <Select name="branchId" disabled={!role} value={value.branchId} onChange={(e) => onChange({ ...value, branchId: e.target.value })}>
          {!role || role.wholeClinic ? <option value="">{role ? t("allBranches") : ""}</option> : null}
          {role?.branches.map((b) => (
            <option key={b.id} value={b.id}>{b.name}</option>
          ))}
        </Select>
      </Field>
    </div>
  );
}
