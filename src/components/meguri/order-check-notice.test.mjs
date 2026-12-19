// 订单核对提示 (2026-12-18): what /miguri shows for unverified Music wins, from the state the extension reports.
import test from 'node:test';
import assert from 'node:assert/strict';
import { miguriMessages } from '../../i18n/miguri.ts';

const listeners = [], posted = [];
globalThis.window = {
  location: { origin: 'https://46log.com' },
  addEventListener: (type, fn) => { if (type === 'message') listeners.push(fn); },
  removeEventListener: () => {},
  postMessage: (message) => posted.push(message),
};
const { orderCheckNotice, openMiguriExtensionOptions, subscribeMiguriExtension } = await import('./miguri-extension.ts');
const last = (state) => ({ state, orders: 19, pages: 2, at: '2026-12-18T10:00:00.000Z' });

test('the notice follows the reported order-check state', () => {
  assert.equal(orderCheckNotice(null), 'legacy'); // no extension, or one without order-check-v1
  assert.equal(orderCheckNotice({ enabled: false, last: null }), 'off');
  assert.equal(orderCheckNotice({ enabled: false, last: last('checked') }), 'off'); // switched off again
  assert.equal(orderCheckNotice({ enabled: true, last: null }), 'pending');
  assert.equal(orderCheckNotice({ enabled: true, last: last('disabled') }), 'pending'); // enabled after the last sync
  assert.equal(orderCheckNotice({ enabled: true, last: last('checked') }), 'left');
});

test('only a well-formed ORDER_CHECK from the extension reaches the page', () => {
  const events = [];
  subscribeMiguriExtension((event) => events.push(event));
  const send = (data, extra = {}) => listeners.at(-1)({ source: globalThis.window, origin: 'https://46log.com', data, ...extra });
  const message = (orderCheck) => ({ source: '46log-miguri-extension', type: 'ORDER_CHECK', orderCheck });
  send(message({ enabled: true, last: { ...last('checked'), html: '<p>x</p>' } }));
  send(message({ enabled: 'yes' }));
  send(message({ enabled: false, last: { state: 'other' } }));
  send(message({ enabled: true, last: last('checked') }), { origin: 'https://evil.invalid' });
  send({ ...message({ enabled: true, last: null }), source: 'someone-else' });
  assert.deepEqual(events, [
    { type: 'ORDER_CHECK', orderCheck: { enabled: true, last: last('checked') } },
    { type: 'ORDER_CHECK', orderCheck: { enabled: false, last: null } },
  ]);
  openMiguriExtensionOptions();
  assert.deepEqual(posted.at(-1), { source: '46log-miguri-page', type: 'OPEN_OPTIONS' });
});

test('every language has the notice copy with its placeholders', () => {
  for (const [lang, text] of Object.entries(miguriMessages)) {
    assert.match(text.orderCheckTitle, /\{n\}/, lang);
    assert.match(text.orderCheckLeft, /\{n\}.*\{orders\}|\{orders\}.*\{n\}/, lang);
    for (const key of ['orderCheckExcluded', 'orderCheckOff', 'orderCheckOffBody', 'orderCheckOpen', 'orderCheckPending']) assert.ok(text[key], `${lang} ${key}`);
  }
});
