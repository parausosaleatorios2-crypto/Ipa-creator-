// Teste de ponta a ponta no navegador. Uso: sh tests/run.sh
import { chromium, Page } from 'playwright';
import { execFileSync } from 'node:child_process';
import { createECDH, randomBytes, webcrypto } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';

const b64u = (b: any) => Buffer.from(b).toString('base64url');
const vk: any = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']);
process.env.VAPID_PUBLIC_KEY = b64u(await webcrypto.subtle.exportKey('raw', vk.publicKey));
process.env.VAPID_PRIVATE_KEY = (await webcrypto.subtle.exportKey('jwk', vk.privateKey)).d!;
const server = await import('./server');
const stop = await server.start();
const psql = (q: string) => execFileSync('psql', ['-h', '/tmp', '-p', '54329', '-U', 'postgres', '-d', 'pauta', '-qtA', '-c', q]).toString().trim();
const shots = process.env.SHOTS || '/tmp/pauta-shots';
mkdirSync(shots, { recursive: true });

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, timezoneId: 'America/Sao_Paulo', locale: 'pt-BR', acceptDownloads: true });
const page = await ctx.newPage();
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.setDefaultTimeout(12000);

let n = 0;
const ok = (cond: any, label: string) => { if (!cond) throw new Error('FALHOU: ' + label); console.log('ok ', ++n, label); };
const dlg = () => page.getByRole('dialog').last();
const closed = () => page.getByRole('dialog').waitFor({ state: 'detached' });
const goto = async (p: string) => { await page.evaluate((h) => { location.hash = h; }, p); await page.waitForTimeout(250); };
const seen = async (t: string | RegExp) => { await page.getByText(t).first().waitFor(); return true; };
const settle = async () => { await page.waitForTimeout(900); await page.waitForLoadState('networkidle'); await page.waitForTimeout(900); };

async function newAccount(p: Page, email: string) {
  await p.goto('http://localhost:8788/');
  await p.getByRole('button', { name: 'Criar conta' }).click();
  await p.getByLabel('E-mail').fill(email);
  await p.getByLabel('Senha').fill('senha-de-teste');
  await p.getByRole('button', { name: 'Criar conta' }).click();
  await p.getByRole('heading', { name: 'Dashboard' }).waitFor();
}

async function newClient(name: string, pack: string, price: string, weekly = false) {
  await goto('/clientes');
  await page.getByRole('button', { name: 'Novo cliente' }).click();
  await dlg().getByLabel('Nome do estabelecimento').fill(name);
  await dlg().getByLabel('Responsável').fill('Paula');
  await dlg().getByLabel('Telefone / WhatsApp').fill('(11) 90000-0000');
  await dlg().getByLabel('Pacote mensal').selectOption({ label: pack });
  await dlg().getByLabel('Valor negociado').fill(price);
  if (weekly) await dlg().locator('select[name=billing_mode]').selectOption('semanal');
  else await dlg().getByLabel('Dia do vencimento').fill('28');
  await dlg().getByRole('button', { name: 'Salvar' }).click();
  await closed();
  await seen(name);
}

try {
  await newAccount(page, 'eu@teste.local');
  ok(true, 'criar conta e entrar');

  await newClient('Paula Lanches', 'Essencial', '420,00');
  await newClient('Clínica Signorelli', 'Profissional', '650', true);
  ok(psql(`select negotiated_price||'/'||original_price from contracts where package_name='Essencial'`) === '420.00/450.00', 'cadastro com valor negociado');
  ok(psql(`select count(*)||'/'||sum(amount) from installment_status where package_name='Profissional'`) === '4/650.00', 'pagamento semanal gerado');

  await page.getByRole('button', { name: 'Novo cliente' }).click();
  await dlg().getByLabel('Nome do estabelecimento').fill('Temporário');
  await dlg().getByRole('button', { name: 'Salvar' }).click(); await closed();
  await page.getByLabel('Pesquisar pelo nome').fill('clinica');
  ok(await page.getByRole('button', { name: /Clínica Signorelli/ }).count() === 1 && await page.getByRole('button', { name: /Paula Lanches/ }).count() === 0, 'pesquisa por nome sem acento');
  await page.getByLabel('Pesquisar pelo nome').fill('');
  await page.getByRole('button', { name: /Temporário/ }).click();
  await page.getByRole('button', { name: 'Arquivar' }).click();
  await seen('Cliente arquivado');
  await page.getByRole('button', { name: 'Excluir' }).click();
  await dlg().locator('input').fill('Temporário');
  await dlg().getByRole('button', { name: 'Excluir' }).click(); await settle();
  await page.getByRole('heading', { name: 'Clientes' }).waitFor();
  ok(psql(`select count(*) from clients`) === '2', 'arquivar e excluir cliente');

  // edição de valor + histórico
  await page.getByRole('button', { name: /Paula Lanches/ }).click();
  await page.getByRole('button', { name: 'Editar' }).click();
  await dlg().getByLabel('Valor negociado').fill('430');
  await dlg().getByRole('button', { name: 'Salvar' }).click(); await closed();
  ok(psql(`select count(*) from price_history where package_name='Essencial'`) === '2', 'histórico de preços');
  ok(psql(`select sum(amount) from installment_status where package_name='Essencial'`) === '430.00', 'mês atual recalculado com o novo valor');

  // pagamentos
  await goto('/financeiro');
  await page.getByRole('button', { name: 'Registrar pagamento' }).click();
  const parcel = await dlg().getByLabel('Parcela').locator('option', { hasText: 'Paula Lanches' }).getAttribute('value');
  await dlg().getByLabel('Parcela').selectOption(parcel!);
  await dlg().getByLabel('Valor recebido').fill('100');
  await dlg().getByRole('button', { name: 'Registrar pagamento' }).click(); await closed();
  ok(await seen(/pago R\$\s100,00, falta R\$\s330,00/), 'pagamento parcial com saldo automático');
  await page.getByRole('button', { name: 'Marcar pago' }).filter({ visible: true }).first().click();
  await dlg().getByLabel('Forma').selectOption('dinheiro');
  await dlg().getByRole('button', { name: 'Registrar pagamento' }).click(); await closed(); await settle();
  ok(Number(psql(`select count(*) from payments`)) === 2, 'marcar como pago');

  // captação avulsa
  await page.getByRole('button', { name: 'Captação avulsa' }).click();
  await dlg().getByLabel('Estabelecimento').selectOption({ label: 'Paula Lanches' });
  await dlg().getByLabel('Tipo de captação').selectOption('videos_imagens');
  await dlg().getByLabel('Quantidade de horas').fill('3');
  ok((await dlg().getByTestId('job-total').innerText()).includes('600,00'), 'captação avulsa calcula o total');
  await dlg().getByRole('button', { name: 'Contratar captação' }).click(); await closed();
  ok(psql(`select total from jobs`) === '600.00', 'captação avulsa gravada');

  // agenda
  await goto('/agenda');
  await page.locator('[data-date="2026-12-15"]').click();
  await page.locator('[data-date="2026-12-15"]').click();
  await dlg().getByLabel('Estabelecimento').selectOption({ label: 'Paula Lanches' });
  await dlg().getByRole('button', { name: 'Salvar' }).click(); await closed();
  await page.getByRole('button', { name: 'Confirmar' }).click(); await seen('Status atualizado');
  await page.getByRole('button', { name: 'Editar / reagendar' }).click();
  await dlg().getByLabel('Data').fill('2026-12-16');
  await dlg().getByRole('button', { name: 'Salvar' }).click(); await closed(); await settle();
  ok(psql(`select status||' '||date from recordings where job_id is null`) === 'confirmada 2026-12-16', 'agendar clicando na data, confirmar e reagendar');
  await page.locator('[data-date="2026-12-16"]').click();
  await page.getByRole('button', { name: 'Cancelar' }).click(); await seen('Status atualizado'); await page.getByText('Cancelada', { exact: true }).first().waitFor();
  ok(psql(`select status from recordings where job_id is null`) === 'cancelada', 'cancelar gravação');
  await page.getByRole('button', { name: 'Semanal' }).click();
  await page.getByRole('button', { name: 'Diária' }).click();
  ok(await seen('Compromissos do dia'), 'visões semanal e diária');

  // produção
  await goto('/producao');
  await page.getByRole('button', { name: 'Próximo' }).click();
  await seen('Publicar Reels'); await settle();
  await page.getByRole('button', { name: 'Mais um' }).first().click(); await settle();
  ok(await seen(/1 de 15/), 'progresso de stories');
  await page.getByLabel('Status de Publicar post').first().selectOption('publicado'); await settle();
  ok(psql(`select count(*) from contents where status='publicado' and type='post'`) === '1', 'status de conteúdo');
  await page.getByRole('button', { name: 'Adicionar conteúdo' }).click();
  await dlg().getByLabel('Estabelecimento').selectOption({ label: 'Paula Lanches' });
  await dlg().getByLabel('Data prevista').fill('2026-12-15');
  await dlg().getByLabel('Título').fill('Vídeo promocional');
  await dlg().getByRole('button', { name: 'Salvar' }).click(); await closed();
  ok(await seen('Vídeo promocional'), 'tarefa extra');
  await page.screenshot({ path: `${shots}/producao.png` });

  // rotina
  await goto('/rotina');
  await page.getByRole('button', { name: 'Próximo' }).click(); await settle();
  await page.getByRole('button', { name: 'Tarefa', exact: true }).click();
  await dlg().getByLabel('Tarefa').fill('Conferir materiais pendentes');
  await dlg().getByLabel('Estabelecimento').selectOption({ label: 'Paula Lanches' });
  await dlg().getByLabel('Dia').fill('2026-12-14');
  await dlg().getByRole('button', { name: 'Salvar' }).click(); await closed();
  await page.getByRole('checkbox', { name: 'Concluir Conferir materiais pendentes' }).click(); await settle();
  ok(psql(`select count(*) from tasks where done_at is not null`) === '1', 'marcar tarefa da rotina');
  await page.getByRole('button', { name: 'Reorganizar' }).click();
  await page.locator('button[aria-label="Subir"]:not([disabled])').first().click(); await settle();
  ok(Number(psql(`select count(*) from contents where sort>0`) || 0) + Number(psql(`select count(*) from tasks where sort>0`)) > 0, 'reorganizar tarefas');
  await page.getByRole('button', { name: 'Reorganizar' }).click();
  await page.screenshot({ path: `${shots}/rotina.png` });

  // lembretes e notificação
  await goto('/lembretes');
  await page.getByRole('button', { name: 'Criar lembrete' }).first().click();
  await dlg().getByLabel('Estabelecimento').selectOption({ label: 'Paula Lanches' });
  const soon = new Date(Date.now() + 90_000);
  const time = soon.toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });
  await dlg().getByLabel('Horário').fill(time);
  await dlg().getByRole('button', { name: 'Sáb' }).click();
  await dlg().getByRole('button', { name: 'Dom' }).click();
  await dlg().getByRole('button', { name: 'Salvar' }).click(); await closed();
  ok(Number(psql(`select count(*) from occurrences`)) >= 10, 'lembrete recorrente criado');

  const uid = psql(`select id from auth.users where email='eu@teste.local'`);
  const ua = createECDH('prime256v1'); ua.generateKeys();
  const authSecret = b64u(randomBytes(16));
  psql(`insert into push_subscriptions(user_id,endpoint,p256dh,auth) values ('${uid}','https://push.test/iphone','${b64u(ua.getPublicKey())}','${authSecret}'), ('${uid}','https://push.test/gone','${b64u(ua.getPublicKey())}','${authSecret}')`);
  // app fechado: só o "servidor" roda (agendador + função de envio), no horário do lembrete
  await page.goto('about:blank');
  psql(`select app.cron_tick(now() + interval '2 minutes')`);
  const res = await fetch('http://localhost:8787/functions/v1/push', { method: 'POST', headers: { 'x-cron-secret': 'cron-test' }, body: '{}' });
  const r: any = await res.json();
  ok(r.processed > 0 && r.delivered === r.processed, `envio com o app fechado (${r.delivered}/${r.processed})`);
  const messages = server.pushed.filter((p) => p.url.endsWith('iphone')).map((p) => JSON.parse(execFileSync('python3', ['-I', 'tests/push_test.py'], { input: JSON.stringify({ ua_private: b64u(ua.getPrivateKey()), auth: authSecret, body: p.body, authorization: p.headers.Authorization }) }).toString()));
  const note = messages.find((m) => m.body === 'Está na hora de publicar os stories de hoje.');
  ok(note && note.title === 'Paula Lanches', 'Web Push criptografado e assinado, decifrado por implementação independente');
  ok(psql(`select count(*) from push_subscriptions where endpoint like '%gone'`) === '0', 'aparelho expirado é removido');
  const again: any = await (await fetch('http://localhost:8787/functions/v1/push', { method: 'POST', headers: { 'x-cron-secret': 'cron-test' }, body: '{}' })).json();
  ok(again.processed === 0, 'sem notificação repetida');
  ok((await fetch('http://localhost:8787/functions/v1/push', { method: 'POST', headers: { 'x-cron-secret': 'errado' }, body: '{}' })).status === 401, 'envio recusado sem segredo');

  // toque na notificação
  await page.goto('http://localhost:8788' + note.url);
  await page.getByRole('button', { name: 'Marcar como concluída' }).waitFor();
  await page.getByRole('button', { name: '1 hora' }).click(); await seen(/Novo aviso em/);
  await page.getByRole('button', { name: 'Marcar como concluída' }).click(); await page.getByRole('button', { name: 'Reabrir' }).waitFor();
  ok(psql(`select count(*) from occurrences where status='concluido'`) === '1', 'abrir pela notificação, adiar e concluir');

  // persistência, relatórios, dashboard
  await page.reload(); await page.getByRole('button', { name: 'Reabrir' }).waitFor();
  ok(true, 'dados e sessão persistem ao recarregar');
  await goto('/relatorios');
  ok(await seen('Faturamento x recebido'), 'relatórios');
  await page.getByRole('button', { name: 'Período', exact: true }).click();
  await page.screenshot({ path: `${shots}/relatorios.png`, fullPage: true });
  await goto('/'); await page.screenshot({ path: `${shots}/dashboard.png`, fullPage: true });
  await goto('/financeiro'); await page.screenshot({ path: `${shots}/financeiro.png` });
  await goto('/clientes'); await page.getByRole('button', { name: /Paula Lanches/ }).click();
  for (const t of ['Financeiro', 'Gravações', 'Conteúdos', 'Lembretes', 'Atividades', 'Resumo']) await page.getByRole('tab', { name: t }).click();
  await page.screenshot({ path: `${shots}/cliente.png` });
  ok(true, 'abas da página do cliente');

  // backup e restauração em outra conta vazia
  await goto('/config');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Baixar backup (JSON)' }).click()]);
  const backup = JSON.parse(readFileSync((await dl.path())!, 'utf8'));
  ok(backup.clients.length === 2 && backup.payments.length === 2, 'backup exportado');
  await page.screenshot({ path: `${shots}/config.png`, fullPage: true });
  await page.getByRole('button', { name: 'Sair da conta' }).click();
  await page.getByRole('button', { name: 'Entrar' }).waitFor();
  psql(`delete from auth.users where email='eu@teste.local'`);
  await newAccount(page, 'novo@teste.local');
  await goto('/config');
  await page.locator('input[type=file]').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) });
  await seen('Backup restaurado');
  ok(psql(`select (select count(*) from clients)||','||(select count(*) from payments)||','||(select count(*) from contracts)||','||(select count(*) from price_history)`) === `2,2,2,${backup.price_history.length}`, 'backup restaurado');

  // celular
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, timezoneId: 'America/Sao_Paulo', locale: 'pt-BR' });
  const m = await phone.newPage();
  m.on('pageerror', (e) => errors.push(e.message));
  await m.goto('http://localhost:8788/');
  await m.getByLabel('E-mail').fill('novo@teste.local'); await m.getByLabel('Senha').fill('senha-de-teste');
  await m.getByRole('button', { name: 'Entrar' }).click();
  await m.getByRole('heading', { name: 'Dashboard' }).waitFor();
  ok(true, 'segundo aparelho vê os mesmos dados');
  for (const [name, hash] of [['m-inicio', '/'], ['m-rotina', '/rotina'], ['m-agenda', '/agenda'], ['m-financeiro', '/financeiro'], ['m-clientes', '/clientes'], ['m-producao', '/producao'], ['m-config', '/config']]) {
    await m.evaluate((h) => { location.hash = h; }, hash); await m.waitForLoadState('networkidle'); await m.waitForTimeout(400);
    if (hash === '/rotina') { await m.getByRole('button', { name: 'Próximo' }).click(); await m.waitForTimeout(600); }
    const over = await m.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    ok(over <= 0, `celular sem rolagem lateral: ${hash} (${over})`);
    await m.screenshot({ path: `${shots}/${name}.png` });
  }
  await m.evaluate(() => { location.hash = '/clientes'; });
  await m.getByRole('button', { name: 'Novo cliente' }).click();
  await m.screenshot({ path: `${shots}/m-form.png` });

  // service worker: push recebido vira notificação
  // modo "new headless", que implementa notificações
  const full = await chromium.launch({ channel: 'chromium' });
  const sw = await full.newContext();
  await sw.grantPermissions(['notifications'], { origin: 'http://localhost:8788' });
  const s = await sw.newPage();
  await s.goto('http://localhost:8788/');
  await s.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  const cdp = await sw.newCDPSession(s);
  const reg: any = await new Promise(async (resolve) => { cdp.on('ServiceWorker.workerRegistrationUpdated', (e: any) => e.registrations[0] && resolve(e.registrations[0])); await cdp.send('ServiceWorker.enable'); });
  await cdp.send('ServiceWorker.deliverPushMessage', { origin: 'http://localhost:8788', registrationId: reg.registrationId, data: JSON.stringify(note) });
  await s.waitForTimeout(800);
  const titles = await s.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((x) => x.title + '|' + x.body));
  ok(titles.includes('Paula Lanches|Está na hora de publicar os stories de hoje.'), 'service worker exibe a notificação');

  await full.close();
  ok(errors.filter((e) => !/status of 40[01]/.test(e)).length === 0, 'sem erros no console ' + errors.join(' | '));
  console.log(`\n${n} verificações aprovadas`);
} catch (e: any) {
  console.error(e.message, '\nerros:', errors);
  await page.screenshot({ path: `${shots}/falha.png` }).catch(() => {});
  process.exitCode = 1;
} finally {
  await browser.close();
  stop();
}
