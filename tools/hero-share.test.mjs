import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeShareMessage, telegramShareHref } from '../guess/share.mjs';

const url = 'https://broodmother.ru/guess/?card=azalina';

test('daily share has eight spoiler-free variants and the URL is first', () => {
  const variants = new Set();
  for (let i=0; i<8; i++) {
    const {index,phrase,text}=makeShareMessage(url,-1,()=> (i+.5)/8);
    assert.equal(index,i);
    const [link,line,...extra]=text.split('\n');
    assert.equal(phrase,line);
    assert.ok(line.length>20);
    assert.match(line,/Азалин/);
    assert.equal(link,url);
    assert.deepEqual(extra,[]);
    variants.add(line);
  }
  assert.equal(variants.size,8);
});

test('opening the chooser again cannot immediately reuse the same variant', () => {
  for (let previous=0; previous<8; previous++) {
    const eligible=new Set();
    for(let i=0;i<7;i++) eligible.add(makeShareMessage(url,previous,()=> (i+.5)/7).index);
    assert.equal(eligible.size,7);
    assert.equal(eligible.has(previous),false);
  }
});

test('Telegram uses a chat picker, Discord has an app fallback, and VK stays on the web', async () => {
  const { readFile } = await import('node:fs/promises');
  const html = await readFile(new URL('../guess/index.html', import.meta.url), 'utf8');
  const targets = new Map(
    Array.from(html.matchAll(/<a\b[^>]*\bdata-share-platform="([^"]+)"[^>]*>/g), ([anchor, name]) =>
      [name, { href: anchor.match(/\bhref="([^"]+)"/)?.[1], target: anchor.match(/\btarget="([^"]+)"/)?.[1] }]
    )
  );
  assert.deepEqual([...targets], [
    ['Discord', { href: 'discord://-/channels/@me', target: undefined }]
  ]);
  const telegram=html.match(/<a id="share-telegram" href="([^"]+)"/)?.[1];
  assert.equal(new URL(telegram).hostname,'msg_url');
  assert.equal(new URL(telegram).searchParams.get('url'),url);
  const vk=html.match(/<a id="share-vk" href="([^"]+)"/)?.[1];
  assert.equal(new URL(vk).origin + new URL(vk).pathname,'https://vk.com/share.php');
  assert.equal(new URL(vk).searchParams.get('url'),url);
  assert.match(html, /id="share-native" disabled/);
  const links=html.slice(html.indexOf('class="share-platforms"'), html.indexOf('<label class="sr" for="share-copy"'));
  const order=[...links.matchAll(/>(Telegram|Discord|ВК|Меню отправки)</g)].map(([,label])=>label);
  assert.deepEqual(order,['Telegram','Discord','ВК','Меню отправки']);
});


test('Telegram gets a separate first URL and phrase with spaces preserved', () => {
  const phrase = 'Азалина & Дота: 4 героя? Да.';
  const link = telegramShareHref(url,phrase);
  const parsed = new URL(link);
  assert.equal(parsed.protocol,'tg:');
  assert.equal(parsed.hostname,'msg_url');
  assert.equal(parsed.searchParams.get('url'),url);
  assert.equal(parsed.searchParams.get('text'),phrase);
  assert.match(link,/%20/);
  assert.ok(!link.includes('+'));
});
