// Deployed Vercel backend (default). VITE_API_URL set karke kabhi bhi override kiya ja sakta hai.
export const API_BASE_URL = (
    import.meta.env.VITE_API_URL || "https://jobpilot-backend-zeta.vercel.app/api"
).replace(/\/+$/, "");

export const apiUrl = (path = "") =>
    `${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`;
