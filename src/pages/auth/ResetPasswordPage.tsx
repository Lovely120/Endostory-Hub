import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AuthLayout } from "@/layouts/AuthLayout";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form-controls";

export const passwordSchema = z
  .object({
    password: z
      .string()
      .min(10, "10 caractères minimum")
      .regex(/[A-Z]/, "Au moins une majuscule")
      .regex(/[a-z]/, "Au moins une minuscule")
      .regex(/[0-9]/, "Au moins un chiffre"),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: "Les mots de passe ne correspondent pas", path: ["confirm"] });
type Values = z.infer<typeof passwordSchema>;

/** Utilisée pour la réinitialisation ET l'acceptation d'invitation (lien email). */
export default function ResetPasswordPage() {
  const navigate = useNavigate();
  const [ready, setReady] = useState<boolean | null>(null);
  const { register, handleSubmit, formState } = useForm<Values>({ resolver: zodResolver(passwordSchema) });

  useEffect(() => {
    // Le lien email ouvre une session temporaire (détectée automatiquement dans l'URL).
    const timer = setTimeout(async () => {
      const { data } = await supabase.auth.getSession();
      setReady(!!data.session);
    }, 600);
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") setReady(true);
    });
    return () => {
      clearTimeout(timer);
      sub.subscription.unsubscribe();
    };
  }, []);

  const onSubmit = async ({ password }: Values) => {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Mot de passe enregistré. Bienvenue !");
    navigate("/", { replace: true });
  };

  return (
    <AuthLayout title="Nouveau mot de passe" subtitle="Choisis un mot de passe sécurisé pour ton compte EndoStory Hub.">
      {ready === false ? (
        <div className="space-y-4">
          <div role="alert" className="rounded-2xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm">
            Ce lien est invalide ou a expiré. Demande un nouveau lien.
          </div>
          <Link to="/forgot-password" className="text-sm font-medium text-brand-mauve hover:underline">
            Renvoyer un lien
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
          <Field label="Nouveau mot de passe" htmlFor="password" error={formState.errors.password?.message} hint="10 caractères, une majuscule, une minuscule, un chiffre.">
            <Input id="password" type="password" autoComplete="new-password" {...register("password")} />
          </Field>
          <Field label="Confirmation" htmlFor="confirm" error={formState.errors.confirm?.message}>
            <Input id="confirm" type="password" autoComplete="new-password" {...register("confirm")} />
          </Field>
          <Button type="submit" size="lg" className="w-full" loading={formState.isSubmitting} disabled={ready === null}>
            Enregistrer le mot de passe
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
