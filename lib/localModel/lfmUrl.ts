const DEFAULT_LLAMA_CPP_URL = 'http://localhost:8080';

const normalizeUrl = (url: string) => url.trim().replace(/\/$/, '');

const splitUrls = (raw?: string | null): string[] => {
  if (!raw) return [];
  return raw
    .split(',')
    .map((url) => normalizeUrl(url))
    .filter((url) => url.length > 0);
};

export const getLfmApiUrls = (): string[] => {
  if (typeof window !== 'undefined') {
    const savedUrls = splitUrls(localStorage.getItem('NEXT_PUBLIC_LLAMA_CPP_API_URLS'));
    if (savedUrls.length > 0) return savedUrls;
    const savedUrl = localStorage.getItem('NEXT_PUBLIC_LLAMA_CPP_API_URL');
    if (savedUrl) return [normalizeUrl(savedUrl)];
  }

  const envUrls = splitUrls(process.env.NEXT_PUBLIC_LLAMA_CPP_API_URLS);
  if (envUrls.length > 0) return envUrls;

  const envUrl = process.env.NEXT_PUBLIC_LLAMA_CPP_API_URL;
  if (envUrl) return [normalizeUrl(envUrl)];

  return [DEFAULT_LLAMA_CPP_URL];
};

export const getPrimaryLfmApiUrl = (): string => getLfmApiUrls()[0];
