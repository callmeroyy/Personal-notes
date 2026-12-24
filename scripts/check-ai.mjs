import assert from 'node:assert/strict';
import { onRequest } from '../functions/api/ai.js';
import { onRequest as onTranscribe } from '../functions/api/transcribe.js';

const call = (body, env={}) => onRequest({
  env,
  request:new Request('https://personal-notes.example/api/ai', {
    method:'POST', headers:{ 'Content-Type':'application/json', Origin:'https://personal-notes.example' },
    body:JSON.stringify(body)
  })
});

let response = await call({ task:'parse_transaction', payload:{} });
assert.equal(response.status,503);
assert.equal((await response.json()).code,'AI_NOT_CONFIGURED');

const parseEnv = { AI:{ run:async () => ({ response:{
  type:'keluar', date:'2026-11-04', title:'Beli bensin', category:'Transport', amount:50000,
  paymentMethod:'nontunai', walletId:'dana-1', tags:['motor'], missing:[], confidence:.96
} }) } };
response = await call({ task:'parse_transaction', payload:{
  text:'Kemarin beli bensin 50 ribu pakai DANA', today:'2026-11-05',
  categories:{ expense:['Makan','Transport','Lainnya'], income:['Gaji','Lainnya'] },
  wallets:[{ id:'dana-1', name:'DANA', kind:'wallet' }]
} }, parseEnv);
assert.equal(response.status,200);
assert.match(response.headers.get('Cache-Control'),/no-store/);
let result = (await response.json()).data;
assert.equal(result.amount,50000);
assert.equal(result.walletId,'dana-1');
assert.equal(result.category,'Transport');
assert.deepEqual(result.missing,[]);

let retryCount = 0;
const retryEnv = { AI:{ run:async (_model, options) => {
  retryCount += 1;
  if (options.response_format.type === 'json_schema') throw new Error("JSON Mode couldn't be met");
  return { response:'```json\n{"type":"keluar","date":"2026-11-05","title":"Makan siang","category":"Makan","amount":25000,"paymentMethod":"tunai","walletId":"","tags":[],"missing":[],"confidence":0.9}\n```' };
} } };
response = await call({ task:'parse_transaction', payload:{
  text:'Hari ini makan siang 25 ribu tunai', today:'2026-11-05',
  categories:{ expense:['Makan','Lainnya'], income:['Gaji','Lainnya'] }, wallets:[]
} }, retryEnv);
assert.equal(response.status,200);
assert.equal(retryCount,2);
assert.equal((await response.json()).data.amount,25000);

const noisyMissingEnv = { AI:{ run:async () => ({ response:{
  type:'keluar', date:'2026-11-05', title:'Beli makan', category:'Makan', amount:25000,
  paymentMethod:'tunai', walletId:'', tags:[], missing:['nominal','tanggal','dompet'], confidence:.9
} }) } };
response = await call({ task:'parse_transaction', payload:{
  text:'Hari ini beli makan 25000 tunai', today:'2026-11-05',
  categories:{ expense:['Makan','Lainnya'], income:['Gaji','Lainnya'] }, wallets:[]
} }, noisyMissingEnv);
assert.deepEqual((await response.json()).data.missing,[]);

let plainRetryCount = 0;
const plainRetryEnv = { AI:{ run:async (_model, options) => {
  plainRetryCount += 1;
  if (options.response_format) throw new Error('JSON mode unavailable');
  return { response:'{"type":"keluar","date":"2026-11-05","title":"Makan siang","category":"Makan","amount":25000,"paymentMethod":"tunai","walletId":"","tags":[],"missing":[],"confidence":0.9}' };
} } };
response = await call({ task:'parse_transaction', payload:{
  text:'Hari ini makan siang 25 ribu tunai', today:'2026-11-05',
  categories:{ expense:['Makan','Lainnya'], income:['Gaji','Lainnya'] }, wallets:[]
} }, plainRetryEnv);
assert.equal(response.status,200);
assert.equal(plainRetryCount,3);
assert.equal((await response.json()).data.category,'Makan');

const insightEnv = { AI:{ run:async () => ({ response:{ insights:[{
  kind:'warning', title:'Makan meningkat', detail:'Pengeluaran makan naik.', evidence:'Rp500.000 dibanding Rp300.000.',
  action:{ type:'create_budget', category:'Makan', amount:450000 }, confidence:.9
}] } }) } };
response = await call({ task:'financial_insight', payload:{
  periodDays:30, from:'2026-10-07', to:'2026-11-05', transactionCount:8, balance:1000000,
  current:{ income:2000000, expense:900000 }, previous:{ income:2000000, expense:700000 },
  byCategory:[{ category:'Makan', amount:500000 }], budgets:[],
  largestExpenses:[{ date:'2026-11-01', category:'Makan', amount:150000 }], categories:['Makan','Lainnya']
} }, insightEnv);
assert.equal(response.status,200);
result = (await response.json()).data;
assert.equal(result.insights.length,1);
assert.equal(result.insights[0].action.type,'create_budget');

const chatEnv = { AI:{ run:async () => ({ response:{
  reply:'Total pengeluaranmu dalam 30 hari terakhir adalah Rp900.000 dengan pengeluaran terbesar di kategori Makan.\n\n| Kategori | Nominal |\n| :--- | ---: |\n| Makan | Rp500.000 |',
  followUpSuggestions:['Kategori apa yang paling banyak?','Berapa sisa saldo saya?']
} }) } };
response = await call({ task:'financial_chat', payload:{
  message:'Berapa total pengeluaranku?',
  history:[],
  financialContext:{
    today:'2026-11-05', balance:1000000,
    summary30d:{ income:2000000, expense:900000, net:1100000 },
    topCategories:[{ category:'Makan', amount:500000 }]
  }
} }, chatEnv);
assert.equal(response.status,200);
result = (await response.json()).data;
assert.match(result.reply, /Rp900\.000/);
assert.match(result.reply, /\n\| Kategori \| Nominal \|\n\| :--- \| ---: \|/, 'Tabel Markdown di reply /api/ai harus mempertahankan baris baru');
assert.equal(result.followUpSuggestions.length, 2);

// Gemini gagal sekali lalu berhasil: chat tidak boleh 502.
const fetchAsli = globalThis.fetch;
let panggilanGemini = 0;
globalThis.fetch = async () => ++panggilanGemini === 1
  ? new Response('{"error":{"message":"sibuk"}}', { status:503 })
  : new Response(JSON.stringify({ candidates:[{ content:{ parts:[{ text:'{"reply":"ok","followUpSuggestions":[]}' }] } }] }));
response = await call({ task:'financial_chat', payload:{ message:'halo' } }, { GEMINI_API_KEY:'x' });
globalThis.fetch = fetchAsli;
assert.equal(response.status,200);
assert.equal(panggilanGemini,2);

// Draf belum disimpan dan jam sampai ke model; jam dari model divalidasi.
let promptDraf = '';
globalThis.fetch = async (_url, options) => {
  promptDraf = JSON.parse(options.body).contents[0].parts[0].text;
  return new Response(JSON.stringify({ candidates:[{ content:{ parts:[{ text:JSON.stringify({
    reply:'ok',
    draftTransactions:[{ type:'keluar', title:'Kopi', amount:15000, time:'19:30' }, { type:'keluar', title:'Teh', amount:5000, time:'25:99' }],
    updateActions:[{ targetId:'draf-1', title:'Kopi', newTime:'08:15' }, { targetId:'draf-1', title:'Kopi', newTime:'none' }, { targetId:'draf-1', title:'Kopi', newTime:'sore' }]
  }) }] } }] }));
};
response = await call({ task:'financial_chat', payload:{ message:'ubah jamnya', financialContext:{ now:'20:05', pendingDrafts:[{ id:'draf-1', title:'Kopi', amount:15000, time:'19:30' }] } } }, { GEMINI_API_KEY:'x' });
globalThis.fetch = fetchAsli;
result = (await response.json()).data;
assert.match(promptDraf, /"pendingDrafts":\[\{"id":"draf-1"[^\]]*"time":"19:30"/);
assert.deepEqual(result.draftTransactions.map(t => t.time), ['19:30', '']);
assert.deepEqual(result.updateActions.map(u => u.newTime), ['08:15', 'none', null]);

response = await call({ task:'unknown', payload:{} }, parseEnv);
assert.equal(response.status,400);

const transcribeCall = (audio, env={}, headers={}) => onTranscribe({
  env,
  request:new Request('https://personal-notes.example/api/transcribe', {
    method:'POST',
    headers:{ 'Content-Type':'audio/wav', Origin:'https://personal-notes.example', ...headers },
    body:audio
  })
});

response = await transcribeCall(new Uint8Array(1024));
assert.equal(response.status,503);
assert.equal((await response.json()).code,'AI_NOT_CONFIGURED');

let transcribeModel = '';
const transcribeEnv = { AI:{ run:async (model, options) => {
  transcribeModel = model;
  assert.equal(options.language,'id');
  assert.ok(options.audio.length > 1000);
  return { text:'beli makan dua puluh ribu tunai' };
} } };
response = await transcribeCall(new Uint8Array(1024), transcribeEnv);
assert.equal(response.status,200);
assert.equal(transcribeModel,'@cf/openai/whisper-large-v3-turbo');
assert.equal((await response.json()).data.text,'beli makan dua puluh ribu tunai');

response = await transcribeCall(new Uint8Array(1024), transcribeEnv, { Origin:'https://example.org' });
assert.equal(response.status,403);

console.log('OK: endpoint AI, transkripsi suara, validasi, no-store, Smart Input, dan Insight valid.');
