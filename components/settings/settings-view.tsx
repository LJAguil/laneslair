"use client";

import { Globe, Palette, User } from "lucide-react";
import { useSyncExternalStore, type ReactNode } from "react";
import { useSignedInEmail } from "@/components/auth/use-signed-in-email";
import { ThemePicker } from "@/components/theme/theme-picker";
import { PageHeader } from "@/components/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { PushSettings } from "./push-settings";
import { DataExport } from "./data-export";

const subscribeTimeZone = () => () => {};
const browserTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const serverTimeZone = () => null;

export function SettingsView() {
  return <>
    <PageHeader title="Settings" description="Make the Lair yours. Themes stay on this browser; reminder settings sync across your devices." />
    <div className="mx-auto max-w-3xl space-y-5">
      <AccountSection />
      <TimeZoneSection />
      <Section id="appearance" title="Appearance" description="A familiar layout, a different atmosphere." icon={<Palette className="h-[18px] w-[18px]" />}><ThemePicker /></Section>
      <PushSettings />
      <DataExport />
    </div>
  </>;
}

function Section({ id, title, description, icon, children }: { id: string; title: string; description: string; icon: ReactNode; children: ReactNode }) {
  return <Card id={id} className="scroll-mt-24"><CardHeader title={title} description={description} icon={icon} />{children}</Card>;
}

export function AccountSection() {
  const email = useSignedInEmail();
  return <Section id="profile" title="Account" description="The account you’re signed in with." icon={<User className="h-[18px] w-[18px]" />}>
    <dl><dt className="text-sm text-muted">Email</dt><dd className="mt-1 break-all text-sm">{email ?? "Account email unavailable"}</dd></dl>
  </Section>;
}

function TimeZoneSection() {
  const timeZone = useSyncExternalStore(subscribeTimeZone, browserTimeZone, serverTimeZone);
  return <Section id="timezone" title="Time zone" description="Dates and task times follow this device’s time zone. Reminders use their saved time zone." icon={<Globe className="h-[18px] w-[18px]" />}>
    <p className="text-sm">{timeZone ?? "Checking this device’s time zone…"}</p>
  </Section>;
}
