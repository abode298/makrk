import type { ReactNode } from "react";
import ParagraphIntroControl from "./paragraph-intro-control";

export default function HostLayout({ children }: { children: ReactNode }) {
  return <>
    {children}
    <ParagraphIntroControl />
  </>;
}
