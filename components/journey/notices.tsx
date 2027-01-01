"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { deviceId, pushSupport } from "@/lib/push/browser";
import { loadNotificationSettings } from "@/lib/push/actions";
import { duringQuietHours } from "@/lib/push/upcoming";
import { notices, noticeLabels, type Kind } from "@/lib/journey/notices";
import { useJourney } from "./provider";

export function JourneyNotices() {
  const { lib, today, owner } = useJourney();
  const prefix = "lanes-lair.journey.alerts/" + owner + "/";
  const kinds = Object.keys(noticeLabels) as Kind[];
  const [enabled, set] = useState<Kind[]>(() => {
    try {
      return (Object.keys(noticeLabels) as Kind[]).filter((k) => localStorage.getItem(prefix + k) === "yes");
    } catch {
      return [];
    }
  });
  const [error, warn] = useState("");
  useEffect(() => {
    if (!enabled.length) return;
    let active = true;
    async function deliver() {
      if (pushSupport() || Notification.permission !== "granted") throw Error();
      const registration = await navigator.serviceWorker.getRegistration();
      const subscription = await registration?.pushManager.getSubscription();
      if (!subscription || !registration) throw Error();
      const pending = notices(lib, today).filter(
        (n) => enabled.includes(n.kind) && localStorage.getItem(prefix + "last/" + n.kind) !== n.period,
      );
      if (!pending.length) return;
      const result = await loadNotificationSettings(deviceId());
      if (!result.ok) throw Error();
      const { preferences, device } = result.data;
      if (
        !device ||
        device.endpoint !== subscription.endpoint ||
        (device.expires_at && Date.parse(device.expires_at) <= Date.now())
      )
        throw Error();
      if (!preferences) throw Error();
      if (preferences.paused || duringQuietHours(Date.now(), preferences)) return;
      const { data, error } = await createClient().auth.getUser();
      if (error || data.user?.id !== owner) return;
      for (const n of pending) {
        const marker = prefix + "last/" + n.kind;
        if (
          !active ||
          localStorage.getItem(prefix + n.kind) !== "yes" ||
          localStorage.getItem(marker) === n.period
        )
          continue;
        await registration.showNotification("Lane’s Lair", {
          tag: "journey-" + n.kind + "-" + n.period,
          icon: "/icon-192.png",
          body: device.detailed_previews ? n.message : "There’s something new in your Lair.",
          data: { url: n.url },
        });
        localStorage.setItem(marker, n.period);
      }
    }
    void deliver().catch(() => {
      if (active) warn("Check device notifications and the connection in Settings.");
    });
    return () => {
      active = false;
    };
  }, [enabled, lib, owner, prefix, today]);
  return (
    <details className="text-sm">
      <summary className="cursor-pointer py-3 text-muted">Discovery notifications on this device</summary>
      <p className="max-w-xl text-muted">
        Checks when you open or update Journey. Uses{" "}
        <Link href="/settings#notifications" className="underline">
          notification settings
        </Link>
        , quiet hours and device previews. One per kind per period, including at most one milestone per day.
      </p>
      {kinds.map((k) => (
        <label key={k} className="flex min-h-11 items-center gap-2">
          <input
            type="checkbox"
            checked={enabled.includes(k)}
            onChange={(e) => {
              const on = e.target.checked;
              try {
                if (on && (pushSupport() || Notification.permission !== "granted")) {
                  warn("Enable notifications for this device in Settings first.");
                  return;
                }
                localStorage.setItem(prefix + k, on ? "yes" : "no");
                set(on ? [...enabled, k] : enabled.filter((id) => id !== k));
                warn("");
              } catch {
                warn("Allow device storage to manage these alerts.");
              }
            }}
          />
          {noticeLabels[k]}
        </label>
      ))}
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
