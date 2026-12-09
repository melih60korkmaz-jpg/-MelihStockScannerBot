import test from 'node:test';
import assert from 'node:assert/strict';
import { t } from '../src/lib/i18n.ts';
test('t() anahtarı Türkçe metne çevirir', () => { assert.equal(t('tab.write'), 'Yaz'); });
