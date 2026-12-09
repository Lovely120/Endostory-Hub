# Image de production du frontend EndoStory Hub (fichiers statiques servis par nginx).
# Les variables VITE_* sont publiques (URL + clé anon) et injectées au BUILD, pas au runtime.

# ---- Étape 1 : build (Node) : produit le dossier dist/ ----
FROM node:22-alpine AS build
WORKDIR /app
# On copie d'abord les manifests : le cache Docker évite de refaire npm ci si les dépendances n'ont pas changé.
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_ANON_KEY
ENV VITE_SUPABASE_URL=$VITE_SUPABASE_URL VITE_SUPABASE_ANON_KEY=$VITE_SUPABASE_ANON_KEY
RUN npm run build

# ---- Étape 2 : runtime (nginx non-root) : seule cette étape finit dans l'image finale ----
FROM nginxinc/nginx-unprivileged:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
# Port 8080 : un utilisateur non-root ne peut pas écouter sur le port 80.
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
