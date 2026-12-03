# Guião de demonstração do protótipo de RH

Duração prevista: 30 a 40 minutos. Objectivo: o cliente validar **fluxos, ecrãs e regras de decisão**, não valores fiscais.

## Antes de começar

1. Abra `index.html` no Chrome (basta o ficheiro, não precisa de servidor).
2. Em **Sistema › Parâmetros**, use «Repor dados de demonstração». Fica a empresa *Comercial Kilamba, Lda* com dois colaboradores (Maria Domingos, João Kiala) e a folha do mês anterior processada.
3. Deixe o **Perfil** (canto superior direito) em *Administrador*.
4. Diga logo no início: *todos os dados são fictícios; os valores fiscais ainda não foram homologados; os perfis são simulados.* O aviso laranja no topo diz o mesmo.

Os valores abaixo são os da demonstração em Novembro de 2026. Se repuser os dados noutra data, os meses mudam e os números também.

## Cena 1. Ficha do colaborador (3 min)

**Recursos Humanos › Colaboradores** → abrir Maria Domingos.

- Mostre os dados pessoais, o contrato e o histórico profissional.
- O IBAN aparece mascarado. Em «Actualizar dados pessoais e bancários» o IBAN não vem preenchido e a alteração fica registada.

**Perguntar:** faltam campos na ficha? Há dados que o RH não deveria ver, ou que a chefia não deveria ver?

## Cena 2. Folha e memória de cálculo (6 min)

**Salários › Folha de pagamento**, mês anterior (processado).

- Percorra as etapas: calculada, verificada, aprovada pelo RH, autorizada pelas Finanças, processada.
- Abra o **Recibo** da Maria (bruto 612.342,66; líquido 543.180,17) e a secção **Memória de cálculo**: cada passo mostra a fórmula, as entradas, o resultado e a regra aplicada, com a vigência e a fonte.
- Mostre que a regra de IRT cita a Lei n.º 14/25 e está marcada «demonstração, não homologada».

**Perguntar:** o cliente consegue explicar este recibo a um trabalhador com esta memória? Falta algum passo ou rubrica?

## Cena 3. Cenário fora do âmbito (3 min)

**Colaboradores** → registar uma admissão: *John Smith*, nacionalidade *Britânica*, base 500.000, admissão 02/11/2026.
Depois **Salários › Folha**, mês seguinte.

- Aparece «Não suportado; requer análise manual», com o motivo. O trabalhador estrangeiro não entra no cálculo automático.
- Explique a razão: o regime depende da residência e do visto, por isso o sistema não adivinha.
- Repare que o mês seguinte mostra variações face ao anterior (não há subsídio de Natal): é o controlo de anomalias a funcionar.

**Perguntar:** que outros casos o cliente quer que o sistema recuse em vez de calcular?

## Cena 4. Regra nova com aprovação (7 min)

**Sistema › Regras fiscais e laborais.**

1. Perfil *Recursos Humanos*: **Propor nova versão de INSS** (trabalhador 4%, patronal 9%, em vigor desde 01/01/2027, fonte à sua escolha) → **Submeter a revisão**.
2. Clique em **Comparar efeito**: sobre 300.000 Kz o INSS do trabalhador passa de 9.000 para 12.000 e o patronal de 24.000 para 27.000.
3. Perfil *Contabilista (Finanças)*: **Aprovar**, com o parecer e a evidência (campos obrigatórios).
4. Perfil *Administrador*: **Publicar**.

Pontos a sublinhar: quem propõe não aprova; quem aprovou não publica; uma regra publicada não se edita, cria-se nova versão; folhas antigas mantêm a regra da sua época; só regras publicadas entram no cálculo.

**Perguntar:** quem na empresa (ou no escritório de contabilidade) faria cada papel? É razoável exigir três pessoas, ou duas bastam?

## Cena 5. Obrigações e prazos (6 min)

**Salários › Obrigações e prazos.** Escolha o INSS do mês processado.

1. *Recursos Humanos*: **Iniciar preparação**.
2. *Finanças*: **Rever** → **Registar submissão** (data).
3. Ainda como *Finanças*, **Registar aceitação** sem comprovativo. O sistema recusa: *submetido não significa aceite*.
4. Preencha a referência do comprovativo e confirme.

Diga com clareza: o protótipo **não envia nada** à AGT nem ao INSS. O envio é manual e o sistema guarda a data, o comprovativo e o resultado.

**Perguntar:** o cliente submete pelo portal ou pelo contabilista? Que comprovativos guarda hoje?

## Cena 6. Rectificação depois de fechar a folha (6 min)

**Salários › Folha**, mês processado.

1. *Administrador*: **Fechar o mês**.
2. *Recursos Humanos*: **Propor rectificação**, prémio de 50.000 para a Maria, motivo «Prémio aprovado depois do fecho».
3. *Finanças*: **Aprovar**. *Administrador*: **Aplicar**.
4. Resultado: folha em **v2**, líquido da Maria de 543.180,17 para 582.465,17 (Δ +39.285,00). A v1 fica guardada e só a diferença é lançada na contabilidade.
5. Volte a **Obrigações e prazos**: se a obrigação já tinha sido submetida, aparece o alerta *valor processado diverge do reportado* e o sistema impede confirmar ou encerrar até a reabrir.

**Perguntar:** que correcções acontecem mais depois do fecho? O que falta ajustar (salário base, subsídios)? *O protótipo só ajusta horas extra, prémios e faltas.*

## Cena 7. Bloqueio por falta de regra (3 min, deixar para o fim)

**Sistema › Regras fiscais e laborais**: *Administrador* → **Suspender** a tabela de IRT, com motivo. Em **Salários › Folha** de um mês sem processamento aparece «Cálculo bloqueado» com a razão. O sistema prefere parar a usar outra regra em silêncio.

**Depois desta cena, reponha os dados de demonstração:** uma regra suspensa não se reactiva neste protótipo, só se cria nova versão.

## O que o protótipo não faz (diga antes de lhe perguntarem)

- Não tem autenticação, cifra nem isolamento real entre empresas. Isso vem com o MarkSuite.
- Não comunica com a AGT, o INSS, bancos nem relógios de ponto reais.
- Não calcula estrangeiros, regimes especiais, nem indemnizações de cessação como valores homologados.
- RENT e Modelo 2 ainda não estão preparados.
- Os escalões de IRT, as taxas de INSS e os prazos são os de referência da especificação e **ainda não foram validados** pelo vosso fiscal.

## O que anotar no fim

Para cada cena: o cliente percebeu sozinho? O que pediu a mais? O que retiraria? Estas respostas fecham o âmbito do primeiro incremento no MarkSuite.

## Cena extra: chefia, ausências e cessação (8 min, opcional)

1. Perfil *Gestor de equipa*: aparece o seletor «Chefia». Só se vê a equipa dessa chefia, sem salários, e as ausências por doença, acidente ou maternidade surgem como «motivo reservado».
2. **Faltas e licenças**: todo o registo fica «por decidir» e só desconta ou conta depois de aprovado por outro utilizador. Recusar exige justificação (também nas férias). O RH pode registar uma «excepção autorizada», que fica assinalada.
3. **Rescisão**: *RH* propõe → *Finanças* aprova → *Administrador* aplica (só aí contabiliza). Despedimento disciplinar e por motivos objectivos mostram «Não suportado; requer análise manual».

## Cena extra: faltas seguidas, advertências e atestados (8 min, opcional)

1. Perfil *Recursos Humanos* › **Início**: aparece o alerta «João Kiala não compareceu há 2 dias úteis seguidos», com gravidade, responsável, fonte e instrução. *Propor medida*: o sistema sugere a da escala (advertência verbal, depois escrita, suspensão, processo disciplinar).
2. *Administrador* aprova (quem propôs não aprova). Se a medida for escrita ou mais grave, o RH regista antes a **audição do trabalhador**. Só então se aplica. Nada é aplicado sozinho.
3. **Tempo e Férias › Atestados médicos**: o RH anexa o ficheiro (PDF, PNG ou JPG). Enquanto está por decidir, os dias não contam como falta. Outro utilizador **aceita** (cria a ausência por doença aprovada) ou **rejeita** com motivo (os dias voltam a contar).
4. O limite de dias e a escala de medidas mudam-se em **Regras fiscais e laborais**, com aprovação. São valores de demonstração, não homologados.
