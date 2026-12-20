import * as Crypto from 'expo-crypto';

export function newId(): string {
  return Crypto.randomUUID();
}

/** Código de convite curto, fácil de ditar: sem 0/O/1/I. */
export function newInviteCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = Crypto.getRandomBytes(6);
  let code = '';
  for (const b of bytes) code += alphabet[b % alphabet.length];
  return code;
}

export function nowIso(): string {
  return new Date().toISOString();
}
