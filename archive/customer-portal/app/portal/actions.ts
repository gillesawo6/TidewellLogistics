"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { adminDb } from "@/lib/firebase/admin";
import { assertUser, ActionError } from "@/lib/server/auth";
import { phoneSchema } from "@/lib/validation";
import { fieldErrors } from "@/lib/validation";

export type FormState = { ok?: boolean; error?: string; fields?: Record<string, string> } | null;

const profileSchema = z.object({
  name: z.string().trim().min(2, "Enter your full name").max(120),
  phone: phoneSchema.or(z.literal("")),
  company: z.string().trim().max(160),
});

export async function updateProfile(_: FormState, fd: FormData): Promise<FormState> {
  try {
    const s = await assertUser();
    const r = profileSchema.safeParse({ name: fd.get("name"), phone: fd.get("phone") ?? "", company: fd.get("company") ?? "" });
    if (!r.success) return { error: "Check the highlighted fields.", fields: fieldErrors(r.error) };
    await adminDb().collection("users").doc(s.uid).update({ name: r.data.name, phone: r.data.phone || null, company: r.data.company || null });
    revalidatePath("/portal", "layout");
    return { ok: true };
  } catch (e) {
    return { error: e instanceof ActionError ? e.message : "Couldn't save. Try again." };
  }
}

export async function updatePrefs(_: FormState, fd: FormData): Promise<FormState> {
  try {
    const s = await assertUser();
    await adminDb().collection("users").doc(s.uid).update({
      notify: { quoteUpdates: fd.get("quoteUpdates") === "on", shipmentUpdates: fd.get("shipmentUpdates") === "on", marketing: fd.get("marketing") === "on" },
    });
    revalidatePath("/portal/settings");
    return { ok: true };
  } catch (e) {
    return { error: e instanceof ActionError ? e.message : "Couldn't save. Try again." };
  }
}

export async function markAllRead() {
  const s = await assertUser();
  const db = adminDb();
  const snap = await db.collection("notifications").where("uid", "==", s.uid).where("read", "==", false).limit(400).get();
  const batch = db.batch();
  snap.docs.forEach((d) => batch.update(d.ref, { read: true }));
  await batch.commit();
  revalidatePath("/portal", "layout");
}
