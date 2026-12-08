import { test } from 'node:test';
import assert from 'node:assert/strict';
import { friendly } from '../src/lib/useAsync.ts';

test('teknik hatalar anlaşılır Türkçeye çevrilir', () => {
  assert.match(friendly(new Error('Network request failed')), /İnternet/);
  assert.match(friendly(new Error('new row violates row-level security policy for table "books"')), /yetkin yok/);
  assert.match(friendly(new Error('permission denied for table posts')), /yetkin yok/);
  assert.match(friendly(new Error('duplicate key value violates unique constraint "follows_pkey"')), /zaten var/);
  assert.match(friendly(new Error('JWT expired')), /Oturumun/);
  assert.match(friendly(new Error('new row for relation "books" violates check constraint "books_title_check"')), /geçersiz/);
  assert.match(friendly(new Error('JSON object requested, multiple (or no) rows returned')), /bulunamadı/);
  assert.match(friendly(new Error('Could not find the function public.foo in the schema cache')), /Sunucuda/);
});
test('sunucunun Türkçe iletileri aynen geçer', () => {
  assert.equal(friendly(new Error('Çok hızlı yorum yapıyorsun, birkaç saniye bekle.')), 'Çok hızlı yorum yapıyorsun, birkaç saniye bekle.');
  assert.equal(friendly(new Error('Kendi kitabını puanlayamazsın')), 'Kendi kitabını puanlayamazsın');
  assert.equal(friendly(new Error('Puan vermek için kitabı okumaya başlamalısın')), 'Puan vermek için kitabı okumaya başlamalısın');
});
test('hiçbir yaygın teknik iletide ham SQL ifadesi kalmaz', () => {
  for (const raw of ['insert or update on table "x" violates foreign key constraint "y"', 'null value in column "title" of relation "books" violates not-null constraint', 'invalid input syntax for type uuid: "abc"', 'canceling statement due to statement timeout'])
    assert.doesNotMatch(friendly(new Error(raw)), /table|relation|constraint|syntax|statement/i);
});
