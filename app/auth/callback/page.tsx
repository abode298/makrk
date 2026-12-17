"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase/client";

export default function AuthCallbackPage() {
  const router = useRouter();
  const [message, setMessage] = useState("جارٍ تأكيد رابط الدخول...");

  useEffect(() => {
    let active = true;

    async function finishSignIn() {
      if (!supabase) {
        setMessage("إعدادات تسجيل الدخول غير مكتملة.");
        return;
      }

      const url = new URL(window.location.href);
      const code = url.searchParams.get("code");

      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (error) {
          const { data } = await supabase.auth.getSession();
          if (!data.session) {
            if (active) setMessage("تعذر تأكيد الرابط. ارجع لصفحة الإدارة واطلب رابطاً جديداً.");
            return;
          }
        }
      }

      const { data } = await supabase.auth.getSession();
      if (data.session) {
        router.replace("/admin");
        return;
      }

      if (active) {
        setMessage("لم تكتمل جلسة الدخول. ارجع لصفحة الإدارة واطلب رابطاً جديداً.");
      }
    }

    void finishSignIn();
    return () => { active = false; };
  }, [router]);

  return (
    <main className="subpage">
      <section className="panel admin-panel">
        <h1>تأكيد تسجيل الدخول</h1>
        <p className="admin-muted">{message}</p>
      </section>
    </main>
  );
}
