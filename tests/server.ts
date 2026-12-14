// Imitação local e mínima da API do Supabase sobre um PostgreSQL real. SOMENTE PARA TESTES.
import http from 'node:http';
import { spawn } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';

const env: Record<string, string> = {
  SUPABASE_URL: 'http://localhost:8787', SUPABASE_SERVICE_ROLE_KEY: 'service-test', CRON_SECRET: 'cron-test', VAPID_SUBJECT: 'mailto:t@example.com',
  VAPID_PUBLIC_KEY: process.env.VAPID_PUBLIC_KEY || '', VAPID_PRIVATE_KEY: process.env.VAPID_PRIVATE_KEY || '',
};
(globalThis as any).Deno = { env: { get: (k: string) => env[k] }, serve: () => {} };
export const pushed: any[] = [];
const realFetch = globalThis.fetch;
globalThis.fetch = (async (u: any, init: any) => {
  if (String(u).startsWith('https://push.test/')) {
    pushed.push({ url: String(u), headers: init.headers, body: Buffer.from(init.body).toString('base64') });
    return new Response('', { status: String(u).includes('gone') ? 410 : 201 });
  }
  return realFetch(u, init);
}) as any;

const lit = (v: any) => (v === null || v === undefined ? 'null' : `$q7x$${typeof v === 'object' ? (Array.isArray(v) ? '{' + v.join(',') + '}' : JSON.stringify(v)) : v}$q7x$`);
const ident = (s: string) => { if (!/^[a-z_][a-z0-9_]*$/.test(s)) throw new Error('nome inválido ' + s); return s; };

function sql(query: string, role: string, uid = ''): Promise<string> {
  return new Promise((resolve, reject) => {
    const p = spawn('psql', ['-h', '/tmp', '-p', '54329', '-U', 'postgres', '-d', 'pauta', '-qtA', '-v', 'ON_ERROR_STOP=1']);
    let out = '', err = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (err += d));
    p.on('close', (code) => (code ? reject(new Error(err.match(/ERROR:\s+(.*)/)?.[1] || err)) : resolve(out.slice(out.indexOf('\x01') + 1).trim())));
    p.stdin.end(`begin;\nset local role ${role};\nselect set_config('request.jwt.claim.sub', '${uid}', true);\n\\echo '\x01'\n${query};\ncommit;\n`);
  });
}

async function api(req: http.IncomingMessage, url: URL, body: any): Promise<[number, any]> {
  const p = url.pathname;
  const bearer = (req.headers.authorization || '').replace('Bearer ', '');
  const uid = bearer.startsWith('tok-') ? bearer.slice(4) : '';
  const role = req.headers.apikey === 'service-test' ? 'service_role' : uid ? 'authenticated' : 'anon';
  const session = (u: any) => ({ access_token: 'tok-' + u.id, refresh_token: u.id, expires_in: 3600, user: u });
  const user = async (where: string) => JSON.parse((await sql(`select row_to_json(x) from (select id, email from auth.users where ${where}) x`, 'postgres')) || 'null');

  if (p === '/auth/v1/signup') {
    if (await user(`email = ${lit(body.email)}`)) return [400, { msg: 'User already registered' }];
    await sql(`insert into auth.users(email, password) values (${lit(body.email)}, ${lit(body.password)})`, 'postgres');
    return [200, session(await user(`email = ${lit(body.email)}`))];
  }
  if (p === '/auth/v1/token') {
    const u = url.searchParams.get('grant_type') === 'password' ? await user(`email = ${lit(body.email)} and password = ${lit(body.password)}`) : await user(`id::text = ${lit(body.refresh_token)}`);
    return u ? [200, session(u)] : [400, { error_description: 'Invalid login credentials' }];
  }
  if (p === '/auth/v1/user') {
    const u = uid && (await user(`id::text = ${lit(uid)}`));
    if (!u) return [401, { msg: 'unauthorized' }];
    if (req.method === 'PUT') await sql(`update auth.users set password = ${lit(body.password)} where id = ${lit(uid)}`, 'postgres');
    return [200, u];
  }
  if (p === '/auth/v1/logout' || p === '/auth/v1/recover') return [204, null];

  let m = p.match(/^\/rest\/v1\/rpc\/(\w+)$/);
  if (m) {
    const fn = ident(m[1]);
    const args = Object.entries(body || {}).map(([k, v]) => `${ident(k)} => ${lit(v)}`).join(', ');
    const [ret] = (await sql(`select prorettype::regtype from pg_proc where proname = '${fn}' and pronamespace = 'public'::regnamespace`, 'postgres')).split('\n');
    if (ret === 'void') { await sql(`select public.${fn}(${args})`, role, uid); return [204, null]; }
    const rows = JSON.parse(await sql(`select coalesce(json_agg(r), '[]') from public.${fn}(${args}) r`, role, uid));
    return [200, ret === 'uuid' || ret === 'jsonb' ? rows[0] : rows];
  }
  m = p.match(/^\/rest\/v1\/(\w+)$/);
  if (m) {
    const t = ident(m[1]);
    const filters = [...url.searchParams].filter(([k]) => !['select', 'order', 'limit', 'offset', 'on_conflict'].includes(k))
      .map(([k, v]) => `${ident(k)}::text = ${lit(v.replace(/^eq\./, ''))}`);
    const where = filters.length ? 'where ' + filters.join(' and ') : '';
    const cols = Object.keys(body || {}).map(ident);
    if (req.method === 'GET') {
      const order = url.searchParams.get('order')?.split(',').map((o) => ident(o.split('.')[0]) + (o.endsWith('.desc') ? ' desc' : '')).join(',');
      return [200, JSON.parse(await sql(`select coalesce(json_agg(r), '[]') from (select * from public.${t} ${where} ${order ? 'order by ' + order : ''} limit ${Number(url.searchParams.get('limit') || 1000)} offset ${Number(url.searchParams.get('offset') || 0)}) r`, role, uid))];
    }
    if (req.method === 'POST') {
      const conflict = url.searchParams.get('on_conflict');
      const up = conflict ? `on conflict (${ident(conflict)}) do update set ${cols.map((c) => `${c} = excluded.${c}`).join(',')}` : '';
      const out = await sql(`with r as (insert into public.${t} (${cols}) select ${cols} from jsonb_populate_record(null::public.${t}, ${lit(body)}) ${up} returning *) select coalesce(json_agg(r), '[]') from r`, role, uid);
      return [201, JSON.parse(out)];
    }
    if (!filters.length) return [400, { message: 'filtro obrigatório' }];
    if (req.method === 'PATCH') await sql(`update public.${t} set (${cols}) = row(${cols.map((c) => 'x.' + c)}) from jsonb_populate_record(null::public.${t}, ${lit(body)}) x ${where.replace(/(\w+)::text/g, `public.${t}.$1::text`)}`, role, uid);
    if (req.method === 'DELETE') await sql(`delete from public.${t} ${where}`, role, uid);
    return [204, null];
  }
  return [404, { message: 'não encontrado' }];
}

const read = (req: http.IncomingMessage) => new Promise<string>((r) => { let s = ''; req.on('data', (d) => (s += d)); req.on('end', () => r(s)); });

export async function start() {
  const { handler } = await import('../supabase/functions/push/index.ts');
  const servers = [
    http.createServer(async (req, res) => {
      const url = new URL(req.url!, 'http://localhost:8787');
      const head = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'Content-Type': 'application/json' };
      if (req.method === 'OPTIONS') return void res.writeHead(204, head).end();
      try {
        const raw = await read(req);
        if (url.pathname === '/functions/v1/push') {
          const r = await handler(new Request(url, { method: 'POST', headers: req.headers as any, body: raw || '{}' }));
          return void res.writeHead(r.status, head).end(await r.text());
        }
        const [status, data] = await api(req, url, raw ? JSON.parse(raw) : null);
        res.writeHead(status, head).end(status === 204 ? undefined : JSON.stringify(data));
      } catch (e: any) {
        res.writeHead(400, head).end(JSON.stringify({ message: e.message }));
      }
    }),
    http.createServer((req, res) => {
      let path = new URL(req.url!, 'http://x').pathname;
      if (path === '/') path = '/index.html';
      if (path === '/config.js') return void res.writeHead(200, { 'Content-Type': 'text/javascript' }).end(`window.PAUTA_CONFIG={supabaseUrl:'http://localhost:8787',supabaseKey:'anon-test',vapidPublicKey:'${env.VAPID_PUBLIC_KEY}'}`);
      const file = join('dist', path);
      if (!existsSync(file)) return void res.writeHead(404).end();
      const type = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' }[extname(file)] || 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': type }).end(readFileSync(file));
    }),
  ];
  servers[0].listen(8787);
  servers[1].listen(8788);
  return () => servers.forEach((s) => s.close());
}
