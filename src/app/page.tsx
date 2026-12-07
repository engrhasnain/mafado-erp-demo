"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { HOME, useSession } from "@/lib/session";
import { Loading } from "@/components/ui";

export default function Index() {
  const { user, loading } = useSession();
  const router = useRouter();
  useEffect(() => {
    if (!loading) router.replace(user ? HOME[user.role] : "/login");
  }, [user, loading, router]);
  return <Loading />;
}
