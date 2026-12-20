import assert from 'node:assert/strict';
import { test } from 'node:test';

import { contactLink, osmContactLink } from '../src/lib/contact.ts';

test('contatos viram links seguros', () => {
  assert.equal(contactLink('@hostel.da.praia')?.url, 'https://instagram.com/hostel.da.praia');
  assert.equal(contactLink('(71) 99999-8888')?.url, 'https://wa.me/5571999998888');
  assert.equal(contactLink('hostelbarra.com.br')?.url, 'https://hostelbarra.com.br');
  assert.equal(contactLink('http://site.com/reserva')?.url, 'https://site.com/reserva');
  assert.equal(contactLink('https://www.instagram.com/abc/')?.url, 'https://instagram.com/abc');
  assert.equal(contactLink('hostelbarra.com.br')?.trusted, false);
  assert.equal(contactLink('@abc')?.trusted, true);
});

test('links perigosos são recusados', () => {
  assert.equal(contactLink('javascript:alert(1)'), null);
  assert.equal(contactLink('intent://x#Intent;end'), null);
  assert.equal(contactLink('file:///etc/passwd'), null);
  assert.equal(contactLink('https://banco.com@golpe.ru/login'), null);
  assert.equal(contactLink('tel:123'), null);
  assert.equal(contactLink('Fala com o João'), null);
  assert.equal(osmContactLink({ website: 'javascript:alert(1)', phone: '71 3333-4444' })?.url, 'https://wa.me/557133334444');
});
