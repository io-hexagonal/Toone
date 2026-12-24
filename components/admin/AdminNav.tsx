import { Link } from "@/lib/navigation";
import styles from "./AdminNav.module.css";

const PAGES = [["codes", "Codes"], ["affiliates", "Affiliates"], ["releases", "Releases"]] as const;

/** Moves between the admin pages. Each page checks access on its own. */
export default function AdminNav({ current }: { current: (typeof PAGES)[number][0] }) {
  return (
    <nav className={styles.nav} aria-label="Admin">
      {PAGES.map(([id, label]) => (
        <Link key={id} href={`/admin/${id}`} aria-current={id === current ? "page" : undefined}>{label}</Link>
      ))}
    </nav>
  );
}
