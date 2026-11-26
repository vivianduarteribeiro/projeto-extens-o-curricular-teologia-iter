const KNOWN_DOMAINS = [
  "gmail.com",
  "hotmail.com",
  "outlook.com",
  "yahoo.com",
  "yahoo.com.br",
  "icloud.com",
  "live.com",
  "uol.com.br",
  "bol.com.br",
  "terra.com.br",
  "ig.com.br",
  "globo.com",
  "protonmail.com",
  "msn.com",
  "aol.com",
  "outlook.com.br",
  "hotmail.com.br",
  "r7.com",
  "zipmail.com.br",
  "oi.com.br",
  "gmail.com.br",
  "educacao.gov.br",
  "aluno.edu.br",
  "edu.br",
  "gov.br",
  "saude.gov.br",
  "gmail.con",
];

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] = a[i - 1] === b[j - 1]
        ? dp[i - 1][j - 1]
        : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[m][n];
}

export function suggestEmail(email: string): string | null {
  const atIndex = email.lastIndexOf("@");
  if (atIndex < 1) return null;

  const local = email.slice(0, atIndex);
  const domain = email.slice(atIndex + 1).toLowerCase();

  if (!domain || KNOWN_DOMAINS.includes(domain)) return null;

  let bestDomain: string | null = null;
  let bestDist = Infinity;

  for (const known of KNOWN_DOMAINS) {
    const dist = levenshtein(domain, known);
    if (dist > 0 && dist <= 2 && dist < bestDist) {
      bestDist = dist;
      bestDomain = known;
    }
  }

  return bestDomain ? `${local}@${bestDomain}` : null;
}
