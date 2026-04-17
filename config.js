export async function getApiKey() {
  try {
    const response = await fetch(chrome.runtime.getURL('.env'));
    const text = await response.text();
    const match = text.match(/VITE_GEMINI_API_KEY=(.+)/);
    if (match && match[1]) {
      return match[1].trim().replace(/^["']|["']$/g, '');
    }
  } catch (e) {
    console.error("Error reading .env:", e);
  }
  return 'dummy_value_replace_me';
}
