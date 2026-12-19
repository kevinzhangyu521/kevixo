import Link from "next/link";

export function AdminNav({ active }: { active: "dashboard" | "feedback" | "users" }) {
  const items = [
    { id: "dashboard", label: "Dashboard", href: "/admin" },
    { id: "feedback", label: "Feedback", href: "/admin/feedback" },
    { id: "users", label: "Users", href: "/admin/users" },
  ] as const;

  return (
    <nav
      aria-label="Admin navigation"
      className="grid min-w-0 grid-cols-3 gap-1 rounded-2xl border border-slate-800 bg-slate-950 p-1.5 lg:grid-cols-1 lg:p-2"
    >
      {items.map((item) => {
        const isActive = active === item.id;

        return (
          <Link
            key={item.id}
            href={item.href}
            className={[
              "flex min-h-11 min-w-0 items-center justify-center rounded-lg px-2 py-2 text-center text-sm font-semibold transition focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary lg:justify-start lg:px-3 lg:text-left",
              isActive
                ? "bg-primary/10 text-primary ring-1 ring-inset ring-primary/25"
                : "text-slate-400 hover:bg-slate-900/70 hover:text-slate-100",
            ].join(" ")}
            aria-current={isActive ? "page" : undefined}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
