import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useEffect, useRef, useCallback } from "react";

export interface AdminNotification {
  id: string;
  type: string;
  title: string;
  message: string;
  entity_id: string | null;
  read: boolean;
  created_at: string;
}

/** Play a short notification "ding" using the Web Audio API (no external file needed). */
function playNotificationSound() {
  try {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime); // A5
    osc.frequency.setValueAtTime(1320, ctx.currentTime + 0.08); // E6
    gain.gain.setValueAtTime(0.3, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.4);

    osc.onended = () => ctx.close();
  } catch {
    // AudioContext may not be available – silently ignore
  }
}

/** Request Notification permission on first call; show a browser notification. */
function showBrowserNotification(title: string, body: string) {
  if (!("Notification" in window)) return;

  const doShow = () => {
    try {
      new Notification(title, {
        body,
        icon: "/placeholder.svg",
        tag: "admin-notif",
      });
    } catch {
      // Notification constructor may fail in some contexts
    }
  };

  if (Notification.permission === "granted") {
    doShow();
  } else if (Notification.permission !== "denied") {
    Notification.requestPermission().then((perm) => {
      if (perm === "granted") doShow();
    });
  }
}

export function useAdminNotifications() {
  const queryClient = useQueryClient();
  const hasInitialLoad = useRef(false);

  const { data: notifications = [], isLoading } = useQuery({
    queryKey: ["admin-notifications"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("admin_notifications")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      hasInitialLoad.current = true;
      return data as AdminNotification[];
    },
  });

  const unreadCount = notifications.filter((n) => !n.read).length;

  const markReadMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("admin_notifications")
        .update({ read: true })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-notifications"] });
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("admin_notifications")
        .update({ read: true })
        .eq("read", false);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-notifications"] });
    },
  });

  /** Request browser notification permission proactively (called once from layout). */
  const requestPermission = useCallback(() => {
    if ("Notification" in window && Notification.permission === "default") {
      Notification.requestPermission();
    }
  }, []);

  // Realtime subscription with sound + browser notification.
  // The channel name must be unique per hook instance: this hook can be mounted by
  // several components at once (layout bell + dashboard card), and reusing the same
  // channel topic makes the client throw ("cannot add postgres_changes callbacks
  // after subscribe()"), which would crash the whole admin tree.
  const channelIdRef = useRef<string>();
  if (!channelIdRef.current) {
    channelIdRef.current = `admin-notifications-realtime-${Math.random().toString(36).slice(2)}`;
  }

  useEffect(() => {
    let channel: ReturnType<typeof supabase.channel> | null = null;

    try {
      channel = supabase
        .channel(channelIdRef.current!)
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "admin_notifications" },
          (payload) => {
            queryClient.invalidateQueries({ queryKey: ["admin-notifications"] });

            // Only play sound / show notification after initial data has loaded
            // to avoid alerting for pre-existing rows on page load
            if (hasInitialLoad.current) {
              playNotificationSound();

              const row = payload.new as AdminNotification;
              showBrowserNotification(row.title || "Nova notificação", row.message || "");
            }
          }
        )
        .subscribe();
    } catch (err) {
      // Realtime is a nice-to-have: never let it break the admin UI.
      console.error("Realtime de notificações indisponível:", err);
    }

    return () => {
      if (channel) {
        try {
          supabase.removeChannel(channel);
        } catch {
          // ignore
        }
      }
    };
  }, [queryClient]);


  return {
    notifications,
    unreadCount,
    isLoading,
    markRead: markReadMutation.mutate,
    markAllRead: markAllReadMutation.mutate,
    requestPermission,
  };
}
