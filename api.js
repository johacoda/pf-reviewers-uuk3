// Talks to the script behind the review tracker (Picker.gs and ReviewSite.gs).

const isLocalTest = ['localhost', '127.0.0.1'].includes(location.hostname);
export const API = isLocalTest
  ? '/api'
  : 'https://script.google.com/macros/s/AKfycbxe6ReA06suyLK9vO-nnHYgKg3NgZOg5YtCfyH2mNAQ8dCOBEk8iuiPqfDqKSIcXshc9A/exec';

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
