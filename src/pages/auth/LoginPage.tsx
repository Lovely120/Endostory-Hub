import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Eye, EyeOff, LogIn } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { AuthLayout } from "@/layouts/AuthLayout";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form-controls";

const schema = z.object({
  email: z.string().trim().email("Adresse email invalide"),
  password: z.string().min(1, "Mot de passe requis"),
});
type FormValues = z.infer<typeof schema>;

export default function LoginPage() {
  const { session, profile, signIn, accessError } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const from = (location.state as { from?: string } | null)?.from ?? "/";

  const { register, handleSubmit, formState } = useForm<FormValues>({ resolver: zodResolver(schema) });

  if (session && profile) return <Navigate to={from} replace />;

  const onSubmit = async (values: FormValues) => {
    setError(null);
    try {
      await signIn(values.email, values.password);
      navigate(from, { replace: true });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      setError(
        msg.includes("Invalid login credentials")
          ? "Email ou mot de passe incorrect."
          : msg.includes("banned")
            ? "Ce compte a été désactivé."
            : msg || "Connexion impossible.",
      );
    }
  };

  const shownError = error ?? accessError;

  return (
    <AuthLayout title="Bon retour 👋" subtitle="Connecte-toi à EndoStory Hub pour suivre tes projets.">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
        {shownError && (
          <div role="alert" className="rounded-2xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
            {shownError}
          </div>
        )}
        <Field label="Adresse email" htmlFor="email" error={formState.errors.email?.message}>
          <Input id="email" type="email" autoComplete="email" placeholder="prenom@endostory.fr" aria-invalid={!!formState.errors.email} {...register("email")} />
        </Field>
        <Field label="Mot de passe" htmlFor="password" error={formState.errors.password?.message}>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              className="pr-12"
              aria-invalid={!!formState.errors.password}
              {...register("password")}
            />
            <button
              type="button"
              onClick={() => setShowPassword((s) => !s)}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-2 text-muted-foreground hover:bg-accent"
              aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
            >
              {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </Field>
        <div className="flex justify-end">
          <Link to="/forgot-password" className="text-sm font-medium text-brand-mauve hover:underline">
            Mot de passe oublié ?
          </Link>
        </div>
        <Button type="submit" size="lg" className="w-full" loading={formState.isSubmitting}>
          <LogIn /> Se connecter
        </Button>
        <p className="text-center text-xs text-muted-foreground">
          L'accès se fait sur invitation d'un facilitateur EndoStory.
        </p>
      </form>
    </AuthLayout>
  );
}
