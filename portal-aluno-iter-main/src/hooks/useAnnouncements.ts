import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useCallback } from "react";

export function useAnnouncements() {
  const { user } = useAuth();

  const { data: announcements = [], isLoading: isLoadingAnnouncements } = useQuery({
    queryKey: ["announcements-active"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("announcements")
        .select("id, title, content, type, created_at")
        .eq("active", true)
        .order("created_at", { ascending: false })
        .limit(10);
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: readIds = [], isLoading: isLoadingReads } = useQuery({
    queryKey: ["read-announcements", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("read_announcements")
        .select("announcement_id")
        .eq("user_id", user!.id);
      if (error) throw error;
      return (data ?? []).map((r) => r.announcement_id);
    },
  });

  const queryClient = useQueryClient();

  const unreadCount = announcements.filter((a) => !readIds.includes(a.id)).length;

  const markAllAsRead = useCallback(async () => {
    if (!user || unreadCount === 0) return;
    const unread = announcements.filter((a) => !readIds.includes(a.id));
    const rows = unread.map((a) => ({
      user_id: user.id,
      announcement_id: a.id,
    }));
    await supabase.from("read_announcements").upsert(rows, {
      onConflict: "user_id,announcement_id",
    });
    queryClient.invalidateQueries({ queryKey: ["read-announcements", user.id] });
  }, [user, announcements, readIds, unreadCount, queryClient]);

  return {
    announcements,
    unreadCount,
    totalCount: announcements.length,
    isLoading: isLoadingAnnouncements || isLoadingReads,
    markAllAsRead,
  };
}
