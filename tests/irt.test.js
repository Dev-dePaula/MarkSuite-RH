// Testes do cálculo de IRT, INSS e folha. Correr: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

// Extrai o "core" (sem DOM) do index.html: do início do 1.º <script> até ao fecho da factory.
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8').split(/\r?\n/);
const start = html.findIndex(l => l.startsWith('(function (root, factory)'));
const ret = html.findIndex((l, i) => i > start && l.trim() === 'return Core;');
const src = html.slice(start, ret + 2).join('\n'); // inclui "});"
const mod = { exports: {} };
new Function('module', src + '\n')(mod);
const Core = mod.exports;

const T = Core.irtTable2026();
const irt = (b) => Core.irt(b, T);
const D = () => ({ params: { inssEmployee: 3, inssEmployer: 8, hr: {}, irtTables: Core.defaultIrtTables() } });

test('tabela tem 11 escalões e termina em aberto', () => {
  assert.equal(T.length, 11);
  assert.equal(T[10].upTo, null);
});

test('isento até 150.000 Kz (inclusive)', () => {
  assert.equal(irt(0), 0);
  assert.equal(irt(100000), 0);
  assert.equal(irt(150000), 0);
});

// [matéria colectável, IRT esperado] = parcela fixa + (MC - limite inferior) x taxa.
// Valores calculados à mão a partir da tabela do código (Anexo I, Lei 14/25); conferir a tabela no diploma.
const cases = [
  [150001, 12500.16],
  [200000, 12500 + 50000 * 0.16],
  [250000, 31250 + 50000 * 0.18],
  [300000, 31250 + 100000 * 0.18],
  [400000, 49250 + 100000 * 0.19],
  [500000, 49250 + 200000 * 0.19],
  [750000, 87250 + 250000 * 0.20],
  [1000000, 87250 + 500000 * 0.20],
  [1250000, 187250 + 250000 * 0.21],
  [1750000, 292250 + 250000 * 0.22],
  [2250000, 402250 + 250000 * 0.23],
  [4000000, 517250 + 1500000 * 0.24],
  [7500000, 1117250 + 2500000 * 0.245],
  [12000000, 2342250 + 2000000 * 0.25],
];
for (const [mc, esperado] of cases) {
  test(`IRT de ${mc} Kz = ${esperado}`, () => assert.equal(irt(mc), Core.round2(esperado)));
}

test('IRT nunca decresce quando a matéria colectável aumenta', () => {
  let prev = 0;
  for (let b = 0; b <= 12000000; b += 5000) {
    const v = irt(b);
    assert.ok(v >= prev, `desce em ${b}: ${v} < ${prev}`);
    prev = v;
  }
});

test('Fronteiras entre escalões: salto máximo documentado', () => {
  // A tabela tem degraus; este teste regista-os para que uma alteração seja notada.
  const jumps = T.slice(0, -1).map(b => Core.round2(irt(b.upTo + 1) - irt(b.upTo)));
  console.log('Saltos de IRT em cada fronteira:', jumps.join(', '));
  jumps.forEach(j => assert.ok(j >= 0));
});

test('INSS: alimentação e transporte até 30.000 Kz não entram na base', () => {
  const r = Core.calcSpec(D(), { base: 300000, allowances: { meal: 30000, transport: 30000 } }, '2026-06', { factor: 1 });
  assert.equal(r.inssBase, 300000);
  assert.equal(r.inssEmp, 9000);
  assert.equal(r.inssEr, 24000);
});

test('INSS: só o excedente acima do limite incide', () => {
  const r = Core.calcSpec(D(), { base: 300000, allowances: { meal: 50000 } }, '2026-06', { factor: 1 });
  assert.equal(r.inssBase, 320000);
  assert.equal(r.exAllow, 30000);
});

test('INSS: outras rubricas (renda de casa) incidem na totalidade', () => {
  const r = Core.calcSpec(D(), { base: 300000, allowances: { housing: 40000 } }, '2026-06', { factor: 1 });
  assert.equal(r.inssBase, 340000);
});

test('Exemplo do PDF: base 300.000 + alimentação 30.000 + transporte 30.000', () => {
  const r = Core.calcSpec(D(), { base: 300000, allowances: { meal: 30000, transport: 30000 } }, '2026-06', { factor: 1 });
  assert.equal(r.gross, 360000);
  assert.equal(r.inssEmp, 9000);
  assert.equal(r.irtBase, 300000 - 9000);             // bruto - isenções(60k) - INSS
  assert.equal(r.irt, irt(291000));
  assert.equal(r.net, Core.round2(360000 - 9000 - r.irt));
  assert.equal(r.cost, 360000 + 24000);                // custo directo = bruto + INSS patronal
});

test('Horas extra: 30 h a +50% e acima a +75%', () => {
  const d = D(), h = 300000 * 12 / (52 * 44);
  const r = Core.calcSpec(d, { base: 300000 }, '2026-06', { ot: 40 });
  assert.equal(r.overtime, Core.round2(h * (30 * 1.5 + 10 * 1.75)));
});

test('Salário abaixo do mínimo gera aviso', () => {
  const r = Core.calcSpec(D(), { base: 80000 }, '2026-06', {});
  assert.ok(r.warnings.some(w => /mínimo/.test(w)));
});

test('Tabelas versionadas: usa a vigente no mês', () => {
  const d = D();
  d.params.irtTables.push({ id: 'x', label: 'Hipotética 2027', from: '2027-01-01', exempt: 0, table: [{ upTo: null, rate: 10, fixed: 0, excessOf: 0 }] });
  assert.equal(Core.irtTableFor(d, '2026-12').label, 'Lei n.º 14/25 (OGE 2026), Grupo A');
  assert.equal(Core.irtTableFor(d, '2027-01').label, 'Hipotética 2027');
});

test('Folha de ponto: uma linha por dia, estados e totais', () => {
  const d = D();
  d.employees = [{ id: 'e1', name: 'Teste', admission: '2026-01-01' }];
  d.attendance = [{ id: 'a1', empId: 'e1', date: '2026-06-02', in: '08:00', out: '18:00', worked: 9, late: 0, ot: 1, ot75: 0, kind: 'util' }];
  d.leaves = [{ empId: 'e1', type: 'doenca', start: '2026-06-03', end: '2026-06-03' }];
  d.vacations = [{ empId: 'e1', status: 'aprovada', start: '2026-06-04', end: '2026-06-04' }];
  const ts = Core.timesheet(d, 'e1', '2026-06');
  assert.equal(ts.rows.length, 30);
  assert.equal(ts.totals.days, 1);
  assert.equal(ts.totals.worked, 9);
  assert.equal(ts.totals.ot, 1);
  const by = (iso) => ts.rows.find(r => r.date === iso);
  assert.equal(by('2026-06-03').note, 'Doença');
  assert.equal(by('2026-06-04').note, 'Férias');
  assert.equal(by('2026-06-06').note, 'Descanso');
  assert.equal(by('2026-06-05').note, 'Sem registo');
});

function dPonto() {
  const d = D();
  d.employees = [{ id: 'e1', name: 'Ana', admission: '2026-01-01', punchCode: '1001', punchPin: '1234' }];
  d.attendance = []; d.leaves = []; d.vacations = []; d.accounts = d.accounts || []; d.audit = [];
  return d;
}
const ctx = { user: 'teste', role: 'admin' };
const punch = (d, o) => Core.punchClock(d, ctx, Object.assign({ code: '1001', pin: '1234', date: '2026-06-02', time: '08:00', nowMs: 1 }, o));

test('Ponto: entrada, saída e criação automática da presença', () => {
  const d = dPonto();
  assert.equal(punch(d, { time: '08:00' }).type, 'entrada');
  assert.equal(d.attendance.length, 0);
  assert.equal(punch(d, { time: '18:00' }).type, 'saída');
  assert.equal(d.attendance.length, 1);
  const a = d.attendance[0];
  assert.equal(a.in, '08:00'); assert.equal(a.out, '18:00');
  assert.equal(a.worked, 9); assert.equal(a.ot, 1); assert.equal(a.auto, true);
});

test('Ponto: nova marcação recalcula o registo sem duplicar', () => {
  const d = dPonto();
  punch(d, { time: '08:00' }); punch(d, { time: '12:00' }); punch(d, { time: '13:00' }); punch(d, { time: '17:00' });
  assert.equal(d.attendance.length, 1);
  assert.equal(d.attendance[0].out, '17:00');
});

test('Ponto: PIN errado e código desconhecido são recusados com a mesma mensagem', () => {
  const d = dPonto();
  assert.throws(() => punch(d, { pin: '0000' }), /inválido/);
  assert.throws(() => punch(d, { code: '9999' }), /inválido/);
  assert.equal(d.punches.length, 0);
});

test('Ponto: bloqueia o código após 5 tentativas falhadas', () => {
  const d = dPonto();
  for (let i = 0; i < 5; i++) assert.throws(() => punch(d, { pin: '0000', nowMs: 1000 }), /inválido/);
  assert.throws(() => punch(d, { nowMs: 2000 }), /bloqueado/);
  assert.doesNotThrow(() => punch(d, { nowMs: 1000 + 6 * 60000 }));
});

test('Ponto: recusa marcação repetida no mesmo minuto', () => {
  const d = dPonto();
  punch(d, { time: '08:00' });
  assert.throws(() => punch(d, { time: '08:00' }), /repetida/);
});

test('Ponto: dia de férias recusa a marcação e não deixa lixo', () => {
  const d = dPonto();
  d.vacations = [{ empId: 'e1', status: 'aprovada', start: '2026-06-02', end: '2026-06-02' }];
  punch(d, { time: '08:00' });
  assert.throws(() => punch(d, { time: '17:00' }));
  assert.equal(d.punches.length, 1);
  assert.equal(d.attendance.length, 0);
});

test('Ponto: não sobrepõe registo manual', () => {
  const d = dPonto();
  d.attendance = [{ id: 'm', empId: 'e1', date: '2026-06-02', in: '08:00', out: '17:00', worked: 8, late: 0, ot: 0, ot75: 0, kind: 'util' }];
  assert.throws(() => punch(d, {}), /manual/);
});

test('Ponto: colaborador cessado não marca; códigos únicos; geração', () => {
  const d = dPonto();
  d.employees.push({ id: 'e2', name: 'Rui', admission: '2026-01-01' }, { id: 'e3', name: 'Eva', admission: '2026-01-01', termination: { date: '2026-03-01' } });
  assert.throws(() => Core.punchAssign(d, ctx, 'e2', '1001', '5555'), /outro colaborador/);
  assert.throws(() => Core.punchAssign(d, ctx, 'e2', '12', '5555'), /algarismos/);
  const g = Core.punchGenerate(d, ctx);
  assert.equal(g.length, 1); assert.equal(g[0].code, '1002'); assert.match(g[0].pin, /^\d{4}$/);
  assert.equal(Core.punchGenerate(d, ctx).length, 0);
});

test('Folha de ponto mostra a entrada marcada sem saída', () => {
  const d = dPonto();
  punch(d, { time: '08:05' });
  const r = Core.timesheet(d, 'e1', '2026-06').rows.find(x => x.date === '2026-06-02');
  assert.equal(r.in, '08:05'); assert.equal(r.note, 'Saída em falta');
});

// --- Dinheiro de precisão fixa (especificação §7.1, RNF-02) ---
test('round2: meio para cima, sem ruído binário', () => {
  assert.equal(Core.round2(1.005), 1.01);
  assert.equal(Core.round2(2.675), 2.68);
  assert.equal(Core.round2(0.1 + 0.2), 0.3);
  assert.equal(Core.round2(-1.005), -1.01);
  assert.equal(Core.round2(-0.001), 0);
  assert.equal(Object.is(Core.round2(-0.001), -0), false);
  assert.equal(Core.round2(1234567.895), 1234567.9);
});

test('pct aplica percentagens sobre cêntimos de forma exacta', () => {
  assert.equal(Core.pct(100000, 3), 3000);
  assert.equal(Core.pct(333.33, 3), 10);        // 9,9999 -> 10,00
  assert.equal(Core.pct(0.5, 3), 0.02);         // 0,015 -> 0,02 (meio para cima)
  assert.equal(Core.pct(1050, 24.5), 257.25);
});

test('somar 0,10 dez vezes dá exactamente 1,00', () => {
  assert.equal(Core.sumMoney(Array(10).fill(0.1)), 1);
  assert.equal(Core.cents(19.99), 1999);
  assert.equal(Core.fromCents(1999), 19.99);
});

test('o cálculo da folha é reproduzível e reconcilia ao cêntimo', () => {
  const Dd = D();
  const spec = { base: 333333.33, allowances: { meal: 30000, transport: 30000 }, retired: false };
  const a = Core.calcSpec(Dd, spec, '2026-03', {});
  const b = Core.calcSpec(Dd, spec, '2026-03', {});
  assert.deepEqual(a, b);
  for (const k of ['gross', 'inssEmp', 'inssEr', 'irt', 'net', 'cost']) assert.equal(a[k], Core.round2(a[k]), k + ' com mais de 2 casas');
  assert.equal(a.net, Core.sumMoney([a.gross, -a.inssEmp, -a.irt, -a.loan, -a.judicial]));
  assert.equal(a.cost, Core.sumMoney([a.gross, a.inssEr]));
});

// --- Memória de cálculo (RF-042) ---
test('a memória de cálculo explica a folha e coincide com os valores finais', () => {
  const Dd = D();
  const r = Core.calcSpec(Dd, { base: 300000, allowances: { meal: 30000, transport: 30000 }, retired: false }, '2026-03', {});
  assert.ok(Array.isArray(r.trace) && r.trace.length >= 8);
  const by = (label) => r.trace.find(t => t.label === label);
  assert.equal(by('Total bruto').result, r.gross);
  assert.equal(by('INSS do trabalhador').result, r.inssEmp);
  assert.equal(by('IRT').result, r.irt);
  assert.equal(by('Líquido a receber').result, r.net);
  assert.equal(by('Custo total da empresa').result, r.cost);
  assert.ok(r.trace.every(t => t.rule && t.rule.id && t.rule.source));
  assert.equal(r.trace.map(t => t.n).join(), r.trace.map((_, i) => i + 1).join());
});

test('a memória indica o escalão de IRT e a versão da tabela usada', () => {
  const Dd = D();
  const r = Core.calcSpec(Dd, { base: 400000, allowances: {}, retired: false }, '2026-03', {});
  const t = r.trace.find(x => x.label === 'IRT');
  const esc = t.inputs.find(i => i[0] === 'Escalão');
  assert.match(String(esc[1]), /^\d+ de 11$/);
  assert.match(t.rule.label, /14\/25/);
  assert.equal(t.rule.from, '2026-01-01');
});

// --- Ciclo de vida das regras (especificação §3.2 e §7.4) ---
const RH = { user: 'Utilizador RH', role: 'rh', now: '2026-12-03T10:00:00Z' };
const FIN = { user: 'Utilizador Finanças', role: 'contabilista', now: '2026-12-03T10:05:00Z' };
const ADM = { user: 'Administrador', role: 'admin', now: '2026-12-03T10:10:00Z' };
const novaIrt = (from) => ({ kind: 'irt', label: 'Lei de teste', source: 'Lei de teste, art. 1.º', from, payload: { exempt: 200000, table: [{ upTo: 200000, rate: 0, fixed: 0, excessOf: 0 }, { upTo: null, rate: 20, fixed: 0, excessOf: 200000 }] } });
const Dr = () => { const d = D(); d.audit = []; return d; };
const calc = (d, m) => Core.calcSpec(d, { base: 400000, allowances: {}, retired: false }, m, {});

test('regras de demonstração arrancam publicadas e marcadas como não homologadas', () => {
  const d = Dr(); const r = Core.ensureRules(d);
  assert.ok(r.every(x => x.status === 'publicada' && x.demo));
  assert.ok(calc(d, '2026-03').trace.some(t => /demonstração/.test(t.rule.status)));
});

test('uma proposta não entra no cálculo até ser publicada', () => {
  const d = Dr(); const antes = calc(d, '2027-03').irt;
  const r = Core.ruleCreate(d, RH, novaIrt('2027-01-01'));
  assert.equal(r.status, 'proposta');
  assert.equal(calc(d, '2027-03').irt, antes);
});

test('fluxo completo: proposta → revisão → aprovada → publicada, com segregação', () => {
  const d = Dr(); const r = Core.ruleCreate(d, RH, novaIrt('2027-01-01'));
  Core.ruleStep(d, RH, r.id, 'submit', {}, '2026-12-03');
  assert.throws(() => Core.ruleStep(d, RH, r.id, 'approve', { evidence: 'parecer', note: 'ok' }), /não pode executar|Segregação/);
  assert.throws(() => Core.ruleStep(d, FIN, r.id, 'approve', { note: 'ok' }), /evidência/);
  Core.ruleStep(d, FIN, r.id, 'approve', { note: 'Validado', evidence: 'Parecer fiscal 12/2026; 9 casos de referência' }, '2026-12-03');
  assert.equal(r.status, 'aprovada'); assert.equal(r.reviewer, FIN.user);
  assert.throws(() => Core.ruleStep(d, RH, r.id, 'publish', {}), /não pode executar/);
  Core.ruleStep(d, ADM, r.id, 'publish', {}, '2026-12-03');
  assert.equal(r.status, 'publicada');
  assert.equal(calc(d, '2027-03').trace.find(t => t.label === 'IRT').rule.version, 2);
  assert.equal(calc(d, '2026-12').trace.find(t => t.label === 'IRT').rule.version, 1, 'meses antigos mantêm a regra da sua época');
  assert.equal(r.history.map(h => h.action).join(), 'proposta,em_revisao,aprovada,publicada');
});

test('o proponente não aprova a própria regra', () => {
  const d = Dr(); const r = Core.ruleCreate(d, { ...ADM }, novaIrt('2027-01-01'));
  Core.ruleStep(d, ADM, r.id, 'submit', {});
  assert.throws(() => Core.ruleStep(d, ADM, r.id, 'approve', { note: 'x', evidence: 'y' }), /Segregação/);
});

test('quem aprovou não publica a mesma regra', () => {
  const d = Dr(); const r = Core.ruleCreate(d, RH, novaIrt('2027-01-01'));
  Core.ruleStep(d, RH, r.id, 'submit', {});
  Core.ruleStep(d, { ...ADM }, r.id, 'approve', { note: 'x', evidence: 'y' });
  assert.throws(() => Core.ruleStep(d, ADM, r.id, 'publish', {}), /Segregação/);
});

test('não há duas regras publicadas com a mesma vigência', () => {
  const d = Dr();
  const pub = (from) => { const r = Core.ruleCreate(d, RH, novaIrt(from)); Core.ruleStep(d, RH, r.id, 'submit', {}); Core.ruleStep(d, FIN, r.id, 'approve', { note: 'x', evidence: 'y' }); return r; };
  const a = pub('2027-01-01'), b = pub('2027-01-01');
  Core.ruleStep(d, ADM, a.id, 'publish', {});
  assert.throws(() => Core.ruleStep(d, ADM, b.id, 'publish', {}), /mesma data de vigência|esta data de vigência/);
});

test('suspender ou revogar a regra bloqueia o cálculo, em vez de usar outra em silêncio', () => {
  const d = Dr();
  const irt = Core.ensureRules(d).find(r => r.kind === 'irt');
  assert.throws(() => Core.ruleStep(d, ADM, irt.id, 'suspend', {}), /motivo/);
  Core.ruleStep(d, ADM, irt.id, 'suspend', { note: 'Em revisão pelo fiscal' });
  const r = calc(d, '2026-03');
  assert.equal(r.blocked, true);
  assert.match(r.blockReason, /bloqueado|IRT/);
  assert.equal(r.net, 0);
});

test('sem regra de INSS em vigor o cálculo é bloqueado', () => {
  const d = Dr(); const inss = Core.ensureRules(d).find(r => r.kind === 'inss');
  Core.ruleStep(d, ADM, inss.id, 'revoke', { note: 'teste' });
  assert.equal(calc(d, '2026-03').blocked, true);
});

test('rejeita regras mal formadas', () => {
  const d = Dr();
  assert.throws(() => Core.ruleCreate(d, RH, { ...novaIrt('2027-01-01'), source: '' }), /fonte/);
  assert.throws(() => Core.ruleCreate(d, RH, { ...novaIrt('2027-13-01') }), /vigência/);
  assert.throws(() => Core.ruleCreate(d, RH, { kind: 'inss', label: 'x', source: 'y', from: '2027-01-01', payload: { employee: 130, employer: 8 } }), /INSS/);
  assert.throws(() => Core.ruleCreate(d, { ...RH, role: 'trabalhador' }, novaIrt('2027-01-01')), /não pode propor/);
});

test('comparação de efeito por amostra antes de aprovar', () => {
  const d = Dr(); const r = Core.ruleCreate(d, RH, novaIrt('2027-01-01'));
  const imp = Core.ruleImpact(d, r.id);
  assert.match(imp.against, /v1/);
  const row = imp.rows.find(x => x.label === 'Base de IRT 300000');
  assert.equal(row.old, Core.irt(300000, Core.irtTable2026()));
  assert.equal(row.now, 20000);
  assert.equal(row.diff, Core.round2(row.now - row.old));
});

test('cenários fora do âmbito ficam retidos para análise manual', () => {
  const d = Dr(); d.employees = [
    { id: 'a', name: 'Ana', base: 300000, admission: '2025-01-01', nationality: 'Angolana', contract: 'indeterminado' },
    { id: 'b', name: 'John', base: 300000, admission: '2025-01-01', nationality: 'Britânica', contract: 'indeterminado' },
    { id: 'c', name: 'Rui', base: 300000, admission: '2025-01-01', nationality: '', contract: 'termo', endDate: '', termReason: '' }];
  assert.deepEqual(Core.payrollEligible(d, '2026-03').map(e => e.id), ['a']);
  const held = Core.payrollHeld(d, '2026-03');
  assert.deepEqual(held.map(x => x.empId), ['b', 'c']);
  assert.match(held[0].reasons[0], /estrangeiro/);
});

test('a memória de cálculo cita a versão e o estado da regra aplicada', () => {
  const d = Dr(); const t = calc(d, '2026-03').trace.find(x => x.label === 'IRT');
  assert.equal(t.rule.version, 1); assert.ok(t.rule.status);
});

// --- Rectificação de folha e calendário de obrigações (RF-044, RF-050/051, §6.3) ---
const TODAY = '2026-12-03';
const mkCo = () => {
  const d = Core.newCompanyData(); Core.ensureHR(d);
  const adm = { user: 'Administrador', role: 'admin', now: '2026-12-01T09:00:00Z', skipWorkflow: true };
  Core.addEmployee(d, adm, { name: 'Ana Silva', doc: '001', base: 400000, admission: '2025-01-01', allowances: { meal: 30000, transport: 30000 } });
  Core.addEmployee(d, adm, { name: 'Bento Lopes', doc: '002', base: 250000, admission: '2025-01-01', allowances: { meal: 30000 } });
  Core.runPayroll(d, adm, '2026-10', TODAY, {});
  Core.closePayroll(d, adm, '2026-10', TODAY);
  return d;
};
const A = { user: 'Administrador', role: 'admin', now: '2026-12-03T10:00:00Z' };
const adj = (d) => { const e = d.employees[0]; return { [e.id]: { bonus: 50000 } }; };

test('o processamento duplicado do mesmo mês é rejeitado', () => {
  const d = mkCo();
  assert.throws(() => Core.runPayroll(d, { ...A, skipWorkflow: true }, '2026-10', TODAY, {}), /já foram processados/);
});

test('cada linha processada guarda as entradas do cálculo', () => {
  const d = mkCo();
  assert.ok(d.payrolls[0].lines.every(l => l.inputs && l.inputs.spec && l.inputs.v));
});

test('rectificar exige motivo, um perfil autorizado e alterar algum valor', () => {
  const d = mkCo();
  assert.throws(() => Core.rectifyPropose(d, RH, '2026-10', { reason: '', adjustments: adj(d) }, TODAY), /motivo/);
  assert.throws(() => Core.rectifyPropose(d, { ...RH, role: 'trabalhador' }, '2026-10', { reason: 'x', adjustments: adj(d) }, TODAY), /não pode propor/);
  assert.throws(() => Core.rectifyPropose(d, RH, '2026-10', { reason: 'sem efeito', adjustments: {} }, TODAY), /não altera nenhum valor/);
  assert.throws(() => Core.rectifyPropose(d, RH, '2026-09', { reason: 'x', adjustments: adj(d) }, TODAY), /não foi processada/);
});

test('rectificação de folha fechada: propor, aprovar por outro utilizador, aplicar nova versão', () => {
  const d = mkCo(), rec = d.payrolls[0], before = JSON.parse(JSON.stringify(rec.totals));
  assert.equal(rec.closed, true);
  const r = Core.rectifyPropose(d, RH, '2026-10', { reason: 'Prémio de produtividade esquecido', adjustments: adj(d) }, TODAY);
  assert.equal(r.status, 'proposta'); assert.equal(r.diffs.length, 1);
  assert.deepEqual(rec.totals, before, 'a folha não muda antes de ser aplicada');
  assert.throws(() => Core.rectifyStep(d, RH, r.id, 'approve', {}), /não pode decidir/);
  assert.throws(() => Core.rectifyStep(d, { ...FIN, user: 'Utilizador RH' }, r.id, 'approve', {}), /Segregação/);
  assert.throws(() => Core.rectifyStep(d, FIN, r.id, 'apply', {}, TODAY), /aprovada/);
  Core.rectifyStep(d, FIN, r.id, 'approve', {});
  const entries = d.entries.length;
  Core.rectifyStep(d, ADM, r.id, 'apply', {}, TODAY);
  assert.equal(rec.version, 2); assert.equal(rec.versions.length, 2);
  assert.deepEqual(rec.versions[0].totals, before, 'a versão original é preservada');
  assert.equal(rec.closed, true);
  assert.ok(rec.totals.gross > before.gross && rec.totals.net > before.net);
  assert.equal(d.entries.length, entries + 1);
  assert.equal(r.status, 'aplicada');
  assert.throws(() => Core.rectifyStep(d, ADM, r.id, 'apply', {}, TODAY), /aprovada/);
});

test('o lançamento da rectificação regista só a diferença e equilibra', () => {
  const d = mkCo(), antes = Core.ledger(d), r = Core.rectifyPropose(d, RH, '2026-10', { reason: 'Prémio', adjustments: adj(d) }, TODAY);
  Core.rectifyStep(d, FIN, r.id, 'approve', {}); Core.rectifyStep(d, ADM, r.id, 'apply', {}, TODAY);
  const e = d.entries[d.entries.length - 1];
  assert.equal(e.source, 'payroll-rect');
  const D = e.lines.reduce((s, l) => s + l.d, 0), C = e.lines.reduce((s, l) => s + l.c, 0);
  assert.equal(Core.round2(D), Core.round2(C));
  const dep = Core.ledger(d);
  assert.equal(Core.round2(Core.balance(dep, '63.1') - Core.balance(antes, '63.1')), r.delta.gross);
  assert.equal(Core.round2(Core.balance(antes, '36.1') - Core.balance(dep, '36.1')), r.delta.net);
});

test('rectificação negativa (menos faltas descontadas, menos horas) lança em sentido inverso', () => {
  const d = mkCo(), l0 = d.payrolls[0].lines[0];
  const r1 = Core.rectifyPropose(d, RH, '2026-10', { reason: 'Prémio', adjustments: adj(d) }, TODAY);
  Core.rectifyStep(d, FIN, r1.id, 'approve', {}); Core.rectifyStep(d, ADM, r1.id, 'apply', {}, TODAY);
  const r2 = Core.rectifyPropose(d, RH, '2026-10', { reason: 'Falta registada', adjustments: { [l0.empId]: { absenceDays: 3 } } }, TODAY);
  assert.ok(r2.delta.net < 0);
  Core.rectifyStep(d, FIN, r2.id, 'approve', {}); Core.rectifyStep(d, ADM, r2.id, 'apply', {}, TODAY);
  const e = d.entries[d.entries.length - 1];
  assert.ok(e.lines.find(x => x.acc === '36.1').d > 0, 'o líquido a pagar diminui (débito)');
  assert.equal(d.payrolls[0].version, 3);
});

test('não se aplica uma rectificação desactualizada nem duas em simultâneo', () => {
  const d = mkCo();
  const r1 = Core.rectifyPropose(d, RH, '2026-10', { reason: 'A', adjustments: adj(d) }, TODAY);
  assert.throws(() => Core.rectifyPropose(d, RH, '2026-10', { reason: 'B', adjustments: adj(d) }, TODAY), /em curso/);
  Core.rectifyStep(d, FIN, r1.id, 'reject', { note: 'Não justificada' });
  assert.equal(r1.status, 'rejeitada');
  const r2 = Core.rectifyPropose(d, RH, '2026-10', { reason: 'C', adjustments: adj(d) }, TODAY);
  Core.rectifyStep(d, FIN, r2.id, 'approve', {});
  d.payrolls[0].version = 5; // a folha mudou entretanto
  assert.throws(() => Core.rectifyStep(d, ADM, r2.id, 'apply', {}, TODAY), /mudou/);
});

test('rectificar com a regra de IRT vigente do mês, não com a de hoje', () => {
  const d = mkCo(), rec = d.payrolls[0];
  const r = Core.rectifyPropose(d, RH, '2026-10', { reason: 'Prémio', adjustments: adj(d) }, TODAY);
  const t = r.lines[0].trace.find(x => x.label === 'IRT');
  assert.equal(t.rule.from, '2026-01-01');
  assert.equal(rec.lines[1].irt, r.lines[1].irt, 'o colaborador sem ajuste mantém o IRT');
});

test('calendário de obrigações: ciclo completo com evidência e segregação', () => {
  const d = mkCo();
  let o = Core.obligationList(d, TODAY).find(x => x.kind === 'IRT');
  assert.equal(o.status, 'pendente'); assert.ok(o.due > 0); assert.ok(o.deadlineNote);
  Core.obligationStep(d, RH, 'IRT', '2026-10', 'prepare', {}, TODAY);
  assert.throws(() => Core.obligationStep(d, { ...FIN, user: 'Utilizador RH' }, 'IRT', '2026-10', 'review', {}, TODAY), /Segregação/);
  Core.obligationStep(d, FIN, 'IRT', '2026-10', 'review', {}, TODAY);
  assert.throws(() => Core.obligationStep(d, FIN, 'IRT', '2026-10', 'submit', {}, TODAY), /data/);
  Core.obligationStep(d, FIN, 'IRT', '2026-10', 'submit', { date: '2026-11-20' }, TODAY);
  o = Core.obligationList(d, TODAY).find(x => x.kind === 'IRT');
  assert.equal(o.status, 'submetido'); assert.equal(o.reported, o.due); assert.equal(o.channel, 'manual');
  assert.throws(() => Core.obligationStep(d, FIN, 'IRT', '2026-10', 'confirm', { date: '2026-11-25' }, TODAY), /comprovativo/);
  assert.throws(() => Core.obligationStep(d, FIN, 'IRT', '2026-10', 'pay', {}, TODAY), /não é possível/);
  Core.obligationStep(d, FIN, 'IRT', '2026-10', 'confirm', { date: '2026-11-25', evidence: 'AGT-2026-000123' }, TODAY);
  assert.throws(() => Core.obligationStep(d, FIN, 'IRT', '2026-10', 'pay', {}, TODAY), /faltam/);
  Core.addRemittance(d, A, { kind: 'IRT', month: '2026-10', amount: o.due, date: '2026-11-28', ref: 'DAR 1' });
  Core.obligationStep(d, FIN, 'IRT', '2026-10', 'pay', {}, TODAY);
  Core.obligationStep(d, FIN, 'IRT', '2026-10', 'close', {}, TODAY);
  o = Core.obligationList(d, TODAY).find(x => x.kind === 'IRT');
  assert.equal(o.status, 'encerrado');
  assert.deepEqual(o.history.map(h => h.action), ['em_preparacao', 'revisto', 'submetido', 'confirmado', 'pago', 'encerrado']);
  assert.equal(o.history[3].evidence, 'AGT-2026-000123');
});

test('submetido não é aceite: a entidade pode rejeitar e a obrigação volta a preparação', () => {
  const d = mkCo();
  Core.obligationStep(d, RH, 'INSS', '2026-10', 'prepare', {}, TODAY);
  Core.obligationStep(d, FIN, 'INSS', '2026-10', 'review', {}, TODAY);
  Core.obligationStep(d, FIN, 'INSS', '2026-10', 'submit', { date: '2026-11-09' }, TODAY);
  assert.throws(() => Core.obligationStep(d, FIN, 'INSS', '2026-10', 'reject', {}, TODAY), /motivo/);
  Core.obligationStep(d, FIN, 'INSS', '2026-10', 'reject', { note: 'NIF do trabalhador inválido' }, TODAY);
  assert.equal(Core.obligationList(d, TODAY).find(x => x.kind === 'INSS').status, 'rejeitado');
  Core.obligationStep(d, RH, 'INSS', '2026-10', 'prepare', {}, TODAY);
  assert.equal(Core.obligationList(d, TODAY).find(x => x.kind === 'INSS').status, 'em_preparacao');
});

test('rectificar depois de submeter gera alerta de divergência e impede confirmar ou encerrar', () => {
  const d = mkCo();
  Core.obligationStep(d, RH, 'IRT', '2026-10', 'prepare', {}, TODAY);
  Core.obligationStep(d, FIN, 'IRT', '2026-10', 'review', {}, TODAY);
  Core.obligationStep(d, FIN, 'IRT', '2026-10', 'submit', { date: '2026-11-20' }, TODAY);
  const r = Core.rectifyPropose(d, RH, '2026-10', { reason: 'Prémio', adjustments: adj(d) }, TODAY);
  Core.rectifyStep(d, FIN, r.id, 'approve', {}); Core.rectifyStep(d, ADM, r.id, 'apply', {}, TODAY);
  const o = Core.obligationList(d, TODAY).find(x => x.kind === 'IRT');
  assert.equal(o.diverges, true);
  assert.ok(o.alerts.some(a => a.level === 'bad' && /diverge/.test(a.text)));
  assert.throws(() => Core.obligationStep(d, FIN, 'IRT', '2026-10', 'confirm', { date: '2026-11-25', evidence: 'X' }, TODAY), /diverge/);
  Core.obligationStep(d, FIN, 'IRT', '2026-10', 'reopen', { note: 'Rectificação da folha' }, TODAY);
  assert.equal(Core.obligationList(d, TODAY).find(x => x.kind === 'IRT').reported, null);
});

test('o valor a entregar acompanha a folha rectificada (processado, reportado e pago ficam distinguíveis)', () => {
  const d = mkCo(), antes = Core.obligationList(d, TODAY).find(x => x.kind === 'INSS').due;
  const r = Core.rectifyPropose(d, RH, '2026-10', { reason: 'Prémio', adjustments: adj(d) }, TODAY);
  Core.rectifyStep(d, FIN, r.id, 'approve', {}); Core.rectifyStep(d, ADM, r.id, 'apply', {}, TODAY);
  const dep = Core.obligationList(d, TODAY).find(x => x.kind === 'INSS');
  assert.ok(dep.due > antes);
  assert.equal(dep.paid, 0);
});

// --- Dados bancários (RF-046, §10, §14.3) ---
test('o IBAN é mascarado na interface', () => {
  assert.equal(Core.maskIban('AO06004000010000000010149'), 'AO06 •••• •••• •••• 0149');
  assert.equal(Core.maskIban(''), '');
  assert.equal(Core.maskIban('AO06 0040 0001 0000 0000 1014 9'), 'AO06 •••• •••• •••• 0149');
  assert.ok(!/00000000/.test(Core.maskIban('AO06004000010000000010149')));
});

test('alterar o IBAN fica registado na auditoria e no histórico, sem expor o valor completo', () => {
  const d = mkCo(), e = d.employees[0], ctx = { user: 'Utilizador RH', role: 'rh', now: '2026-12-03T10:00:00Z' };
  Core.updateEmployee(d, ctx, e.id, { iban: 'AO06004000010000000099999' });
  const a = d.audit.filter(x => x.action === 'Alteração de IBAN').pop();
  assert.ok(a, 'falta o registo de auditoria');
  assert.ok(!a.detail.includes('000000009'), 'a auditoria não guarda o IBAN completo');
  assert.ok(e.history.some(h => h.type === 'dados bancários' && /9999/.test(h.text) && !/00000000999/.test(h.text)));
  const n = d.audit.length; Core.updateEmployee(d, ctx, e.id, { phone: '923' });
  assert.ok(!d.audit.slice(n).some(x => x.action === 'Alteração de IBAN'), 'sem mudança de IBAN não há registo');
});

test('o ficheiro de pagamentos mantém o IBAN completo para o banco', () => {
  const d = mkCo(); d.employees[0].iban = 'AO06004000010000000010149'; d.employees[1].iban = 'AO06004000010000000020249';
  const f = Core.bankFile(d, '2026-10');
  assert.equal(f.rows[1][1], 'AO06004000010000000010149');
});

// --- Privacidade da chefia, aprovação de ausências e cessação (RF-031, §4, §6.2, §6.4, §2.2) ---
const mkEquipa = () => {
  const d = Core.newCompanyData(); Core.ensureHR(d);
  const adm = { user: 'Administrador', role: 'admin', now: '2026-12-01T09:00:00Z', skipWorkflow: true };
  const dep1 = Core.hrAdd(d, adm, 'departments', { name: 'Finanças', costCenter: 'CC1' }, TODAY);
  const dep2 = Core.hrAdd(d, adm, 'departments', { name: 'Comercial', costCenter: 'CC2' }, TODAY);
  const chefe = Core.addEmployee(d, adm, { name: 'Chefe Silva', doc: 'C1', base: 500000, admission: '2024-01-01', deptId: dep1.id });
  const eq = Core.addEmployee(d, adm, { name: 'Ana Equipa', doc: 'E1', base: 300000, admission: '2025-01-01', deptId: dep1.id });
  const fora = Core.addEmployee(d, adm, { name: 'Rui Fora', doc: 'F1', base: 300000, admission: '2025-01-01', deptId: dep2.id });
  d.departments.find(x => x.id === dep1.id).head = chefe.id;
  return { d, chefe, eq, fora };
};
const G = (chefe) => ({ user: 'Gestor de equipa', role: 'gestor', mgrId: chefe.id, now: '2026-12-03T10:00:00Z' });
const RHu = { user: 'Utilizador RH', role: 'rh', now: '2026-12-03T10:00:00Z' };
const ADMu = { user: 'Administrador', role: 'admin', now: '2026-12-03T10:00:00Z' };

test('a chefia só vê a equipa dos departamentos que dirige', () => {
  const { d, chefe, eq, fora } = mkEquipa();
  assert.deepEqual(Core.teamOf(d, chefe.id).map(e => e.id), [eq.id]);
  assert.ok(!Core.teamOf(d, chefe.id).some(e => e.id === fora.id));
});

test('a chefia não regista nem decide ausências por motivo de saúde', () => {
  const { d, chefe, eq } = mkEquipa();
  assert.equal(Core.isClinicalLeave('doenca'), true); assert.equal(Core.isClinicalLeave('acidente'), true); assert.equal(Core.isClinicalLeave('maternidade'), true);
  assert.equal(Core.isClinicalLeave('falta_inj'), false);
  assert.throws(() => Core.addLeave(d, G(chefe), { empId: eq.id, type: 'doenca', start: '2026-12-07', proof: true }), /só pelo RH|tratadas só pelo RH/);
  const l = Core.addLeave(d, RHu, { empId: eq.id, type: 'doenca', start: '2026-12-07', proof: true });
  assert.throws(() => Core.decideLeave(d, G(chefe), l.id, true), /só pelo RH/);
});

test('a chefia só mexe em ausências e férias da sua equipa', () => {
  const { d, chefe, fora } = mkEquipa();
  assert.throws(() => Core.addLeave(d, G(chefe), { empId: fora.id, type: 'falta_inj', start: '2026-12-07' }), /sua equipa/);
  const l = Core.addLeave(d, RHu, { empId: fora.id, type: 'falta_inj', start: '2026-12-07' });
  assert.throws(() => Core.decideLeave(d, G(chefe), l.id, true), /sua equipa/);
  const v = Core.requestVacation(d, ADMu, fora.id, { start: '2027-03-01', end: '2027-03-05', status: 'pedida' });
  assert.throws(() => Core.decideVacation(d, G(chefe), v.id, true), /sua equipa/);
});

test('uma ausência só produz efeitos depois de aprovada', () => {
  const { d, eq } = mkEquipa();
  const l = Core.addLeave(d, RHu, { empId: eq.id, type: 'falta_inj', start: '2026-12-07' });
  assert.equal(l.status, 'pedida');
  assert.equal(Core.unpaidDays(d, eq.id, '2026-12'), 0, 'pedida não desconta');
  assert.throws(() => Core.decideLeave(d, RHu, l.id, true), /Segregação/);
  assert.throws(() => Core.decideLeave(d, ADMu, l.id, false, ''), /justificação da recusa/);
  Core.decideLeave(d, ADMu, l.id, true, '');
  assert.equal(l.status, 'aprovada'); assert.equal(Core.unpaidDays(d, eq.id, '2026-12'), 1);
  assert.throws(() => Core.decideLeave(d, ADMu, l.id, true), /já foi decidida/);
});

test('ausência recusada não desconta e a justificação fica registada', () => {
  const { d, eq } = mkEquipa();
  const l = Core.addLeave(d, RHu, { empId: eq.id, type: 'falta_inj', start: '2026-12-07' });
  Core.decideLeave(d, ADMu, l.id, false, 'Sem comprovativo válido');
  assert.equal(l.status, 'recusada'); assert.equal(l.decisionNote, 'Sem comprovativo válido');
  assert.equal(Core.unpaidDays(d, eq.id, '2026-12'), 0);
  assert.doesNotThrow(() => Core.addLeave(d, RHu, { empId: eq.id, type: 'falta_inj', start: '2026-12-07' }), 'o período recusado volta a ficar livre');
});

test('excepção autorizada: só RH ou Administrador, com justificação, e fica assinalada', () => {
  const { d, chefe, eq } = mkEquipa();
  assert.throws(() => Core.addLeave(d, G(chefe), { empId: eq.id, type: 'falta_inj', start: '2026-12-07', exception: 'urgente' }), /excepção/);
  const l = Core.addLeave(d, RHu, { empId: eq.id, type: 'falta_inj', start: '2026-12-07', exception: 'Regularização de falta antiga' });
  assert.equal(l.status, 'aprovada'); assert.equal(l.exception, true); assert.match(l.decisionNote, /Excepção autorizada/);
});

test('recusar férias exige justificação e regista quem decidiu', () => {
  const { d, chefe, eq } = mkEquipa();
  const v = Core.requestVacation(d, ADMu, eq.id, { start: '2027-03-01', end: '2027-03-05', status: 'pedida' });
  assert.equal(v.status, 'pedida');
  assert.throws(() => Core.decideVacation(d, G(chefe), v.id, false, ''), /justificação da recusa/);
  Core.decideVacation(d, G(chefe), v.id, false, 'Período de fecho de contas');
  assert.equal(v.status, 'recusada'); assert.equal(v.decisionNote, 'Período de fecho de contas'); assert.equal(v.decidedBy, 'Gestor de equipa');
  const v2 = Core.requestVacation(d, ADMu, eq.id, { start: '2027-04-05', end: '2027-04-07', status: 'pedida' });
  assert.throws(() => Core.decideVacation(d, { ...ADMu, role: 'trabalhador' }, v2.id, true), /não pode decidir/);
});

test('cessações disciplinares ou por motivos objectivos ficam em análise manual', () => {
  const { d, eq } = mkEquipa();
  assert.throws(() => Core.terminationPropose(d, RHu, eq.id, { date: '2026-11-30', reason: 'justa_causa', justification: 'x' }, TODAY), /Não suportado; requer análise manual/);
  assert.throws(() => Core.terminationPropose(d, RHu, eq.id, { date: '2026-11-30', reason: 'objetivos' }, TODAY), /Não suportado; requer análise manual/);
  assert.equal(Core.TERM_REASONS.filter(r => r.supported).length, 4);
});

test('cessação: proposta, aprovada por outro utilizador e só depois aplicada', () => {
  const { d, eq } = mkEquipa();
  assert.throws(() => Core.terminate(d, ADMu, eq.id, { date: '2026-11-30', reason: 'mutuo' }, TODAY), /proposta, aprovada/);
  assert.throws(() => Core.terminationPropose(d, { ...RHu, role: 'contabilista' }, eq.id, { date: '2026-11-30', reason: 'mutuo' }, TODAY), /não pode propor/);
  const t = Core.terminationPropose(d, RHu, eq.id, { date: '2026-11-30', reason: 'mutuo' }, TODAY);
  assert.equal(t.status, 'proposta'); assert.equal(eq.termination, null, 'a proposta não cessa o contrato');
  const lancs = d.entries.length;
  assert.throws(() => Core.terminationPropose(d, RHu, eq.id, { date: '2026-11-30', reason: 'mutuo' }, TODAY), /em curso/);
  assert.throws(() => Core.terminationStep(d, RHu, t.id, 'approve', {}), /não pode decidir/);
  assert.throws(() => Core.terminationStep(d, { ...FIN, user: 'Utilizador RH' }, t.id, 'approve', {}), /Segregação/);
  assert.throws(() => Core.terminationStep(d, FIN, t.id, 'apply', {}, TODAY), /aprovada/);
  Core.terminationStep(d, FIN, t.id, 'approve', {});
  assert.equal(d.entries.length, lancs, 'aprovar ainda não lança');
  Core.terminationStep(d, ADMu, t.id, 'apply', {}, TODAY);
  assert.equal(t.status, 'aplicada'); assert.ok(eq.termination && eq.termination.entryNo); assert.equal(d.entries.length, lancs + 1);
  assert.deepEqual(t.history.map(h => h.action), ['proposta', 'aprovada', 'aplicada']);
});

test('uma cessação rejeitada não altera nada e exige motivo', () => {
  const { d, eq } = mkEquipa();
  const t = Core.terminationPropose(d, RHu, eq.id, { date: '2026-11-30', reason: 'mutuo' }, TODAY);
  assert.throws(() => Core.terminationStep(d, FIN, t.id, 'reject', {}), /motivo/);
  Core.terminationStep(d, FIN, t.id, 'reject', { note: 'Data incorrecta' });
  assert.equal(t.status, 'rejeitada'); assert.equal(eq.termination, null);
  assert.doesNotThrow(() => Core.terminationPropose(d, RHu, eq.id, { date: '2026-11-30', reason: 'mutuo' }, TODAY));
});

// --- Fronteiras dos escalões de IRT: casos de referência a aprovar pelo especialista fiscal (§3.2, §7) ---
// Para cada limite superior comparamos o imposto no próprio limite (escalão de baixo) com a parcela fixa do escalão seguinte.
// Uma diferença não nula é uma descontinuidade da tabela carregada: pode ser lei, pode ser erro de transcrição. O fiscal decide.
const JUMPS = { 150000: 12500, 200000: 10750 }; // DESCONTINUIDADES A CONFIRMAR COM O FISCAL; os restantes limites são contínuos
T.slice(0, -1).forEach((b, i) => {
  test(`fronteira de ${b.upTo} Kz: valor no limite e salto para o escalão seguinte`, () => {
    const noLimite = irt(b.upTo), seguinte = T[i + 1].fixed;
    assert.equal(Core.round2(seguinte - noLimite), JUMPS[b.upTo] || 0);
    assert.ok(irt(b.upTo + 0.01) >= noLimite, 'o imposto nunca desce ao passar o limite');
    assert.equal(irt(b.upTo), Core.round2(b.fixed + (b.upTo - b.excessOf) * b.rate / 100), 'o limite pertence ao escalão de baixo');
  });
});

test('rubricas: nova versão só vale depois da última folha e preserva a anterior', () => {
  const { d } = mkEquipa();
  const adm = { user: 'Administrador', role: 'admin', now: '2026-12-03T10:00:00Z' };
  d.payrolls.push({ month: '2026-10', lines: [], totals: {} });
  assert.equal(Core.rubricsAt(d, '2026-11').find(r => r.id === 'meal').version, 1);
  assert.throws(() => Core.rubricNewVersion(d, adm, 'meal', { irt: 'taxable', inss: true, from: '2026-10-15', source: 'x' }), /folha processada/);
  assert.throws(() => Core.rubricNewVersion(d, adm, 'meal', { irt: 'taxable', inss: true, from: '2027-01-01', source: '' }), /fonte/);
  assert.throws(() => Core.rubricNewVersion(d, { ...adm, role: 'gestor' }, 'meal', { irt: 'taxable', inss: true, from: '2027-01-01', source: 'x' }), /não pode/);
  Core.rubricNewVersion(d, adm, 'meal', { irt: 'taxable', inss: false, from: '2027-01-01', source: 'Parecer fiscal 1/27' });
  assert.equal(Core.rubricsAt(d, '2026-12').find(r => r.id === 'meal').irt, 'limit', 'antes da vigência mantém v1');
  const v2 = Core.rubricsAt(d, '2027-02').find(r => r.id === 'meal');
  assert.equal(v2.version, 2); assert.equal(v2.irt, 'taxable'); assert.equal(v2.inss, false);
  assert.equal(Core.rubricVersions(d, 'meal').length, 2);
});

test('matriz legal: 10 fontes por validar; validar exige parecer e perfil autorizado', () => {
  const { d } = mkEquipa();
  assert.equal(Core.LEGAL_MATRIX.length, 10);
  assert.equal(Core.legalStatus(d, 'LEG-03').state, 'por_validar');
  assert.throws(() => Core.legalSet(d, RHu, 'LEG-03', 'validado', 'ok', TODAY), /Só o Administrador/);
  assert.throws(() => Core.legalSet(d, FIN, 'LEG-03', 'validado', '', TODAY), /parecer/);
  Core.legalSet(d, FIN, 'LEG-03', 'validado', 'Dr. X, parecer 12/26', TODAY);
  assert.equal(Core.legalStatus(d, 'LEG-03').state, 'validado');
});

test('regra guarda artigo, população, condições, fim de vigência, responsável e testes', () => {
  const { d } = mkEquipa();
  const r = Core.ruleCreate(d, RHu, { kind: 'inss', label: 'INSS 2027', source: 'DP 227/18', from: '2027-01-01', to: '2027-12-31', article: 'art. 5.º', excerpt: 'Taxas gerais', population: 'Trabalhadores por conta de outrem', conditions: 'Exclui regimes especiais', reviewDate: '2027-06-30', tests: '300000 → 9000', leg: 'LEG-02', payload: { employee: 3, employer: 8 } });
  assert.equal(r.owner, 'Utilizador RH'); assert.equal(r.to, '2027-12-31'); assert.equal(r.leg, 'LEG-02'); assert.equal(r.population, 'Trabalhadores por conta de outrem');
  assert.throws(() => Core.ruleCreate(d, RHu, { kind: 'inss', label: 'x', source: 'y', from: '2027-01-01', to: '2026-01-01', payload: { employee: 3, employer: 8 } }), /fim de vigência/);
});

test('alertas têm gravidade, data, responsável, instrução, fonte e estado, e podem ser tratados', () => {
  const { d } = mkEquipa();
  const a = Core.hrAlerts(d, '2026-12-03');
  assert.ok(a.length > 0);
  a.forEach(x => ['severity', 'date', 'owner', 'instruction', 'source', 'state'].forEach(k => assert.ok(x[k], k + ' em falta')));
  Core.alertAck(d, RHu, a[0].text, true);
  assert.equal(Core.hrAlerts(d, '2026-12-03').find(x => x.text === a[0].text).state, 'tratado');
  assert.throws(() => Core.alertAck(d, { ...RHu, role: 'gestor' }, a[0].text, false), /Só o RH/);
});

// --- Horários, chefias, configuração inicial e datas de registo (RF-030, RF-002, RF-003, RF-021) ---
test('horário próprio por período: aplica-se só à sua vigência e fecha o anterior', () => {
  const { d, eq } = mkEquipa();
  assert.equal(Core.scheduleFor(d, eq.id, '2026-12-07').startTime, '08:00');
  Core.scheduleAdd(d, RHu, { empId: eq.id, from: '2026-12-01', startTime: '09:30', dayHours: 6, lunchHours: 0.5, weeklyHours: '' });
  Core.scheduleAdd(d, RHu, { empId: eq.id, from: '2027-02-01', startTime: '07:00', dayHours: 8, lunchHours: 1, weeklyHours: 40 });
  assert.equal(Core.scheduleFor(d, eq.id, '2026-12-07').startTime, '09:30');
  assert.equal(Core.scheduleFor(d, eq.id, '2026-12-07').weeklyHours, 30);
  assert.equal(Core.scheduleFor(d, eq.id, '2027-02-15').startTime, '07:00');
  assert.equal(d.schedules[0].to, '2027-01-31');
  assert.throws(() => Core.scheduleAdd(d, RHu, { empId: eq.id, from: '2027-01-01', startTime: '08:00', dayHours: 8, lunchHours: 1 }), /depois do anterior/);
  assert.throws(() => Core.scheduleAdd(d, G({ id: 'x' }), { empId: eq.id, from: '2028-01-01', startTime: '08:00', dayHours: 8, lunchHours: 1 }), /Só o RH/);
  assert.throws(() => Core.scheduleAdd(d, RHu, { empId: eq.id, from: '2028-01-01', startTime: '8h', dayHours: 8, lunchHours: 1 }), /HH:MM/);
});

test('o atraso e as horas extra seguem o horário do colaborador', () => {
  const { d, eq } = mkEquipa();
  Core.scheduleAdd(d, RHu, { empId: eq.id, from: '2026-11-01', startTime: '10:00', dayHours: 6, lunchHours: 0, weeklyHours: 30 });
  const a = Core.logAttendance(d, RHu, { empId: eq.id, date: '2026-12-02', in: '10:00', out: '17:00' });
  assert.equal(a.late, 0, 'entrou à hora do seu horário');
  assert.equal(a.worked, 7); assert.equal(a.ot, 1, 'excede as 6 h do seu dia');
});

test('mudança de chefia guarda histórico e muda a equipa', () => {
  const { d, chefe, eq, fora } = mkEquipa();
  const dep = d.departments.find(x => x.head === chefe.id);
  Core.deptSetHead(d, RHu, dep.id, eq.id, '2026-12-01', '2026-12-03');
  assert.equal(dep.head, eq.id);
  assert.deepEqual(Core.teamOf(d, eq.id).map(e => e.id), [chefe.id]);
  assert.equal(Core.teamOf(d, chefe.id).length, 0);
  assert.equal(d.headHistory.length, 2); assert.equal(d.headHistory[0].to, '2026-11-30');
  assert.throws(() => Core.deptSetHead(d, RHu, dep.id, eq.id, '2026-12-02', '2026-12-03'), /já é o responsável/);
  assert.throws(() => Core.deptSetHead(d, RHu, dep.id, fora.id, '2026-12-01', '2026-12-03'), /posterior/);
  assert.throws(() => Core.deptSetHead(d, RHu, dep.id, fora.id, '2027-01-01', '2026-12-03'), /futura/);
});

test('configuração inicial: progresso calculado, passo seguinte e retoma', () => {
  const { d } = mkEquipa();
  const co = { name: 'Empresa X', nif: '5000000000' };
  let S = Core.setupStatus(d, co, '2026-12-03');
  assert.equal(S.total, 8); assert.ok(S.pct < 100); assert.ok(S.next);
  assert.equal(S.steps.find(x => x.id === 'empresa').done, true);
  assert.equal(S.steps.find(x => x.id === 'legal').done, false, 'fontes por validar');
  assert.equal(S.steps.find(x => x.id === 'pessoas').done, false, 'faltam IBAN e INSS');
  assert.equal(Core.setupStatus(d, { name: 'X', nif: '' }, '2026-12-03').steps[0].done, false);
  Core.setupConfirm(d, RHu, 'params'); Core.setupConfirm(d, RHu, 'calendar');
  S = Core.setupStatus(d, co, '2026-12-03');
  assert.equal(S.steps.find(x => x.id === 'params').done, true); assert.equal(S.steps.find(x => x.id === 'calendario').done, true);
  assert.throws(() => Core.setupConfirm(d, G({ id: 'x' }), 'params'), /Só o RH/);
  assert.throws(() => Core.setupConfirm(d, RHu, 'outro'), /desconhecido/);
});

test('histórico regista a data de registo além da efectiva (alteração retroactiva)', () => {
  const { d, eq } = mkEquipa();
  Core.changeSalary(d, RHu, eq.id, { base: 350000, date: '2026-10-01', reason: 'Aumento retroactivo' });
  const h = eq.history[eq.history.length - 1];
  assert.equal(h.date, '2026-10-01'); assert.ok(h.reg && h.reg >= h.date);
});

// --- Faltas seguidas, advertências e atestados médicos ---
// 2026-12-03 é quinta-feira. Dias úteis anteriores: qua 02, ter 01, seg 30/11, sex 27/11.
const NOW = '2026-12-03';
const comPresencas = () => {
  const x = mkEquipa();
  ['2026-11-25', '2026-11-26'].forEach(dt => Core.logAttendance(x.d, RHu, { empId: x.eq.id, date: dt, in: '08:00', out: '17:00' }));
  return x;
};

test('2 dias úteis seguidos sem justificação geram alerta; 1 dia não', () => {
  const { d, eq } = comPresencas();
  Core.logAttendance(d, RHu, { empId: eq.id, date: '2026-12-01', in: '08:00', out: '17:00' });
  assert.equal(Core.absenceRun(d, eq.id, NOW).days, 1);
  assert.ok(!Core.hrAlerts(d, NOW).some(a => a.kind === 'absence'));
  const x2 = comPresencas();
  const r = Core.absenceRun(x2.d, x2.eq.id, NOW);
  assert.equal(r.days, 4); assert.deepEqual(r.dates.slice(-2), ['2026-12-01', '2026-12-02']);
  const al = Core.hrAlerts(x2.d, NOW).find(a => a.kind === 'absence');
  assert.ok(al && /não compareceu há 4 dias úteis/.test(al.text)); assert.equal(al.owner, 'Gestor de RH'); assert.equal(al.severity, 'alta');
});

test('fins-de-semana e feriados não interrompem a contagem; sem controlo de assiduidade não há alerta', () => {
  const { d, eq } = mkEquipa();
  assert.equal(Core.absenceRun(d, eq.id, NOW), null, 'sem registos de ponto não se avalia');
  Core.logAttendance(d, RHu, { empId: eq.id, date: '2026-11-25', in: '08:00', out: '17:00' });
  const r = Core.absenceRun(d, eq.id, NOW);
  assert.ok(!r.dates.includes('2026-11-28') && !r.dates.includes('2026-11-29'), 'sábado e domingo não contam');
  assert.ok(r.dates.includes('2026-11-27') && r.dates.includes('2026-11-30'));
});

test('ausência pedida, férias ou atestado interrompem o alerta', () => {
  const { d, eq } = comPresencas();
  Core.addLeave(d, RHu, { empId: eq.id, type: 'formacao', start: '2026-11-27', end: '2026-12-02', proof: true });
  assert.equal(Core.absenceRun(d, eq.id, NOW).days, 0);
});

test('atestado: por decidir cobre os dias; rejeitado volta a contar; aceite cria doença aprovada', () => {
  const { d, eq } = comPresencas();
  const f = { empId: eq.id, from: '2026-11-27', to: '2026-12-02', issuer: 'Clínica Girassol', fileName: 'a.pdf', fileType: 'application/pdf', fileData: 'data:application/pdf;base64,AAAA' };
  assert.throws(() => Core.certAdd(d, G({ id: 'x' }), f), /Só o RH/);
  assert.throws(() => Core.certAdd(d, RHu, { ...f, fileType: 'text/html' }), /PDF, PNG ou JPG/);
  assert.throws(() => Core.certAdd(d, RHu, { ...f, issuer: '' }), /unidade de saúde/);
  assert.throws(() => Core.certAdd(d, RHu, { ...f, fileData: 'data:application/pdf;base64,' + 'A'.repeat(800000) }), /demasiado grande/);
  const c = Core.certAdd(d, RHu, f);
  assert.equal(Core.absenceRun(d, eq.id, NOW).days, 0, 'por decidir não conta como falta');
  assert.ok(Core.hrAlerts(d, NOW).some(a => /Atestado por decidir/.test(a.text)));
  assert.throws(() => Core.certDecide(d, RHu, c.id, true, ''), /Segregação/);
  assert.throws(() => Core.certDecide(d, ADMu, c.id, false, ''), /motivo da rejeição/);
  Core.certDecide(d, ADMu, c.id, false, 'Atestado sem carimbo');
  assert.equal(c.status, 'rejeitado'); assert.ok(Core.absenceRun(d, eq.id, NOW).days >= 2, 'rejeitado: os dias voltam a contar');
  const c2 = Core.certAdd(d, RHu, f);
  const l = Core.certDecide(d, ADMu, c2.id, true, '') && d.leaves.find(x => x.id === c2.leaveId);
  assert.equal(c2.status, 'aceite'); assert.equal(l.type, 'doenca'); assert.equal(l.status, 'aprovada');
  assert.throws(() => Core.certDecide(d, ADMu, c2.id, true, ''), /já foi decidido/);
});

test('escala de medidas: sugere pela reincidência e nunca propõe mais do que a escala', () => {
  const { d, eq } = comPresencas();
  assert.equal(Core.sanctionSuggest(d, eq.id, NOW).measure, 'advertencia_verbal');
  assert.throws(() => Core.sanctionPropose(d, RHu, eq.id, { measure: 'suspensao' }, NOW), /mais grave/);
  assert.throws(() => Core.sanctionPropose(d, G({ id: 'x' }), eq.id, {}, NOW), /Só o RH/);
  const s = Core.sanctionPropose(d, RHu, eq.id, {}, NOW);
  assert.equal(s.measure, 'advertencia_verbal'); assert.equal(s.status, 'proposta');
  assert.throws(() => Core.sanctionPropose(d, RHu, eq.id, {}, NOW), /em curso/);
  Core.sanctionStep(d, ADMu, s.id, 'approve', {});
  Core.sanctionStep(d, ADMu, s.id, 'apply', {}, NOW);
  assert.equal(Core.sanctionSuggest(d, eq.id, NOW).measure, 'advertencia_escrita', 'a reincidência sobe a escala');
  assert.equal(Core.sanctionSuggest(d, eq.id, '2028-06-01').measure, 'advertencia_verbal', 'fora da janela de 12 meses volta ao início');
});

test('medida: quem propõe não aprova; escrita exige audição; processo disciplinar abre caso', () => {
  const { d, eq } = comPresencas();
  d.sanctions = [{ id: 'old', empId: eq.id, status: 'aplicada', appliedAt: '2026-10-01' }];
  const s = Core.sanctionPropose(d, RHu, eq.id, {}, NOW);
  assert.equal(s.measure, 'advertencia_escrita');
  assert.throws(() => Core.sanctionStep(d, RHu, s.id, 'approve', {}), /Só o Administrador/);
  assert.throws(() => Core.sanctionStep(d, { ...ADMu, user: 'Utilizador RH' }, s.id, 'approve', {}), /Segregação/);
  assert.throws(() => Core.sanctionStep(d, ADMu, s.id, 'apply', {}, NOW), /aprovada/);
  Core.sanctionStep(d, ADMu, s.id, 'approve', {});
  assert.throws(() => Core.sanctionStep(d, ADMu, s.id, 'apply', {}, NOW), /audição/);
  assert.throws(() => Core.sanctionStep(d, RHu, s.id, 'defence', {}), /Registe o que/);
  Core.sanctionStep(d, RHu, s.id, 'defence', { note: 'Disse que esteve doente, sem atestado.' });
  Core.sanctionStep(d, ADMu, s.id, 'apply', {}, NOW);
  assert.equal(s.status, 'aplicada'); assert.ok(eq.history.some(h => h.type === 'disciplina'));
  const x = comPresencas(); x.d.sanctions = [{ empId: x.eq.id, status: 'aplicada', appliedAt: '2026-10-01' }, { empId: x.eq.id, status: 'aplicada', appliedAt: '2026-10-02' }, { empId: x.eq.id, status: 'aplicada', appliedAt: '2026-10-03' }];
  const p = Core.sanctionPropose(x.d, RHu, x.eq.id, {}, NOW);
  assert.equal(p.measure, 'processo_disciplinar');
  Core.sanctionStep(x.d, ADMu, p.id, 'approve', {}); Core.sanctionStep(x.d, ADMu, p.id, 'defence', { note: 'ouvido' }); Core.sanctionStep(x.d, ADMu, p.id, 'apply', {}, NOW);
  assert.ok(p.caseId && x.d.cases.some(c => c.id === p.caseId), 'abre processo em Disciplina');
});

test('a regra de ocorrências segue o ciclo de aprovação e altera o limite do alerta', () => {
  const { d, eq } = comPresencas();
  const rl = Core.ruleCreate(d, RHu, { kind: 'disc', label: 'Limite 6', source: 'RI art. 9', from: '2026-12-01', payload: { absenceDays: 6, windowMonths: 12, ladder: ['advertencia_escrita', 'processo_disciplinar'] } });
  assert.throws(() => Core.ruleCreate(d, RHu, { kind: 'disc', label: 'x', source: 'y', from: '2026-12-01', payload: { absenceDays: 0, windowMonths: 12, ladder: ['advertencia_escrita'] } }), /entre 1 e 10/);
  assert.throws(() => Core.ruleCreate(d, RHu, { kind: 'disc', label: 'x', source: 'y', from: '2026-12-01', payload: { absenceDays: 2, windowMonths: 12, ladder: ['x'] } }), /medidas válidas/);
  assert.equal(Core.discRule(d, NOW).payload.absenceDays, 2, 'proposta ainda não vale');
  Core.ruleStep(d, RHu, rl.id, 'submit', {}, NOW); Core.ruleStep(d, FIN, rl.id, 'approve', { note: 'ok', evidence: 'parecer 1' }, NOW); Core.ruleStep(d, ADMu, rl.id, 'publish', {}, NOW);
  assert.equal(Core.discRule(d, NOW).payload.absenceDays, 6);
  assert.ok(!Core.hrAlerts(d, NOW).some(a => a.kind === 'absence'), '4 dias já não chega ao novo limite de 6');
});
