"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { useState } from "react";
import { Brand } from "./brand";
export default function AppHeader() {
  const path = usePathname();
  const router = useRouter();
  const [error, setError] = useState("");
  async function logout() {
    try {
      const r = await fetch("/api/auth/logout", { method: "POST" });
      if (!r.ok) throw new Error();
      router.push("/");
      router.refresh();
    } catch {
      setError("Could not sign out. Try again.");
    }
  }
  return (
    <>
      <header className="site-header shell">
        <Brand />
        <nav aria-label="Your account">
          <Link
            href="/matches"
            aria-current={path === "/matches" ? "page" : undefined}
          >
            Your matches
          </Link>
          <Link
            href="/profile"
            aria-current={path === "/profile" ? "page" : undefined}
          >
            Your profile
          </Link>
          <button className="icon-button" onClick={logout} aria-label="Log out">
            <LogOut size={18} />
          </button>
        </nav>
      </header>
      {error && (
        <p role="alert" className="form-error shell">
          {error}
        </p>
      )}
    </>
  );
}
