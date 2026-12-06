/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Absolute backend origin when the frontend is hosted separately (e.g. Vercel → Render). Empty = same origin. */
  readonly VITE_API_BASE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
