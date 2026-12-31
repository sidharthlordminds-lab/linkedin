"use client";

import {useSession} from "next-auth/react";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

const places = [
  { place: "today", label: "Today", href: "/#today", path: "M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z" },
  { place: "outbound", label: "Outbound", href: "/#outbox", path: "M21 3L10.5 13.5M21 3l-6.5 18-4-7.5L3 9.5z" },
  { place: "linkedin", label: "LinkedIn", href: "/dashboard", path: "M5 9v10M5 5h.01M10 19V9m0 4a4 4 0 0 1 8 0v6" },
  { place: "inbound", label: "Inbound", href: "/#leads", path: "M4 13l2.5-7h11L20 13v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM4 13h4.5l1 2h5l1-2H20" },
  { place: "people", label: "People", href: "/#prospects", path: "M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5M16 4.8a3.5 3.5 0 0 1 0 6.4M18.5 14.8c1.7.8 2.7 2.6 3 5.2" },
  { place: "calendar", label: "Calendar", href: "/#calendar", path: "M5 6h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM4 10h16M8 3.5v4M16 3.5v4" },
  { place: "numbers", label: "Numbers", href: "/#numbers", path: "M5 20V11M12 20V4M19 20v-6" },
  { place: "setup", label: "Set up", href: "/#setup", path: "M5 4h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM14 4h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM5 13h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1zM14 13h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1z" },
];

export function SellbirdDock() {
  const path = usePathname();
  const {data:session}=useSession();
  const access=session?.user?.modules;
  const allowed=(place:string)=>{const key=({linkedin:"linkedin",people:"crm",outbound:"outbound",inbound:"inbound",calendar:"crm",numbers:"crm"} as const)[place as "linkedin"];return !key||(!["people","outbound","inbound","calendar","numbers"].includes(place)||access?.crm!==false)&&access?.[key]!==false};

  useEffect(() => {
    if (!/^\/dashboard(?:\/[A-Za-z0-9_-]+)*$/.test(path)) return;
    try {
      sessionStorage.setItem("sellbird-linkedin-page", path);
    } catch {
      // Navigation still works when tab storage is unavailable.
    }
  }, [path]);

  // Authentication and other public pages use the full window without app navigation.
  if (path !== "/dashboard" && !path.startsWith("/dashboard/")) return null;

  return (
    <nav className="sb-dock" aria-label="CIT">
      {places.filter(p=>allowed(p.place)).map(({ place, label, href, path }) => (
        <a
          key={place}
          className="sb-section-link"
          href={href}
          data-place={place}
          aria-label={label}
          aria-current={place === "linkedin" ? "page" : undefined}
        >
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d={path} /></svg>
          <span className="sb-dock-label" aria-hidden="true">{label}</span>
        </a>
      ))}
    </nav>
  );
}
