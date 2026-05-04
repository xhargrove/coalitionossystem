import { HQ_ROLES, ROLE, type Role } from "@/lib/domain/roles";

export type Permission =
  | "dashboard.hq.view"
  | "dashboard.chapter.view"
  | "chapter.create"
  | "chapter.manage"
  | "chapter.status.manage"
  | "chapter.assign_head"
  | "chapter.roster.view"
  | "chapter.roster.manage"
  | "people.hq.directory"
  | "people.invite"
  | "membership.manage"
  | "compliance.view"
  | "finance.hq.view"
  | "finance.chapter.view"
  | "finance.standing.view"
  | "finance.restriction_readiness.view"
  | "finance.history.view"
  | "finance.obligation.create"
  | "finance.payment.record"
  | "finance.adjustment.manage"
  | "finance.fee_plan.manage"
  | "lifecycle.policy.view"
  | "lifecycle.policy.evaluate"
  | "lifecycle.policy.apply"
  | "lifecycle.override.manage"
  | "lifecycle.audit.view"
  | "bookings.hq.view"
  | "bookings.chapter.view"
  | "bookings.create"
  | "bookings.submit"
  | "bookings.review"
  | "bookings.approve"
  | "bookings.assign"
  | "bookings.commission.manage"
  | "bookings.payout.manage"
  | "bookings.audit.view"
  | "bookings.assignment.manage"
  | "bookings.reassign"
  | "bookings.notes.internal.view"
  | "bookings.notes.internal.manage"
  | "bookings.notes.dj_visible.manage"
  | "dj.portal.view"
  | "dj.assignment.respond"
  | "dj.payout.view"
  | "dj.portal.multi_chapter.select"
  | "bar.stripe.connect"
  | "bar.menu.manage"
  | "bar.orders.fulfill"
  | "bar.hq.view"
  | "bitb.chapter.manage"
  | "bitb.hq.view";

const rolePermissions: Record<Role, ReadonlySet<Permission>> = {
  [ROLE.SUPER_ADMIN]: new Set([
    "dashboard.hq.view",
    "dashboard.chapter.view",
    "chapter.create",
    "chapter.manage",
    "chapter.status.manage",
    "chapter.assign_head",
    "chapter.roster.view",
    "chapter.roster.manage",
    "people.hq.directory",
    "people.invite",
    "membership.manage",
    "compliance.view",
    "finance.hq.view",
    "finance.chapter.view",
    "finance.standing.view",
    "finance.restriction_readiness.view",
    "finance.history.view",
    "finance.obligation.create",
    "finance.payment.record",
    "finance.adjustment.manage",
    "finance.fee_plan.manage",
    "lifecycle.policy.view",
    "lifecycle.policy.evaluate",
    "lifecycle.policy.apply",
    "lifecycle.override.manage",
    "lifecycle.audit.view",
    "bookings.hq.view",
    "bookings.chapter.view",
    "bookings.create",
    "bookings.submit",
    "bookings.review",
    "bookings.approve",
    "bookings.assign",
    "bookings.commission.manage",
    "bookings.payout.manage",
    "bookings.audit.view",
    "bookings.assignment.manage",
    "bookings.reassign",
    "bookings.notes.internal.view",
    "bookings.notes.internal.manage",
    "bookings.notes.dj_visible.manage",
    "bar.hq.view",
    "bitb.hq.view"
  ]),
  [ROLE.HQ_ADMIN]: new Set([
    "dashboard.hq.view",
    "dashboard.chapter.view",
    "chapter.create",
    "chapter.manage",
    "chapter.status.manage",
    "chapter.assign_head",
    "chapter.roster.view",
    "chapter.roster.manage",
    "people.hq.directory",
    "people.invite",
    "membership.manage",
    "finance.hq.view",
    "finance.chapter.view",
    "finance.standing.view",
    "finance.restriction_readiness.view",
    "finance.history.view",
    "finance.obligation.create",
    "finance.payment.record",
    "finance.adjustment.manage",
    "finance.fee_plan.manage",
    "lifecycle.policy.view",
    "lifecycle.policy.evaluate",
    "lifecycle.policy.apply",
    "lifecycle.override.manage",
    "lifecycle.audit.view",
    "bookings.hq.view",
    "bookings.chapter.view",
    "bookings.create",
    "bookings.submit",
    "bookings.review",
    "bookings.approve",
    "bookings.assign",
    "bookings.commission.manage",
    "bookings.payout.manage",
    "bookings.audit.view",
    "bookings.assignment.manage",
    "bookings.reassign",
    "bookings.notes.internal.view",
    "bookings.notes.internal.manage",
    "bookings.notes.dj_visible.manage",
    "bar.hq.view",
    "bitb.hq.view"
  ]),
  [ROLE.FINANCE_ADMIN]: new Set([
    "dashboard.hq.view",
    "chapter.roster.view",
    "people.hq.directory",
    "finance.hq.view",
    "finance.chapter.view",
    "finance.standing.view",
    "finance.restriction_readiness.view",
    "finance.history.view",
    "finance.obligation.create",
    "finance.payment.record",
    "finance.adjustment.manage",
    "finance.fee_plan.manage",
    "lifecycle.policy.view",
    "lifecycle.policy.evaluate",
    "lifecycle.audit.view"
  ]),
  [ROLE.COMPLIANCE_ADMIN]: new Set([
    "dashboard.hq.view",
    "chapter.roster.view",
    "people.hq.directory",
    "compliance.view"
  ]),
  [ROLE.CHAPTER_HEAD]: new Set([
    "dashboard.chapter.view",
    "chapter.roster.view",
    "chapter.roster.manage",
    "people.invite",
    "membership.manage",
    "finance.chapter.view",
    "finance.standing.view",
    "finance.restriction_readiness.view",
    "finance.history.view",
    "bookings.chapter.view",
    "bookings.create",
    "bookings.submit",
    "bookings.assign",
    "bookings.audit.view",
    "bookings.assignment.manage",
    "bookings.reassign",
    "bookings.notes.internal.view",
    "bookings.notes.internal.manage",
    "bookings.notes.dj_visible.manage",
    "bar.stripe.connect",
    "bar.menu.manage",
    "bar.orders.fulfill",
    "bitb.chapter.manage"
  ]),
  [ROLE.CHAPTER_MANAGER]: new Set([
    "dashboard.chapter.view",
    "chapter.roster.view",
    "chapter.roster.manage",
    "people.invite",
    "membership.manage",
    "finance.chapter.view",
    "finance.standing.view",
    "finance.restriction_readiness.view",
    "finance.history.view",
    "bookings.chapter.view",
    "bookings.create",
    "bookings.submit",
    "bookings.assign",
    "bookings.audit.view",
    "bookings.assignment.manage",
    "bookings.reassign",
    "bookings.notes.internal.view",
    "bookings.notes.internal.manage",
    "bookings.notes.dj_visible.manage",
    "bar.menu.manage",
    "bar.orders.fulfill",
    "bitb.chapter.manage"
  ]),
  [ROLE.DJ]: new Set([
    "dashboard.chapter.view",
    "dj.portal.view",
    "dj.assignment.respond",
    "dj.portal.multi_chapter.select"
  ]),
  [ROLE.STAFF]: new Set([
    "dashboard.chapter.view",
    "chapter.roster.view",
    "finance.chapter.view",
    "finance.standing.view",
    "finance.history.view",
    "bookings.chapter.view",
    "bookings.audit.view"
  ]),
  [ROLE.ARTIST]: new Set([
    "dashboard.chapter.view",
    "chapter.roster.view",
    "finance.chapter.view",
    "finance.standing.view",
    "finance.history.view",
    "bookings.chapter.view",
    "bookings.audit.view"
  ]),
  [ROLE.CONTRACTOR]: new Set([
    "dashboard.chapter.view",
    "chapter.roster.view",
    "finance.chapter.view",
    "finance.standing.view",
    "finance.history.view",
    "bookings.chapter.view",
    "bookings.audit.view"
  ]),
  [ROLE.VIEWER]: new Set([
    "dashboard.chapter.view",
    "chapter.roster.view",
    "finance.chapter.view",
    "finance.standing.view",
    "finance.history.view",
    "bookings.chapter.view",
    "bookings.audit.view"
  ])
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return rolePermissions[role]?.has(permission) ?? false;
}

export function isHqRole(role: Role): boolean {
  return HQ_ROLES.has(role);
}
