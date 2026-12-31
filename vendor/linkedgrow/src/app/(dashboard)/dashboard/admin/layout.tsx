"use client";

import { useSession } from "next-auth/react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { canManageUsers } from "@/lib/roles";

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { data: session, status } = useSession();
  const router = useRouter();
  const path = usePathname();
  const allowed = session?.user?.role === "super_admin" || (canManageUsers(session?.user) && path === "/dashboard/admin/users");

  useEffect(() => {
    if (status === "loading") return;

    // Redirect non-admin users to dashboard
    if (!allowed) {
      router.replace("/dashboard");
    }
  }, [allowed, status, router]);

  // Show loading or nothing while checking auth
  if (status === "loading" || !allowed) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-cyan-500"></div>
      </div>
    );
  }

  return <>{children}</>;
}
