import type { ReactNode } from "react";
import { Logo, LogoMark } from "@/components/common";

/** Écran d'authentification : panneau de marque à gauche, formulaire à droite. */
export function AuthLayout({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <div className="relative hidden overflow-hidden bg-brand-diag p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -right-24 -top-24 opacity-20" aria-hidden>
          <LogoMark variant="white" className="w-[420px]" />
        </div>
        <div className="pointer-events-none absolute -bottom-32 -left-20 opacity-10" aria-hidden>
          <LogoMark variant="white" className="w-[360px]" />
        </div>
        <div className="relative flex items-center gap-3">
          <LogoMark variant="white" className="w-14" />
          <div>
            <div className="font-display text-xl font-extrabold tracking-tight">ENDOSTORY</div>
            <div className="text-[10px] uppercase tracking-[0.2em] text-white/80">Incuber · Accompagner · Impacter</div>
          </div>
        </div>
        <div className="relative max-w-lg">
          <h2 className="font-display text-[44px] font-extrabold leading-[1.05]">
            Le hub des projets qui font bouger la santé des femmes.
          </h2>
          <p className="mt-4 text-lg text-white/85">
            Suivez l'avancement, les tâches, les échéances et les indicateurs de chaque projet incubé, au même endroit.
          </p>
        </div>
        <p className="relative text-sm text-white/70">Innovation · Santé digitale · Endométriose · Empowerment féminin</p>
      </div>
      <div className="flex items-center justify-center px-4 py-12 sm:px-8">
        <div className="w-full max-w-md animate-fade-up">
          <div className="mb-10 lg:hidden">
            <Logo />
          </div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">{title}</h1>
          <p className="mt-2 text-muted-foreground">{subtitle}</p>
          <div className="mt-8">{children}</div>
        </div>
      </div>
    </div>
  );
}
