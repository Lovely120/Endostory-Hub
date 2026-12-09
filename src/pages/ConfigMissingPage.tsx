import { Logo } from "@/components/common";

export default function ConfigMissingPage() {
  return (
    <div className="flex min-h-dvh items-center justify-center p-6">
      <div className="card-surface max-w-lg p-8">
        <Logo />
        <h1 className="mt-8 font-display text-2xl font-bold">Configuration Supabase manquante</h1>
        <p className="mt-3 text-muted-foreground">
          Renseignez <code className="rounded bg-muted px-1.5 py-0.5">VITE_SUPABASE_URL</code> et{" "}
          <code className="rounded bg-muted px-1.5 py-0.5">VITE_SUPABASE_ANON_KEY</code> dans un fichier{" "}
          <code className="rounded bg-muted px-1.5 py-0.5">.env.local</code> (voir <code>.env.example</code>), puis relancez le serveur.
        </p>
      </div>
    </div>
  );
}
