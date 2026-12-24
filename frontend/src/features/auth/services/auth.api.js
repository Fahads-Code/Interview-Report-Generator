import axios from "axios";
import { apiUrl } from "../../../config/api";

// VITE_API_URL set hone par Vercel backend par, warna same-origin "/api"
export async function register({username, email, password}){
    const response = await axios.post(apiUrl("/auth/register"),
       { username, email, password },
       { withCredentials: true });
    return response.data;
}

export async function login({email, password}){
    const response = await axios.post(apiUrl("/auth/login"),
        { email, password },
        { withCredentials: true });
    return response.data;
}

export async function logout(){
    await axios.get(apiUrl("/auth/logout"), { withCredentials: true });
}

export async function getMe(){
    try {
        const response = await axios.get(apiUrl("/auth/getMe"), { withCredentials: true });
        return response.data;
    } catch (err) {
        // Pehli visit par token nahi hota — 401 normal hai, user ko logged-out maano
        if (err.response?.status === 401) return null;
        throw err;
    }
}
