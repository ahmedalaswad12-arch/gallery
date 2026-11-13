"use client";
import { useActionState } from "react";
import { login } from "../actions/auth";

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(login, null);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <div><label className="label">البريد الإلكتروني</label><input name="email" type="email" required className="input" dir="ltr" autoComplete="username" /></div>
      <div><label className="label">كلمة المرور</label><input name="password" type="password" required className="input" dir="ltr" autoComplete="current-password" /></div>
      {state?.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{state.error}</p>}
      <button className="btn-primary w-full" disabled={pending}>{pending ? "جارٍ الدخول…" : "دخول"}</button>
    </form>
  );
}
