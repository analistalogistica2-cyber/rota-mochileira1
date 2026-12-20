/**
 * Contatos de hostels são digitados por qualquer pessoa (catálogo da comunidade) ou vêm do
 * OpenStreetMap, então nunca abrimos o texto direto: só viram link WhatsApp, Instagram
 * ou site https. Qualquer outro esquema (javascript:, intent:, tel:, file:, apps) é ignorado.
 */
const TRUSTED = new Set(['wa.me', 'instagram.com', 'www.instagram.com']);

export type SafeLink = { url: string; host: string; trusted: boolean };

function parseHttp(raw: string): SafeLink | null {
  let s = raw.trim();
  if (/^http:\/\//i.test(s)) s = `https://${s.slice(7)}`;
  if (!/^https:\/\//i.test(s)) return null;
  // sem usuário:senha@ (truque para esconder o site real) e sem espaços
  const m = s.match(/^https:\/\/([a-z0-9.-]+\.[a-z]{2,})(:\d+)?(\/[^\s]*)?$/i);
  if (!m || /@/.test(s.split('/').slice(0, 3).join('/'))) return null;
  const host = m[1].toLowerCase();
  return { url: s, host, trusted: TRUSTED.has(host) };
}

export function instagramLink(handle: string): SafeLink | null {
  const h = handle.trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/\/.*$/, '');
  if (!/^[A-Za-z0-9._]{1,30}$/.test(h)) return null;
  return { url: `https://instagram.com/${h}`, host: 'instagram.com', trusted: true };
}

export function whatsappLink(phone: string): SafeLink | null {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 15) return null;
  return { url: `https://wa.me/${digits.startsWith('55') || digits.length > 11 ? digits : `55${digits}`}`, host: 'wa.me', trusted: true };
}

/** Texto livre do catálogo → link seguro (ou null). */
export function contactLink(contact: string | null | undefined): SafeLink | null {
  if (!contact) return null;
  const c = contact.trim().slice(0, 200);
  if (/^https?:\/\//i.test(c)) {
    if (/instagram\.com\//i.test(c)) return instagramLink(c);
    return parseHttp(c);
  }
  if (c.startsWith('@')) return instagramLink(c);
  if (/^[+\d\s().-]+$/.test(c)) return whatsappLink(c);
  if (/^[\w.-]+\.[a-z]{2,}(\/\S*)?$/i.test(c)) return parseHttp(`https://${c}`);
  return null;
}

/** Contato vindo do OpenStreetMap. */
export function osmContactLink(p: { website?: string | null; instagram?: string | null; phone?: string | null }): SafeLink | null {
  return (
    (p.website ? contactLink(/^https?:\/\//i.test(p.website) ? p.website : `https://${p.website}`) : null) ??
    (p.instagram ? instagramLink(p.instagram) : null) ??
    (p.phone ? whatsappLink(p.phone) : null)
  );
}
