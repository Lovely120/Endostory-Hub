import { useState } from "react";
import { Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowLeft, MailCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AuthLayout } from "@/layouts/AuthLayout";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form-controls";

const schema = z.object({ email: z.string().trim().email("Adresse email invalide") });

export default function ForgotPasswordPage() {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState } = useForm<{ email: string }>({ resolver: zodResolver(schema) });

  const onSubmit = async ({ email }: { email: string }) => {
    setError(null);
    const { error: err } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    // Message identique que le compte existe ou non (pas d'énumération d'emails).
    if (err && err.status === 429) setError("Trop de demandes. Réessaie dans quelques minutes.");
    else setSent(true);
  };

  return (
    <AuthLayout title="Mot de passe oublié" subtitle="Indique ton email : tu recevras un lien pour choisir un nouveau mot de passe.">
      {sent ? (
        <div className="rounded-[20px] border bg-card p-6 text-center">
          <MailCheck className="mx-auto size-10 text-brand-mauve" aria-hidden />
          <p className="mt-4 font-medium">Si un compte existe pour cette adresse, un email vient d'être envoyé.</p>
          <p className="mt-2 text-sm text-muted-foreground">Pense à vérifier tes courriers indésirables.</p>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
          {error && <div role="alert" className="rounded-2xl bg-destructive/5 px-4 py-3 text-sm text-destructive">{error}</div>}
          <Field label="Adresse email" htmlFor="email" error={formState.errors.email?.message}>
            <Input id="email" type="email" autoComplete="email" {...register("email")} />
          </Field>
          <Button type="submit" size="lg" className="w-full" loading={formState.isSubmitting}>
            Envoyer le lien
          </Button>
        </form>
      )}
      <Link to="/login" className="mt-6 inline-flex items-center gap-2 text-sm font-medium text-brand-mauve hover:underline">
        <ArrowLeft className="size-4" /> Retour à la connexion
      </Link>
    </AuthLayout>
  );
}
