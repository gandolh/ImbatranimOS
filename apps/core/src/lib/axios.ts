import axios from "axios";

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
  headers: { "Content-Type": "application/json" },
  withCredentials: true,
});

api.interceptors.response.use(
  (res) => res,
  (err: unknown) => {
    const config = (err as { config?: { url?: string } }).config;
    const status = (err as { response?: { status?: number } }).response?.status;
    if (status === 401 && !String(config?.url ?? "").startsWith("/identity/")) {
      window.dispatchEvent(new CustomEvent("auth:unauthorized"));
    }
    return Promise.reject(err);
  },
);
