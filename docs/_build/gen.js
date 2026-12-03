const fs=require('fs');
// estado: C=coberto, P=parcial, N=não coberto, S=só no servidor/produto (fora do protótipo)
const R=[
['5.1 Organização e configuração'],
['RF-001','P0','Empresas e unidades','P','Empresa, NIF, filiais, departamentos e centros de custo existem. O isolamento entre empresas não é imposto (tudo no navegador); fica para o servidor.'],
['RF-002','P0','Estrutura','C','Chefias e departamentos; mudança de chefia com data efectiva e histórico, e as aprovações novas seguem a nova chefia.'],
['RF-003','P0','Configuração inicial','C','Página com 8 passos, progresso, próximo passo e retoma (calculada a partir dos dados).'],
['RF-004','P1','Grupos e várias empresas','N','Há várias empresas, mas sem consolidação.'],
['5.2 Recrutamento'],
['RF-010/011','P1','Vagas e candidaturas','C','Vagas, candidatos e fases.'],
['RF-012','P1','Integração','P','Contratar a partir do candidato cria a ficha; sem lista de tarefas de integração.'],
['RF-013','P2','Talento','N','Fora do âmbito do protótipo.'],
['5.3 Cadastro e contratos'],
['RF-020','P0','Ficha do trabalhador','C','Dados pessoais, contrato, IBAN mascarado, histórico.'],
['RF-021','P0','Histórico','C','Histórico com data efectiva e data de registo.'],
['RF-022','P0','Contratos','C','Tipos, prazos e alertas sem alterar o vínculo.'],
['RF-023','P0','Documentos','P','Registo e validade. Sem armazenamento seguro nem permissão por categoria.'],
['RF-024/025','P1','Estrangeiro e fluxo de entrada','P','O cálculo recusa estrangeiros («não suportado; requer análise manual»). Sem fluxo documental próprio.'],
['5.4 Tempo, ausências e férias'],
['RF-030','P0','Horários','C','Horário geral e horário por colaborador com vigência; atrasos e horas extra seguem-no.'],
['RF-031','P0','Ausências','C','Pedido, aprovação por outro utilizador, recusa com justificação, excepção autorizada. Dados clínicos reservados à chefia.'],
['RF-032','P0','Férias','C','Saldo, pedidos, aprovação, recusa com justificação. Saldo sem livro de origem e ajustes.'],
['RF-033','P1','Turnos e escalas','N','Não existe.'],
['RF-034','P1','Horas extra','C','Escalões, limites de referência e alertas.'],
['RF-035','P1','Ponto','C','Relógio de ponto simulado, sem equipamento real.'],
['RF-036','P1','Licenças','C','Tipos com efeito remuneratório.'],
['5.5 Salários e benefícios'],
['RF-040','P0','Rubricas','P','Catálogo com incidência de IRT e INSS versionada. Faltam natureza, unidade, fórmula e arredondamento por rubrica.'],
['RF-041','P0','Movimentos','P','Horas extra, prémios e faltas do mês. Sem catálogo geral de movimentos.'],
['RF-042','P0','Cálculo','C','Motor determinístico com memória de cálculo, regra e vigência por passo. Só regras publicadas.'],
['RF-043','P0','Comparação','C','Variação face ao mês anterior; novos trabalhadores identificados.'],
['RF-044','P0','Aprovação e fecho','C','Etapas com segregação de funções; rectificação como nova versão.'],
['RF-045','P0','Recibo','C','Recibo com memória de cálculo; imprimir ou guardar em PDF pelo navegador. Modelo oficial por validar.'],
['RF-046','P0','Exportação salarial','P','CSV genérico de pagamentos; layout de banco por confirmar.'],
['RF-047','P1','Adiantamentos e prestações','C','Descontos e empréstimos com estado.'],
['RF-048','P1','Simulação de aumento','P','Simulador de salário; não compara cenários de aumento.'],
['RF-049','P2','Remuneração complexa','N','Fora do âmbito.'],
['5.6 Obrigações e conformidade'],
['RF-050','P0','Calendário','C','Obrigações com prazo de referência (a confirmar).'],
['RF-051','P0','Estados','C','Pendente a encerrado, com rejeição e reabertura; submetido não é aceite.'],
['RF-052','P0','INSS e IRT','C','Mapas por colaborador e controlo de entrega. Não envia nada à AGT nem ao INSS.'],
['RF-053','P1','RENT e Modelo 2','N','Não preparados.'],
['RF-054','P0','Alertas','C','Gravidade, data, responsável, instrução, fonte e estado; marcar como tratado.'],
['5.7 Desenvolvimento, segurança e saúde'],
['RF-060','P1','Formação','C','Cursos e registos.'],
['RF-061/062','P2','Desempenho, carreira e competências','C','Avaliações com critérios, competências e sucessão.'],
['RF-063','P1','Segurança e saúde','P','Incidentes, exames, EPI, riscos. Sem isolamento clínico real.'],
['RF-064','P1','Saída','C','Proposta, aprovação, aplicação e fecho de conta. Só causas validadas se calculam.'],
['5.8 Portal e relatórios'],
['RF-070','P1','Portal do trabalhador','P','Simulado pelo perfil; sem autenticação.'],
['RF-071','P0','Indicadores','C','Efectivo, rotatividade, absentismo, custo.'],
['RF-072','P1','Exportação','P','Cópia de CSV e texto; sem exportação de relatórios formatados.'],
['RF-073','P2','Assistente','P','Regras fixas que respondem só com dados do sistema; sem IA externa.'],
];
const reqs=R.filter(r=>r.length>1); const cnt={C:0,P:0,N:0};reqs.forEach(r=>cnt[r[3]]++);
const lab={C:'Coberto',P:'Parcial',N:'Não coberto',S:'Só no servidor'};
const pill=s=>`<span class="p p${s}">${lab[s]}</span>`;
const rows=R.map(r=>r.length===1?`<tr class="sec"><td colspan="5">${r[0]}</td></tr>`:`<tr><td class="m">${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td><td>${pill(r[3])}</td><td>${r[4]}</td></tr>`).join('');
const tb=(h,rs)=>`<table><thead><tr>${h.map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${rs.map(r=>`<tr>${r.map((c,i)=>`<td>${i===r.length-2&&lab[c]?pill(c):c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
const proc=tb(['Processo (§6)','Estado','O que o protótipo faz'],[
['6.1 Admissão','P','Ficha e contrato; estrangeiros bloqueados; falta fluxo documental e de aprovação da admissão.'],
['6.2 Pedido de férias','C','Pedido, aprovação ou recusa com justificação, por quem tem competência (chefia só da equipa).'],
['6.3 Folha salarial','C','Preparar, verificar, aprovar RH, autorizar Finanças, processar, fechar; bloqueio sem regra publicada; rectificação com v2.'],
['6.4 Saída','C','Propor (RH), aprovar (Finanças, outro utilizador), aplicar (contabiliza). Causas não validadas: «não suportado».']]);
const perf=tb(['Perfil (§4)','Estado','Nota'],[
['Administrador','C','Não aprova o próprio processamento quando há segregação.'],
['Técnico de RH','C','Perfil «Recursos Humanos».'],
['Técnico de salários','N','Não há perfil separado; as tarefas estão no RH.'],
['Revisor/aprovador','P','Coberto por Finanças e Administrador nos fluxos com aprovação dupla.'],
['Contabilista/financeiro','C','Sem acesso a recrutamento nem a saúde.'],
['Chefia','C','Só a equipa que dirige, sem salários, sem motivo clínico.'],
['Trabalhador','P','Portal simulado, sem autenticação.'],
['Auditor/consultor','P','Leitura sim; acesso temporário por período não.'],
['Profissional de saúde','P','Só acede a Segurança e saúde; sem isolamento real dos registos.'],
['Suporte técnico','N','Não existe.']]);
const motor=tb(['Motor de regras e cálculo (§3.2, §7)','Estado','Nota'],[
['Ciclo da regra: proposta, revisão, aprovação, publicação, suspensão, revogação','C','Com aprovação dual: quem propõe não aprova, quem aprova não publica.'],
['Campos da regra (diploma, artigo, URL, interpretação, população, condições, vigência, responsável, revisão, testes)','C','Disponíveis em «Dados completos da regra».'],
['Folhas fechadas mantêm a versão da regra','C','Cada linha guarda regra, versão e entradas.'],
['Memória de cálculo por passo','C','Fórmula, entradas, resultado e regra.'],
['Dinheiro com escala e arredondamento declarados','P','AOA, 2 casas, meio para cima. O tipo decimal exacto só no servidor.'],
['Sem regra válida o sistema para','C','«Cálculo bloqueado» com a razão.'],
['Casos fora do âmbito recusados (§2.2)','C','Estrangeiros, despedimento disciplinar e por motivos objectivos.'],
['Testes fiscais aprovados por especialista','N','As regras são de demonstração e não homologadas.']]);
const nao=tb(['Secção','Estado','Nota'],[
['§9 Arquitectura (API, serviços, integração)','S','Protótipo num só ficheiro com armazenamento local, por decisão: validar fluxos antes de construir no MarkSuite.'],
['§10 Segurança e privacidade (autenticação, cifra, isolamento, auditoria protegida)','S','Perfis simulados; auditoria existe mas não é inviolável; IBAN mascarado no ecrã.'],
['§11 Interface (navegação, padrões, mensagens)','P','Menu em acordeão por tema, estados e mensagens de erro; erros junto ao campo só nos campos com asterisco.'],
['§12 Requisitos não funcionais (desempenho, disponibilidade, cópias)','S','Não aplicável a um protótipo local.'],
['§13 Migração e implantação','N','Não feita, por pedido do cliente. Há mapa de entidades em docs/.']]);
const testes=tb(['Plano de testes (§14)','Estado','Nota'],[
['Cobertura funcional','P','97 testes automáticos no núcleo de cálculo e nos fluxos; interface verificada à mão no Chrome.'],
['Testes legais e fiscais antes do piloto pago','N','Falta o especialista: casos de referência escritos, mas não aprovados.'],
['Segurança e privacidade','S','Depende do servidor.'],
['Utilização e acessibilidade','P','Foco visível, rótulos, avisos com função de alerta; sem auditoria de acessibilidade.'],
['Entrada em produção','N','Condições (parecer jurídico, fiscal, dados reais) por cumprir.']]);
const html=`<!doctype html><html lang="pt"><meta charset="utf-8"><title>Comparação protótipo RH x especificação</title><style>
@page{size:A4;margin:16mm 14mm}body{font:10.5px/1.45 "Segoe UI",Arial,sans-serif;color:#14202b}h1{font:700 22px Georgia,serif;margin:0 0 4px}h2{font:700 14px "Segoe UI";margin:20px 0 6px;color:#0b5c7a;border-bottom:2px solid #0b5c7a;padding-bottom:3px}
.sub{color:#566878;margin-bottom:12px}table{width:100%;border-collapse:collapse;margin:6px 0 4px}th{background:#eef3f6;text-align:left;font-size:9px;text-transform:uppercase;letter-spacing:.04em;padding:5px 6px;border-bottom:1px solid #b9c7d1}td{padding:4px 6px;border-bottom:1px solid #e3e9ee;vertical-align:top}tr{page-break-inside:avoid}
.sec td{background:#dfeef4;font-weight:700;color:#0b5c7a}.m{font-family:Consolas,monospace;white-space:nowrap}
.p{display:inline-block;padding:1px 7px;border-radius:9px;font-weight:700;font-size:9px;white-space:nowrap}.pC{background:#e0f2e9;color:#17744a}.pP{background:#fbeed4;color:#8f5400}.pN{background:#fbe3e1;color:#b3261e}.pS{background:#e6eaf0;color:#3d5060}
.kpis{display:flex;gap:8px;margin:8px 0}.k{flex:1;border:1px solid #d8e0e6;border-left:4px solid #0b5c7a;border-radius:6px;padding:7px 10px}.k b{display:block;font-size:20px}.box{background:#fbeed4;border-left:4px solid #8f5400;padding:8px 10px;border-radius:4px;margin:8px 0}ul{margin:4px 0 4px 18px;padding:0}li{margin:2px 0}
</style><body>
<h1>Protótipo de RH × Especificação Técnica</h1>
<div class="sub">Estado do protótipo (ficheiro index.html, SisCont) comparado com «Especificação Técnica RH Angola». Data: 3 de Dezembro de 2026 (actualizado após o desenvolvimento dos itens P0 em falta). Protótipo de validação, dados fictícios, sem servidor.</div>
<h2>1. Resumo</h2>
<div class="kpis"><div class="k"><b>${reqs.length}</b>requisitos funcionais analisados (grupos RF)</div><div class="k"><b>${cnt.C}</b>cobertos no protótipo</div><div class="k"><b>${cnt.P}</b>parciais</div><div class="k"><b>${cnt.N}</b>não cobertos</div></div>
<p>O protótipo cobre quase todo o núcleo P0 de fluxos e cálculo: ficha, contratos, ausências e férias com aprovação, folha com memória de cálculo e rectificação, obrigações com estados e evidência, regras com ciclo de aprovação, cessação com aprovação e alertas completos. Não cobre, por desenho, segurança, isolamento por empresa e armazenamento seguro, que só existem no servidor (MarkSuite). As regras fiscais carregadas são de demonstração e <b>não foram homologadas</b>.</p>
<div class="box"><b>Achado a resolver com o fiscal:</b> a tabela de IRT carregada tem duas descontinuidades: o imposto salta 12.500 Kz em 150.000 Kz e 10.750 Kz em 200.000 Kz. Os restantes limites são contínuos. Pode ser a lei ou um erro de transcrição. Registado nos testes como «a confirmar», sem alteração.</div>
<h2>2. Requisitos funcionais (§5)</h2>
<table><thead><tr><th>ID</th><th>Prio.</th><th>Requisito</th><th>Estado</th><th>Situação no protótipo</th></tr></thead><tbody>${rows}</tbody></table>
<h2>3. Processos críticos (§6)</h2>${proc}
<h2>4. Perfis e acesso (§4)</h2>${perf}<p>Critério transversal do §4 (validar identidade e âmbito no servidor): <span class="p pS">Só no servidor</span>. No protótipo os perfis só mudam o que o ecrã mostra.</p>
<h2>5. Motor de regras e cálculo</h2>${motor}
<h2>6. Matriz legal e limites do primeiro lançamento (§2.2, §3.1)</h2>
<p>As 10 fontes (LEG-01 a LEG-10) estão registadas na página <i>Regras fiscais e laborais</i>, todas «Por validar». Só Administrador ou Finanças registam a validação, e exigem a referência do parecer.</p>
<ul><li>Recusados em vez de calculados: trabalhador estrangeiro, despedimento disciplinar e por motivos objectivos, regimes sem regra publicada.</li><li>Fora do protótipo: RENT, Modelo 2, remuneração complexa, turnos.</li></ul>
<h2>7. Arquitectura, segurança, interface e não funcionais (§9 a §13)</h2>${nao}
<h2>8. Plano de testes (§14)</h2>${testes}
<h2>9. O que falta para chegar à especificação</h2>
<ul><li><b>Antes de mostrar valores ao cliente:</b> o fiscal confirmar a tabela de IRT, as taxas de INSS e os prazos; validar a matriz legal.</li>
<li><b>Ainda no protótipo, se o cliente pedir:</b> turnos (RF-033), perfil de técnico de salários e de suporte, rubricas com fórmula e arredondamento próprios (RF-040), movimentos gerais (RF-041).</li>
<li><b>Só na migração para o MarkSuite:</b> autenticação e perfis no servidor, isolamento por empresa, dinheiro em DECIMAL(18,2), auditoria protegida, armazenamento seguro de documentos e dados clínicos, parecer jurídico (Lei n.º 22/11).</li></ul>
<p class="sub">Legenda: Coberto = existe e funciona no protótipo. Parcial = existe com lacunas descritas. Não coberto = não existe. Só no servidor = depende de back-end e não se demonstra num protótipo local.</p>
</body></html>`;
fs.writeFileSync(__dirname+'/cmp.html',html);console.log(cnt,reqs.length);
