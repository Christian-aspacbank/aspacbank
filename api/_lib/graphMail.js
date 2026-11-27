// Send an HTML email through Microsoft Graph using the same Azure app
// registration and create-then-send flow as api/submit.js, so no new
// Microsoft 365 permissions are needed.

async function getAccessToken() {
  const tenantId = process.env.AZURE_TENANT_ID;
  const clientId = process.env.AZURE_CLIENT_ID;
  const clientSecret = process.env.AZURE_CLIENT_SECRET;
  if (!tenantId || !clientId || !clientSecret) {
    throw new Error(
      "Missing Azure env vars (AZURE_TENANT_ID / AZURE_CLIENT_ID / AZURE_CLIENT_SECRET)."
    );
  }

  const params = new URLSearchParams();
  params.append("client_id", clientId);
  params.append("client_secret", clientSecret);
  params.append("grant_type", "client_credentials");
  params.append("scope", "https://graph.microsoft.com/.default");

  const resp = await fetch(
    `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params.toString(),
    }
  );
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error(data?.error_description || "Failed to get token");
  return data.access_token;
}

const EMAIL_RE = /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/;

/** Parse a comma/semicolon separated recipient list, dropping invalid entries. */
function parseRecipients(value) {
  return String(value || "")
    .split(/[,;]/)
    .map((s) => s.trim())
    .filter((s) => EMAIL_RE.test(s));
}

async function sendMail({ from, to, subject, html }) {
  if (!EMAIL_RE.test(from || "")) throw new Error("MAIL_FROM is missing or invalid.");
  if (!to.length) throw new Error("No valid recipients.");

  const token = await getAccessToken();
  const base = `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(from)}`;

  const createResp = await fetch(`${base}/mailFolders('SentItems')/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      subject,
      body: { contentType: "HTML", content: html },
      toRecipients: to.map((address) => ({ emailAddress: { address } })),
    }),
  });
  if (!createResp.ok) throw new Error(`Create message failed: ${await createResp.text()}`);

  const { id } = await createResp.json();
  if (!id) throw new Error("No message id returned from create message.");

  const sendResp = await fetch(`${base}/messages/${encodeURIComponent(id)}/send`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!sendResp.ok) throw new Error(`Send message failed: ${await sendResp.text()}`);
}

module.exports = { sendMail, parseRecipients };
