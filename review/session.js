// Who is signed in, and every request made on their behalf.
import { apiAddress, post, ApiError } from '../api.js';

const TOKEN_KEY = 'review-sign-in';
const ADDRESS = apiAddress(true);
let onSignedOut = () => {};

export const isSignedIn = () => Boolean(localStorage.getItem(TOKEN_KEY));
export const whenSignedOut = callback => { onSignedOut = callback; };

export const requestCode = email => post(ADDRESS, { action: 'requestCode', email });

export async function signIn(email, code) {
  const { token, home } = await post(ADDRESS, { action: 'signIn', email, code });
  localStorage.setItem(TOKEN_KEY, token);
  return home;
}

export function signOut() {
  localStorage.removeItem(TOKEN_KEY);
}

export async function ask(action, data = {}) {
  try {
    return await post(ADDRESS, { ...data, action, token: localStorage.getItem(TOKEN_KEY) });
  } catch (error) {
    if (error instanceof ApiError && error.code === 'signIn') {
      signOut();
      onSignedOut();
    }
    throw error;
  }
}

// The words to show when a request fails.
export function problem(error) {
  if (error instanceof ApiError) return error.message;
  console.error(error);
  return "We couldn't connect. Check your internet and try again.";
}
