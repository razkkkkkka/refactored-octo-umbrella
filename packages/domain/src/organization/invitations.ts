import { createHash, randomBytes } from "node:crypto";
import { sqlState, type Database, type Identity, type Tx } from "@clinic-os/db";
import { sql } from "kysely";
import { z } from "zod";
import { pageSize, toPage, type Page } from "../shared/page";
import { fail, fromDatabaseError, ok, type Result } from "../shared/result";
import { emailAddress, isId, parse } from "../shared/validate";
import { canGrantRole, holdsSomewhere, lockRole } from "./access";

export interface Invitation {
  id: string;
  email: string;
  role: string;
  /** Null: the whole clinic. */
  branch: string | null;
  invitedBy: string;
  expiresAt: Date;
  expired: boolean;
  /** Whether the caller may resend or cancel it. */
  manageable: boolean;
}

/** Open and expired invitations to one clinic, newest first. Accepted and cancelled ones are history. A branch manager sees their branch's. */
export function listInvitations(db: Database, identity: Identity, organizationId: string, filter: { search: string; after?: string | undefined }): Promise<Page<Invitation>> {
  const search = filter.search.trim().toLowerCase();
  const after = isId(filter.after) ? filter.after : undefined;
  return db.withUser(identity, async (tx) => {
    if (!(await holdsSomewhere(tx, organizationId, "members.manage"))) return { items: [], next: null };
    const rows = await tx
      .selectFrom("invitations as i")
      .innerJoin("roles as r", "r.id", "i.role_id")
      .leftJoin("branches as b", "b.id", "i.branch_id")
      .leftJoin("profiles as p", "p.id", "i.invited_by")
      .select(["i.id", "i.email", "r.name as role", "b.name as branch", "i.expires_at as expiresAt"])
      .select([
        sql<string>`coalesce(p.full_name, '')`.as("invitedBy"),
        sql<boolean>`i.expires_at <= now()`.as("expired"),
        sql<boolean>`app.can_grant_role(i.organization_id, i.role_id, i.branch_id)`.as("manageable"),
      ])
      .where("i.organization_id", "=", organizationId)
      .where("i.accepted_at", "is", null)
      .where("i.revoked_at", "is", null)
      .$if(search !== "", (q) => q.where(sql<boolean>`strpos(i.email, ${search}) > 0`))
      .$if(after !== undefined, (q) =>
        q.where(sql<boolean>`(i.created_at, i.id) < (select l.created_at, l.id from invitations l where l.organization_id = ${organizationId} and l.id = ${after})`))
      .orderBy("i.created_at", "desc")
      .orderBy("i.id", "desc")
      .limit(pageSize + 1)
      .execute();
    return toPage(rows);
  });
}

/** What the invitation email needs. The token exists only here and in that email; the database keeps its hash. */
export interface SentInvitation {
  email: string;
  role: string;
  token: string;
}

const hashOf = (token: string) => createHash("sha256").update(token).digest();
/** 32 random bytes as base64url. */
const isToken = (token: string) => /^[\w-]{43}$/.test(token);

const inviteInput = z.object({ email: emailAddress, roleId: z.guid("required"), branchId: z.guid().nullable() });

export async function inviteMember(db: Database, identity: Identity, organizationId: string, input: unknown): Promise<Result<SentInvitation>> {
  const parsed = parse(inviteInput, input);
  if (!parsed.ok) return parsed;
  const { email, roleId, branchId } = parsed.data;
  return managing(db, identity, organizationId, async (tx) => {
    await lockRole(tx, roleId, "shared");
    const { allowed } = await tx.selectNoFrom(canGrantRole(organizationId, roleId, branchId).as("allowed")).executeTakeFirstOrThrow();
    if (!allowed) return fail("FORBIDDEN", "beyond_own_access");
    const { rows } = await sql`select from app.member_emails(${organizationId}) where email = ${email}`.execute(tx);
    if (rows.length) return fail("CONFLICT", "check_fields", { email: "already_member" });
    return send(tx, identity, organizationId, { email, role_id: roleId, branch_id: branchId });
  });
}

/** Replaces the invitation by a new one with a new link and another seven days. The earlier link stops working. */
export async function resendInvitation(db: Database, identity: Identity, organizationId: string, invitationId: string): Promise<Result<SentInvitation>> {
  return managing(db, identity, organizationId, async (tx) => {
    const revoked = await revoke(tx, organizationId, invitationId);
    return revoked.ok ? send(tx, identity, organizationId, revoked.data) : revoked;
  });
}

export async function revokeInvitation(db: Database, identity: Identity, organizationId: string, invitationId: string): Promise<Result<null>> {
  return managing(db, identity, organizationId, async (tx) => {
    const revoked = await revoke(tx, organizationId, invitationId);
    return revoked.ok ? ok(null) : revoked;
  });
}

interface Offer {
  email: string;
  role_id: string;
  branch_id: string | null;
}

async function send(tx: Tx, identity: Identity, organizationId: string, offer: Offer): Promise<Result<SentInvitation>> {
  const token = randomBytes(32).toString("base64url");
  await tx.insertInto("invitations").values({ ...offer, organization_id: organizationId, token_hash: hashOf(token), invited_by: identity.userId }).execute();
  const role = await tx.selectFrom("roles").select("name").where("organization_id", "=", organizationId).where("id", "=", offer.role_id).executeTakeFirstOrThrow();
  return ok({ email: offer.email, role: role.name, token });
}

async function revoke(tx: Tx, organizationId: string, invitationId: string): Promise<Result<Offer>> {
  if (!isId(invitationId)) return fail("NOT_FOUND", "not_found");
  const invitation = await tx
    .selectFrom("invitations")
    .select(["email", "role_id", "branch_id", "accepted_at", "revoked_at"])
    .where("organization_id", "=", organizationId)
    .where("id", "=", invitationId)
    .executeTakeFirst();
  if (!invitation) return fail("NOT_FOUND", "not_found");
  const { email, role_id, branch_id } = invitation;
  // Its role was deleted, which only happens to invitations that have ended.
  if (role_id === null) return fail("CONFLICT", "changed_meanwhile");
  await lockRole(tx, role_id, "shared");
  const { allowed } = await tx.selectNoFrom(canGrantRole(organizationId, role_id, branch_id).as("allowed")).executeTakeFirstOrThrow();
  if (!allowed) return fail("FORBIDDEN", "beyond_own_access");
  const changed = await tx
    .updateTable("invitations")
    .set({ revoked_at: new Date() })
    .where("organization_id", "=", organizationId)
    .where("id", "=", invitationId)
    .where("accepted_at", "is", null)
    .where("revoked_at", "is", null)
    .executeTakeFirst();
  // Accepted or cancelled in the meantime.
  return changed.numUpdatedRows ? ok({ email, role_id, branch_id }) : fail("CONFLICT", "changed_meanwhile");
}

async function managing<T>(db: Database, identity: Identity, organizationId: string, work: (tx: Tx) => Promise<Result<T>>): Promise<Result<T>> {
  try {
    return await db.withUser(identity, async (tx) =>
      (await holdsSomewhere(tx, organizationId, "members.manage")) ? work(tx) : fail("FORBIDDEN", "not_allowed"),
    );
  } catch (error) {
    // One open invitation per address. It may be for a branch that this person does not manage.
    if (sqlState(error) === "23505") return fail("CONFLICT", "check_fields", { email: "already_invited" });
    return fromDatabaseError(error);
  }
}

export interface InvitationPreview {
  clinic: string;
  role: string;
  branch: string | null;
}

/** What the signed-in person is invited to. Undefined, without a reason, for every link that would not work for them. */
export async function previewInvitation(db: Database, identity: Identity, token: string): Promise<InvitationPreview | undefined> {
  if (!isToken(token)) return undefined;
  const { rows } = await db.withUser(identity, (tx) =>
    sql<InvitationPreview>`select organization_name as clinic, role_name as role, branch_name as branch from app.invitation_preview(${hashOf(token)})`.execute(tx),
  );
  return rows[0];
}

export async function acceptInvitation(db: Database, identity: Identity, token: string): Promise<Result<{ slug: string }>> {
  if (!isToken(token)) return fail("NOT_FOUND", "invitation_not_valid");
  try {
    return await db.withUser(identity, async (tx) => {
      const { rows } = await sql<{ id: string }>`select app.accept_invitation(${hashOf(token)}) as id`.execute(tx);
      return ok(await tx.selectFrom("organizations").select("slug").where("id", "=", rows[0]!.id).executeTakeFirstOrThrow());
    });
  } catch (error) {
    return fromDatabaseError(error);
  }
}

/** A visitor without an account, for whom the only question is whether they were invited. No member has this identifier. */
const nobody: Identity = { userId: "00000000-0000-0000-0000-000000000000", aal: "aal1" };

/** For sign-up by invitation only: does this link belong to an open invitation sent to this address? */
export async function isInvited(db: Database, token: string, email: string): Promise<boolean> {
  if (!isToken(token)) return false;
  const { rows } = await db.withUser(nobody, (tx) => sql<{ invited: boolean }>`select app.is_invited(${hashOf(token)}, ${email}) as invited`.execute(tx));
  return rows[0]!.invited;
}
