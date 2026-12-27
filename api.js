// Talks to the script behind the review tracker (Picker.gs and ReviewSite.gs).

const LIVE_API = 'https://script.google.com/macros/s/AKfycbyAEwlmv-gBNx6QCYO2tuqvo8pzAKDak3u7mATpii-1pbXYBbXJY-9LpIul_lyqlYXQpA/exec';
// The test version. Used by the review site for now, and by the picker when its address ends in ?trial.
export const TRIAL_API = 'https://script.google.com/macros/s/AKfycbxe6ReA06suyLK9vO-nnHYgKg3NgZOg5YtCfyH2mNAQ8dCOBEk8iuiPqfDqKSIcXshc9A/exec';
const isLocalTest = ['localhost', '127.0.0.1'].includes(location.hostname);

export function apiAddress(useTrial) {
  if (isLocalTest) return '/api';
  return useTrial ? TRIAL_API : LIVE_API;
}

// The script answered, but said no. Anything else that throws is a lost connection.
export class ApiError extends Error {
  constructor(message, code) {
    super(message);
    this.code = code || '';
  }
}

export async function post(address, data) {
  // A plain-text body, because Apps Script can't answer the check browsers send before JSON.
  const response = await fetch(address, { method: 'POST', credentials: 'omit', body: JSON.stringify(data) });
  const answer = await response.json();
  if (!answer.ok) throw new ApiError(answer.error, answer.code);
  return answer;
}
