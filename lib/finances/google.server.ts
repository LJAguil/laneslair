import "server-only";
import { sign } from "node:crypto";

const tokenURL = "https://oauth2.googleapis.com/token";
const scope = "https://www.googleapis.com/auth/spreadsheets.readonly";

function encode(value: object) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

export function sheetConfig(owner: string) {
  const id = process.env.FINANCE_SHEET_ID;
  const email = process.env.FINANCE_SHEET_SERVICE_EMAIL;
  const privateKey = process.env.FINANCE_SHEET_PRIVATE_KEY;
  if (owner !== process.env.FINANCE_SHEET_OWNER_ID || !id || !/^[A-Za-z0-9_-]+$/.test(id) || !email || !privateKey) return null;
  return { id, email, privateKey: privateKey.replace(/\\n/g, "\n") };
}

type Config = NonNullable<ReturnType<typeof sheetConfig>>;

async function getReadToken(config: Config) {
  const now = Math.floor(Date.now() / 1000);
  const header = encode({ alg: "RS256", typ: "JWT" });
  const claims = encode({ iss: config.email, scope, aud: tokenURL, iat: now, exp: now + 300 });
  const input = header + "." + claims;
  const signature = sign("RSA-SHA256", Buffer.from(input), config.privateKey).toString("base64url");
  const response = await fetch(tokenURL, {
    method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000),
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: input + "." + signature,
    }),
  });
  if (!response.ok) throw new Error("Sheet authorization failed.");
  const token = await response.json();
  if (typeof token.access_token !== "string" || !token.access_token) throw new Error("Missing read token.");
  return token.access_token;
}

export async function readTransactions(config: Config): Promise<string[][]> {
  const token = await getReadToken(config);
  const range = encodeURIComponent("Transactions!A:G");
  const url = "https://sheets.googleapis.com/v4/spreadsheets/" + config.id + "/values/" + range;
  const response = await fetch(url + "?valueRenderOption=FORMATTED_VALUE&fields=values", {
    method: "GET", headers: { Authorization: "Bearer " + token },
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error("Sheet read failed.");
  const body = await response.text();
  if (Buffer.byteLength(body) > 3000000) throw new Error("Sheet too large.");
  const { values } = JSON.parse(body);
  if (!Array.isArray(values) || !values.every(row => Array.isArray(row) && row.every(cell => typeof cell === "string"))) {
    throw new Error("Unexpected sheet format.");
  }
  return values;
}
