import "server-only";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { isAdminUser } from "@/lib/server/admin";
import type { AdminTester } from "@/lib/adminTypes";

const DAY = 86_400_000;

/** Testeurs de la bêta : étape atteinte, activité, et pourquoi les relancer. Partagé par /admin et les relances automatiques. */
export async function computeTesters(admin: SupabaseClient): Promise<{ testers: AdminTester[]; users: User[] } | { error: string }> {
  const [usersRes, projectsRes, versionsRes, activityRes, commentsRes, messagesRes, profilesRes] = await Promise.all([
    admin.auth.admin.listUsers({ page: 1, perPage: 1000 }),
    admin.from("projects").select("id, user_id, created_at, is_paid, price_cents, approved_at"),
    admin.from("project_versions").select("project_id, created_at"),
    admin.from("client_activity").select("project_id, kind, created_at"),
    admin.from("comments").select("project_id, author_role, created_at"),
    admin.from("project_messages").select("project_id, author_role, created_at"),
    admin.from("profiles").select("id, studio_name"),
  ]);
  if (usersRes.error) return { error: "Lecture des comptes impossible" };

  const projects = projectsRes.data || [];
  const owner = new Map(projects.map((p) => [p.id as string, p.user_id as string]));
  const studioNames = new Map((profilesRes.data || []).map((p) => [p.id as string, (p.studio_name as string) || ""]));

  type Acc = Omit<AdminTester, "id" | "email" | "created_at" | "last_sign_in_at" | "beta" | "studio_name" | "stage" | "nudge" | "is_admin">;
  const acc = new Map<string, Acc>();
  const get = (uid: string) => {
    let a = acc.get(uid);
    if (!a) {
      a = { projects: 0, versions: 0, client_opens: 0, client_notes: 0, client_messages: 0, studio_replies: 0, approved: 0, paid: 0, last_activity: null };
      acc.set(uid, a);
    }
    return a;
  };
  const touch = (a: Acc, at: string | null | undefined) => {
    if (at && (!a.last_activity || at > a.last_activity)) a.last_activity = at;
  };

  for (const p of projects) {
    const a = get(p.user_id as string);
    a.projects += 1;
    if (p.approved_at) a.approved += 1;
    if (p.is_paid && (p.price_cents as number) > 0) a.paid += 1;
    touch(a, p.created_at as string);
  }
  for (const v of versionsRes.data || []) {
    const uid = owner.get(v.project_id as string);
    if (!uid) continue;
    const a = get(uid);
    a.versions += 1;
    touch(a, v.created_at as string);
  }
  for (const c of activityRes.data || []) {
    const uid = owner.get(c.project_id as string);
    if (!uid) continue;
    const a = get(uid);
    if (c.kind === "open") a.client_opens += 1;
  }
  for (const c of commentsRes.data || []) {
    const uid = owner.get(c.project_id as string);
    if (!uid) continue;
    const a = get(uid);
    if (c.author_role === "client") a.client_notes += 1;
    else {
      a.studio_replies += 1;
      touch(a, c.created_at as string);
    }
  }
  for (const m of messagesRes.data || []) {
    const uid = owner.get(m.project_id as string);
    if (!uid) continue;
    const a = get(uid);
    if (m.author_role === "client") a.client_messages += 1;
    else {
      a.studio_replies += 1;
      touch(a, m.created_at as string);
    }
  }

  const now = Date.now();
  const testers: AdminTester[] = usersRes.data.users.map((u) => {
    const a = get(u.id);
    const lastSeen = [a.last_activity, u.last_sign_in_at || null].filter(Boolean).sort().pop() || null;
    const clientEngaged = a.client_opens > 0 || a.client_notes > 0 || a.client_messages > 0;
    const stage: AdminTester["stage"] =
      a.paid > 0 || a.approved > 0 ? "valide" : a.client_notes + a.client_messages > 0 ? "retours" : clientEngaged ? "client" : a.projects > 0 ? "projet" : "inscrit";
    const ageDays = (now - new Date(u.created_at).getTime()) / DAY;
    const idleDays = lastSeen ? (now - new Date(lastSeen).getTime()) / DAY : ageDays;
    const nudge: AdminTester["nudge"] =
      stage === "inscrit" && ageDays >= 2 ? "sans-projet" : stage === "projet" && ageDays >= 4 ? "sans-client" : idleDays >= 7 ? "inactif" : null;
    return {
      id: u.id,
      email: u.email || "",
      created_at: u.created_at,
      last_sign_in_at: u.last_sign_in_at || null,
      beta: Boolean((u.user_metadata as Record<string, unknown> | undefined)?.beta_code),
      studio_name: studioNames.get(u.id) || "",
      is_admin: isAdminUser(u),
      ...a,
      last_activity: lastSeen,
      stage,
      nudge,
    };
  });
  testers.sort((x, y) => (y.last_activity || y.created_at).localeCompare(x.last_activity || x.created_at));
  return { testers, users: usersRes.data.users };
}
