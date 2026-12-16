"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@/lib/navigation";
import { WINDOWS_PATH, isWindowsUserAgent } from "@/lib/windows-beta";

/** A four-pane window, drawn in currentColor. */
export function WindowsGlyph({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path fill="currentColor" d="M1 1h6.5v6.5H1zM8.5 1H15v6.5H8.5zM1 8.5h6.5V15H1zM8.5 8.5H15V15H8.5z" />
    </svg>
  );
}

/**
 * "Also on Windows (beta)": a link to /windows that sits beside the Mac
 * calls to action. The server HTML always holds it; in the browser a Windows
 * visitor gets `data-windows-visitor` so the surrounding styles can make it
 * stand out. The Mac links next to it never change.
 */
export default function WindowsBetaLink({ className, placement, children }: {
  className?: string;
  /** Where the link sits, for analytics ("hero", "downloads", …). */
  placement: string;
  children: ReactNode;
}) {
  const [windowsVisitor, setWindowsVisitor] = useState(false);
  useEffect(() => {
    setWindowsVisitor(isWindowsUserAgent(navigator.userAgent));
  }, []);

  return (
    <Link
      className={className}
      href={WINDOWS_PATH}
      data-windows-visitor={windowsVisitor ? "" : undefined}
      data-umami-event="windows-page"
      data-umami-event-placement={placement}
    >
      <WindowsGlyph className="windows-glyph" />
      {children}
    </Link>
  );
}
