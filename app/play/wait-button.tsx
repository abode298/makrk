"use client";

import Link from "next/link";

export default function PlayerWaitButton({ code }: { code: string }) {
  return <Link className="primary" style={{ display: "block", textAlign: "center", marginTop: 16 }} href={`/play?code=${encodeURIComponent(code)}&wait=1`}>
    العودة للانتظار حتى الفقرة التالية
  </Link>;
}
