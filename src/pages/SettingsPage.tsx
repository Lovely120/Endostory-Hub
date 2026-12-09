import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Bell, Camera, KeyRound, Monitor, Moon, Palette, SlidersHorizontal, Sun, User } from "lucide-react";
import type { Availability, NotificationPrefs, ThemePreference } from "@/types";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { supabase } from "@/integrations/supabase/client";
import { updateMyProfile, uploadAvatar } from "@/services/profiles";
import { cn } from "@/utils/cn";
import { errorMessage } from "@/utils/format";
import { AVAILABILITY, ROLE_LABELS } from "@/utils/labels";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/display";
import { Field, Input, NativeSelect, Switch } from "@/components/ui/form-controls";
import { PageHeader, UserAvatar } from "@/components/common";
import { passwordSchema } from "@/pages/auth/ResetPasswordPage";

const profileSchema = z.object({
  first_name: z.string().trim().min(1, "Prénom requis").max(80),
  last_name: z.string().trim().max(80),
  job_title: z.string().trim().max(120),
});
type ProfileValues = z.infer<typeof profileSchema>;

function ProfileTab() {
  const { profile, refreshProfile } = useAuth();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const { register, handleSubmit, reset, formState } = useForm<ProfileValues>({ resolver: zodResolver(profileSchema) });

  useEffect(() => {
    if (profile) reset({ first_name: profile.first_name, last_name: profile.last_name, job_title: profile.job_title ?? "" });
  }, [profile, reset]);

  const onSubmit = async (v: ProfileValues) => {
    try {
      await updateMyProfile(profile!.id, { ...v, job_title: v.job_title || null });
      await refreshProfile();
      toast.success("Profil mis à jour");
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const onAvatar = async (file: File | undefined) => {
    if (!file || !profile) return;
    setUploading(true);
    try {
      const url = await uploadAvatar(profile.id, file);
      await updateMyProfile(profile.id, { avatar_url: url });
      await refreshProfile();
      toast.success("Avatar mis à jour");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setUploading(false);
    }
  };

  return (
    <Card>
      <CardHeader title="Mon profil" subtitle="Ces informations sont visibles par les membres de vos projets et les facilitateurs." />
      <CardContent>
        <div className="mb-8 flex items-center gap-5">
          <div className="relative">
            <UserAvatar profile={profile} className="size-20 text-xl" />
            <button
              onClick={() => fileRef.current?.click()}
              className="absolute -bottom-1 -right-1 flex size-8 items-center justify-center rounded-full bg-brand text-white shadow-glow"
              aria-label="Changer l'avatar"
              disabled={uploading}
            >
              <Camera className="size-4" />
            </button>
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" onChange={(e) => void onAvatar(e.target.files?.[0])} aria-label="Fichier d'avatar" />
          </div>
          <div className="min-w-0">
            <div className="break-all font-display text-lg font-semibold">{profile?.email}</div>
            <Badge className="mt-1 bg-brand-rose/25 text-brand-violet dark:text-brand-rose">{profile ? ROLE_LABELS[profile.role] : ""}</Badge>
            <p className="mt-1 text-xs text-muted-foreground">Le rôle est attribué par un facilitateur et ne peut pas être modifié ici.</p>
          </div>
        </div>
        <form onSubmit={handleSubmit(onSubmit)} className="grid max-w-2xl gap-5 sm:grid-cols-2" noValidate>
          <Field label="Prénom" htmlFor="s-first" error={formState.errors.first_name?.message}><Input id="s-first" {...register("first_name")} /></Field>
          <Field label="Nom" htmlFor="s-last"><Input id="s-last" {...register("last_name")} /></Field>
          <Field label="Fonction" htmlFor="s-job" className="sm:col-span-2"><Input id="s-job" placeholder="ex. CEO & Fondatrice" {...register("job_title")} /></Field>
          <div className="sm:col-span-2"><Button type="submit" loading={formState.isSubmitting}>Enregistrer</Button></div>
        </form>
      </CardContent>
    </Card>
  );
}

function SecurityTab() {
  const { register, handleSubmit, reset, formState } = useForm<z.infer<typeof passwordSchema>>({ resolver: zodResolver(passwordSchema) });
  const onSubmit = async ({ password }: { password: string }) => {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) toast.error(error.message.includes("different") ? "Le nouveau mot de passe doit être différent de l'ancien." : error.message);
    else {
      toast.success("Mot de passe modifié");
      reset({ password: "", confirm: "" });
    }
  };
  const signOutEverywhere = async () => {
    await supabase.auth.signOut({ scope: "global" });
  };
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title="Changer le mot de passe" />
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="grid max-w-md gap-5" noValidate>
            <Field label="Nouveau mot de passe" htmlFor="pw" error={formState.errors.password?.message} hint="10 caractères, une majuscule, une minuscule, un chiffre."><Input id="pw" type="password" autoComplete="new-password" {...register("password")} /></Field>
            <Field label="Confirmation" htmlFor="pw2" error={formState.errors.confirm?.message}><Input id="pw2" type="password" autoComplete="new-password" {...register("confirm")} /></Field>
            <div><Button type="submit" loading={formState.isSubmitting}><KeyRound /> Mettre à jour</Button></div>
          </form>
        </CardContent>
      </Card>
      <Card>
        <CardHeader title="Sessions" subtitle="Déconnecte tous les appareils sur lesquels ton compte est ouvert." />
        <CardContent><Button variant="outline" onClick={() => void signOutEverywhere()}>Se déconnecter partout</Button></CardContent>
      </Card>
    </div>
  );
}

function PreferencesTab() {
  const { profile, refreshProfile } = useAuth();
  const setAvailability = async (availability: Availability) => {
    try {
      await updateMyProfile(profile!.id, { availability });
      await refreshProfile();
      toast.success("Disponibilité mise à jour");
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <Card>
      <CardHeader title="Préférences" subtitle="Ta disponibilité est visible dans la page Équipe et le dashboard." />
      <CardContent>
        <Field label="Disponibilité" htmlFor="avail" className="max-w-sm">
          <NativeSelect id="avail" value={profile?.availability} onChange={(e) => void setAvailability(e.target.value as Availability)}>
            {Object.entries(AVAILABILITY).map(([k, a]) => <option key={k} value={k}>{a.label}</option>)}
          </NativeSelect>
        </Field>
      </CardContent>
    </Card>
  );
}

const PREF_LABELS: Record<keyof NotificationPrefs, { label: string; hint: string }> = {
  task_assigned: { label: "Tâches assignées et nouvelles tâches", hint: "Quand une tâche t'est confiée ou créée dans ton projet." },
  due_soon: { label: "Échéances proches", hint: "La veille et le jour de l'échéance." },
  overdue: { label: "Tâches en retard", hint: "Quand une échéance est dépassée." },
  new_event: { label: "Nouveaux événements", hint: "Réunions, ateliers, soutenances de tes projets." },
  project_update: { label: "Mises à jour de projet", hint: "Changement de statut ou archivage." },
};

function NotificationsTab() {
  const { profile, refreshProfile } = useAuth();
  const prefs = profile?.notification_prefs;
  const toggle = async (key: keyof NotificationPrefs, value: boolean) => {
    if (!profile || !prefs) return;
    try {
      await updateMyProfile(profile.id, { notification_prefs: { ...prefs, [key]: value } });
      await refreshProfile();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <Card>
      <CardHeader title="Notifications" subtitle="Choisis les alertes que tu souhaites recevoir dans l'application." />
      <CardContent className="divide-y">
        {(Object.keys(PREF_LABELS) as (keyof NotificationPrefs)[]).map((k) => (
          <div key={k} className="flex items-center justify-between gap-4 py-4">
            <div>
              <div className="font-medium">{PREF_LABELS[k].label}</div>
              <div className="text-sm text-muted-foreground">{PREF_LABELS[k].hint}</div>
            </div>
            <Switch checked={prefs?.[k] ?? true} onCheckedChange={(v) => void toggle(k, v)} aria-label={PREF_LABELS[k].label} />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function AppearanceTab() {
  const { theme, setTheme } = useTheme();
  const options: { value: ThemePreference; label: string; icon: typeof Sun }[] = [
    { value: "light", label: "Mode clair", icon: Sun },
    { value: "dark", label: "Mode sombre", icon: Moon },
    { value: "system", label: "Mode système", icon: Monitor },
  ];
  return (
    <Card>
      <CardHeader title="Apparence" subtitle="Le choix est enregistré dans ton profil et suit tes appareils." />
      <CardContent>
        <div role="radiogroup" aria-label="Thème" className="grid gap-4 sm:grid-cols-3">
          {options.map((o) => (
            <button
              key={o.value}
              role="radio"
              aria-checked={theme === o.value}
              onClick={() => setTheme(o.value)}
              className={cn("flex flex-col items-center gap-3 rounded-[20px] border-2 p-6 transition", theme === o.value ? "border-brand-mauve bg-brand-rose/10" : "hover:bg-accent")}
            >
              <o.icon className="size-7 text-brand-mauve" />
              <span className="font-medium">{o.label}</span>
            </button>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

const TABS = ["profile", "security", "preferences", "notifications", "appearance"] as const;

export default function SettingsPage() {
  const [params, setParams] = useSearchParams();
  const raw = params.get("tab");
  const tab = TABS.includes(raw as (typeof TABS)[number]) ? (raw as string) : "profile";
  return (
    <>
      <PageHeader title="Paramètres" subtitle="Gère ton profil, ta sécurité et tes préférences." />
      <Tabs value={tab} onValueChange={(v) => setParams({ tab: v }, { replace: true })}>
        <TabsList aria-label="Sections des paramètres">
          <TabsTrigger value="profile"><User /> Mon profil</TabsTrigger>
          <TabsTrigger value="security"><KeyRound /> Sécurité</TabsTrigger>
          <TabsTrigger value="preferences"><SlidersHorizontal /> Préférences</TabsTrigger>
          <TabsTrigger value="notifications"><Bell /> Notifications</TabsTrigger>
          <TabsTrigger value="appearance"><Palette /> Apparence</TabsTrigger>
        </TabsList>
        <TabsContent value="profile"><ProfileTab /></TabsContent>
        <TabsContent value="security"><SecurityTab /></TabsContent>
        <TabsContent value="preferences"><PreferencesTab /></TabsContent>
        <TabsContent value="notifications"><NotificationsTab /></TabsContent>
        <TabsContent value="appearance"><AppearanceTab /></TabsContent>
      </Tabs>
    </>
  );
}
