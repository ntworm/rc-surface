# RC Surface: guia do usuário

Este guia descreve o controlador do celular durante a montagem, a passagem de
som e a apresentação.

> O RC Surface suporta um controlador por vez: opere a performance pelo celular ou desktop, nunca ambos simultaneamente.

---

## Controle em tempo real

XY, MIX e os valores dos sensores usam um fluxo de controle separado. O
primeiro quadro é enviado na hora, e o tráfego seguinte é agrupado com um
espaçamento mínimo de 8 ms. Esse é um limite de despacho, não uma promessa de
latência ponta a ponta. Posições contínuas mais novas substituem as que ainda
não foram enviadas, e as bordas dos pads mantêm a ordem.

**Smooth = 0** não acrescenta rampa ao mapeamento. Valores de Smooth
explícitos, envelopes musicais e o comportamento de perda segura continuam
valendo. Escolha uma faixa, um plug-in e um parâmetro
ou selecione **Tempo** diretamente.

O armazenamento do host fica isolado em `surface-v2`, e o payload de
performance usa o schema 2. A latência física no LUNA não tem benchmark
registrado.

Recarregue a página do celular depois de atualizar o complemento.

## 1. A tela do celular

A interface do celular é uma página só, com sete abas. Troque pelos botões da
faixa de cima:

| Aba | O que faz |
| --- | --------- |
| PERF | Performance: pads, XY, LFOs, squares, atalhos UTIL |
| MIX | Oito knobs e oito faders, para o mixer |
| SNP | Snapshots: 8 slots de captura, com morph entre eles |
| SNS | Sensores: leitura ao vivo de movimento e orientação |
| AUD | Microfone e as entradas de análise de áudio |
| VID | Câmera, rastreio de mãos e poses estáticas aprendidas |
| REC | Grave na sessão e confira os takes |

A faixa de cima também tem os modos **MAP / AUT / CFG**, perto do indicador de
BPM, e mais **SYNC**, **TELA CHEIA** e **CALIBRAR** contextual em SNS, AUD e
VID. Veja [§ 7 Controles da barra superior](#7-controles-da-barra-superior) e
[§ 8 Modo MAP](#8-modo-map).

O ícone de engrenagem na barra de cima abre os ajustes da aba atual. PERF abre
o Deep Sync. VID abre os ajustes de reconhecimento e de perda de tracking. AUD
reutiliza os controles de entrada e de análise. SNS mostra as capacidades dos
sensores, com ações explícitas de habilitar e calibrar. MIX e SNP não têm
engrenagem no cabeçalho. Abrir os ajustes nunca inicia uma câmera, um microfone
ou um pedido de permissão de sensor. Os controles rápidos de CONF e REC e o
**CALIBRAR** contextual continuam disponíveis.

---

## 2. Modos de pad (A / B / C / D)

O seletor de modo fica na coluna do meio da aba PERF:

```
┌───┬───┬───┬───┐
│ A │ B │ C │ D │
└───┴───┴───┴───┘
```

O modo escolhido vale para **os 12 pads** (`pad-1`..`pad-12`), **os oito slots LFO** (`toggle-1`..`toggle-8`, `T1`..`T8`). O modo é compartilhado: você
escolhe uma vez e todo controle que herda o Global segue a mesma regra. Um controle pode trocar o modo no próprio CFG.

### Modo A: Momentâneo (padrão)

- Um pad comum começa em zero e o valor sobe com o arrasto; soltar manda zero. Um pad mapeado só para Trigger Note manda o nível de toque cheio (Máximo por padrão, ajustável no CFG dele). Um pad mapeado só para Jump to Cue age no toque em qualquer modo.
- Arraste **na vertical** para escalar o valor de `0` no ponto de soltura até
  `1` no topo da faixa de arrasto.

### Modo B: Hold

- O toque trava o controle **ligado**; soltar sem arrastar volta a
  desligá-lo. Qualquer movimento, vertical ou horizontal, mantém segurado até
  você arrastar o valor de volta a zero de propósito.
- Para squares especificamente (veja [§ 4](#4-pulso-square)): um toque
  desliga; soltar com amplitude abaixo de `0.02` também desliga. Arrastar a
  velocidade na horizontal mantém o square ligado enquanto há amplitude.

### Modo C: Toggle

- Um toque liga; outro toque desliga.
- Um arrasto vertical curto com ele ligado remodula o valor sem desligar. O
  arrasto é ignorado pelo estado do toggle.
- Ao ligar por toque, o valor volta para o último que você usou neste modo. Se
  você nunca definiu um, o padrão é `1`.

### Modo D: Burst

- O toque dispara um envelope de uma vez só, com pico em `1`.
- Arraste **na vertical enquanto segura** para modular o pico entre `0.15` e
  `1`.

O modo D vale para todo controle que ele alcança, não só para os pads. O
valor de um pad sobe e desce, e um LFO ou square abre a profundidade no
attack e fecha no release. Em `FREE` o envelope padrão é de 520 ms com 70 ms de
attack, a menos que o controle tenha duração e attack próprios. Em `SYNC` a duração vem do andamento do LUNA, e
**Ajustes de Deep Sync → Config de burst (pad modo D)** escolhe qual:

| Controle | O que faz |
| --- | --- |
| Duração (subdivisão) | De um compasso até 1/16. A 120 BPM, `1 beat` dá 500 ms. |
| Attack | Arraste o pico ao longo do envelope desenhado. No celular, pressione e segure o pico por cerca de 0,6 s antes; rolar sobre o envelope curto nunca o altera. |

Abaixo do desenho o painel escreve o ajuste resolvido: a subdivisão, o
andamento pelo qual ela é multiplicada, a fonte de clock por trás desse
andamento, e os milissegundos resultantes. Leia essa linha quando uma duração
não se comporta. Um andamento desatualizado, uma fonte de clock diferente e o
`FREE` sobrepondo a grade parecem a mesma coisa até a linha dizer qual é. Com o
`SYNC` desligado, a grade de duração fica apagada, porque nada do que ela
oferece chega no burst.

Com `SYNC` a duração segue a grade, então o stab começa na posição da grade.
No `FREE` o burst mantém o envelope livre (520 ms e 70 ms de attack por padrão, ou a duração e o attack do próprio controle) e ignora os dois controles. Se o LUNA
ainda não informou um andamento, a duração usa 120 BPM em vez de ficar muda.

---

## 3. Oito toggles (T1–T8)

Os oito slots (`toggle-1`..`toggle-8`) usam o mesmo componente e começam em
**Global** para onda, modo e tempo. No CFG, escolha **Sine, Triangle, Ramp Up,
Ramp Down ou Square**. Um título TOGGLES centralizado
agrupa T1–T4 acima de T5–T8. Cada slot mostra um rótulo curto da onda e seu modo
efetivo A/B/C/D.

As cores de ativação seguem os pads: A azul, B âmbar, C verde e D rosa.
A onda não introduz uma segunda paleta. Arraste horizontalmente para velocidade
e verticalmente para profundidade; esses dois valores não estão no CFG. A para ao soltar,
B mantém um ajuste arrastado, C alterna e D executa um burst. Duração/ataque do
burst e snapshots continuam disponíveis.

O CFG fica compacto: onda, modo, tempo e seletor de subdivisão em SYNC. Só
oferece ritmos válidos para o BPM e a onda atuais; Square também considera
ratchet e swing. Um pin que o BPM atual não suporta mostra o ritmo efetivamente
limitado. FREE oculta a subdivisão. Abra **Avançado** para fase e swing/ratchet da Square.
O corpo do menu rola dentro dos limites da tela.

Salvar e carregar projeto/preset/snapshot preserva a herança Global; isso não
vira um modo A ou Sine fixo. Uma escolha local afeta apenas aquele slot.
Restaurar padrões globais remove os overrides.

Tetos conservadores do gerador: senoide 4 Hz, triângulo/rampas 3 Hz, pulso
Square 15 Hz incluindo ratchet. São limites de software, sem garantia de
fidelidade física medida no LUNA.

## 4. Pulso Square

Square alterna entre **0 e a amplitude escolhida**: com 50% de amplitude,
alterna 0%/50%. Ela inclui swing e ratchet (1–4); não existe onda nem controle
Stutter separado. O pulso não amostra nem repete áudio; o efeito musical depende do destino
mapeado. Qualquer T1–T8 pode usar Square.

O indicador local acompanha o gate real, com uma régua fina de valor. É uma
prévia, sem confirmação de entrega ao LUNA; a tela pode perder pulsos rápidos.
Trocar de/para Square interrompe o algoritmo anterior antes do próximo toque.

## 5. Atalhos PERF UTIL

A aba PERF tem um bloco `UTIL` compacto, para ações que você precisa durante um
set sem sair da superfície de performance.

- **CAP** arma a captura de snapshot direto da página PERF.
- **1-4** recuperam os slots de snapshot 1 a 4.
- **CAP + 1-4** salva o estado atual de performance naquele slot.
- **OFF** cancela o morph de snapshot em andamento, desliga pads, LFOs e
  squares, para qualquer loop de AUT que esteja tocando e devolve os XY pads
  ao centro (os loops gravados continuam salvos). Não mexe nos knobs e faders da MIX,
  nem em sensores, áudio, visão ou transporte.

---

## 6. Painéis XY

XY1 e XY2 têm controles idênticos. Abra CFG no painel desejado e escolha
Estático ou Física. Estático fica onde você solta. Física continua em movimento
e ricocheteia; atrito (0,002–0,05), ricochete (0–0,95) e velocidade (0,1–4×)
são independentes em cada painel. Ambos começam Estáticos. Velocidade escala o
movimento livre; atrito controla a desaceleração.
Trocar para Estático interrompe o movimento residual. Consultar CFG não emite valor.

Cada eixo é mapeado separadamente como `xy-1.x/y` ou `xy-2.x/y`. Setters de
posição e OFF interrompem o movimento; OFF centraliza os dois. A configuração
é guardada com o perfil de performance, os presets e os snapshots.
`xy-N.friction`, `.bounce` e `.speed` também são setters numéricos locais; os
mappings para destinos do LUNA continuam sendo os eixos X/Y.

---

## 7. Controles da barra superior

Três botões na faixa de cima, presentes em todas as páginas.

### SYNC

Alterna o clock de BPM entre **SYNC** (travado no LUNA) e **FREE** (interno).

- **SYNC** (ciano): as taxas de LFO e square ficam quantizadas ao BPM do LUNA,
  o burst do pad modo D tira a duração da grade (veja
  [§ 2](#2-modos-de-pad-a--b--c--d)), e uma transição de snapshot em Sync faz o
  mesmo (veja [§ 10](#10-aba-snp)). O header mostra o BPM
  atual (`120.0 BPM`, e assim por diante).
- **FREE** (âmbar): o celular roda o próprio clock. Use quando o LUNA não está
  rodando, ou quando você quer andamento interno independente dele.

Apertar SYNC restaura o BPM da sessão, como informado na última transmissão do
LUNA.

### CALIBRAR

CALIBRAR funciona por página: aparece somente em **SNS**, **AUD** e **VID**.
Cada página começa **Não calibrado** e mantém seu próprio estado nesta sessão do
navegador. Trocar de página cancela uma coleta em andamento, mas não uma
calibração já concluída em outra aba. Recarregar a página restaura as três.

- **SNS:** mantenha o celular parado na postura neutra desejada e aperte
  CALIBRAR. Um segundo de leituras novas e estáveis define a orientação neutra.
  Girar a tela invalida essa referência. Isso não zera a aceleração.
- **AUD:** ative a entrada escolhida e mantenha um trecho representativo tocando
  no volume normal por cinco segundos. A calibração ajusta somente a **resposta
  dos controles RMS/envelope**, com ganho limitado (0,25–8x), não o volume no
  LUNA, EQ, ganhos dos detectores, limiares, RELEASE ou SUAVE. Não remove ruído.
  Silêncio não é um trecho válido. Desligar/trocar a entrada restaura o ajuste.
- **VID:** ative a câmera, fique no enquadramento de uso e levante a mão de
  controle. Durante quatro segundos, a página verifica luminosidade, excesso de
  luz e continuidade das detecções reais da mão. Só ativa exposição/foco contínuos
  se a câmera oferecer suporte e confirmar a alteração. Caso contrário, informa
  que verificou a câmera sem alterar ajustes. Luz ruim ou mão ausente pedem nova
  tentativa. Coordenadas, posição neutra da mão, gestos
  aprendidos e confiança do MediaPipe nunca são modificados.

A faixa compacta explica o que fazer e mostra o progresso. **CANCELAR** interrompe
a coleta; **RESTAURAR** retorna à resposta padrão da página e aos ajustes de
câmera anteriores à calibração. Falha/cancelamento do vídeo desfaz seus ajustes.
Recalibrar substitui a calibração anterior daquela aba. O botão não ativa
microfone/câmera sozinho. Isso não é calibração de latência.

### TELA CHEIA

Alterna o **modo tela cheia**:

- Pede tela cheia ao navegador, para a interface ocupar o aparelho inteiro.
- Mantém na tela o cabeçalho compacto, as abas, o status e o transporte; some
  só o que não é essencial: o título da seção, a dica e o readout do XY.
- O controle do cabeçalho é um ícone fixo de expandir/recolher, sem nenhuma
  palavra visível. O título e o nome de acessibilidade dele são localizados,
  então um leitor de tela anuncia no seu idioma. Aperte o mesmo ícone de novo
  (ou saia da tela cheia pelo navegador ou pelo sistema) para sair do modo.

O modo tela cheia deixa mais espaço para os controles. Outros aplicativos
ainda podem interromper a tela cheia.

> **Limitação conhecida:** ligar o sensor de áudio ou a câmera com
> o modo tela cheia pode fazer o Chrome sair da tela cheia. No Samsung
> S25F testado, a tela cheia pode não voltar a ficar disponível até a aba do
> controlador ser fechada e aberta de novo. Quando der, ligue áudio e câmera
> antes de entrar no modo tela cheia. Quando a tela cheia cai desse jeito, o
> modo sai junto, em vez de deixar o ícone de recolher ATIVO numa
> página que já não está em tela cheia.

### Cabeçalho contextual e ajustes do TRN

O cabeçalho mostra só o que age na aba atual: **AUT** no PERF (loops do XY 1/XY
2), **CFG** no PERF e no MIX, e **MAP** em todas as abas menos REC. Sair de uma
aba desliga o modo que ela não aceita; um MAP aberto fecha ao entrar no REC, sem
mudar mappings. A composição original das abas e do transporte permanece; controles comuns
mantêm a posição entre abas. O ícone de expandir/recolher da tela cheia e o
status continuam visíveis, inclusive no modo tela cheia e em telas estreitas
na horizontal.

Abra **TRN** para controlar a reprodução e navegar pelos marcadores. Confira a posição no LUNA antes de tocar em **PLAY**. Use **STOP** antes de preparar a gravação.

## 8. Modo MAP

Toque **MAP**, perto do indicador de BPM, para entrar no modo de mapeamento
pelo celular. Isso não abre outra página no navegador; ele sobrepõe um fluxo de
mapeamento em cima do controlador de verdade, para você escolher o controle que
já está usando.

### Escolher um controle

Com o modo MAP ativo, os controles mapeáveis da página visível ficam
selecionáveis, com contorno e rótulo azuis. Isso inclui:

- Controles da PERF: pads, XY pads, LFOs, squares.
- Controles da MIX: knobs e faders.
- Controles de sensor, na lista de fallback do painel do MAP.

Toque num controle destacado para escolher. Nos XY pads, o editor expõe os
eixos separadamente:

- `xy-1.x` / `xy-2.x`: eixo horizontal.
- `xy-1.y` / `xy-2.y`: eixo vertical.

### Bind num parâmetro

Toque em **Bind** e escolha um destino disponível no LUNA. Por exemplo, selecione uma faixa e seu volume. Defina uma faixa de saída pequena e mova o controle devagar. Confira o volume no LUNA antes de ampliar o intervalo.

### Trigger note numa track MIDI

Use **Trigger Note** quando um controle do celular deve mandar uma nota MIDI,
em vez de mover um parâmetro continuamente.

1. Escolha um pad, LFO, square, eixo de XY, knob ou fader no modo MAP.
2. Toque **Trigger Note**.
3. Escolha uma track MIDI.
4. Escolha a nota e a intensidade. Teste com volume baixo e confira se a nota para ao soltar o pad.

### Modo Trigger Note (`trigger_note`)

Use **Trocar** para selecionar outro destino MIDI.

- **Nota e Oitava:** Escolha a nota (C a B) e a oitava (-2 a 8). O editor calcula o número MIDI padrão (C-2 = 0, C2 = 48, G8 = 127). Notas acima de G8 (MIDI 128+) são rejeitadas.
- **Velocity:** Ajuste a intensidade da nota MIDI (1 a 127, padrão 100).
- **Tempo:**
  - `immediate` (Agora): Dispara a nota imediatamente ao reconhecer o gesto.
  - `beat` (Próx. Tempo): Quantiza o Note-On para o próximo tempo musical (semínima) com base na posição fresca do transporte.
  - `bar` (Compasso): Quantiza o Note-On para o próximo início de compasso.
- **Gate:**
  - `pulse` (Curta): Dura pela fração musical escolhida. Notas sincronizadas novas usam **1/4 de compasso** por padrão; opções: 1/16, 1/8, 1/4, 1/2, 1, 2 ou 4 compassos. Também é possível escolher milissegundos livres (20–2000 ms). Mapeamentos antigos preservam seus milissegundos.
  - `hold` (Enquanto Pressionado): Sustenta a nota enquanto o gesto ou controle estiver sendo segurado.
  - `hold` é incompatível com tempo sincronizado (`beat` ou `bar`). Ao escolher tempo sincronizado, o gate é automaticamente forçado para `pulse`.
- **Organização do editor:** Destino aparece uma vez, seguido de Nota (nota, oitava, número MIDI e velocity fixo) e Disparo (quando tocar e por quanto tempo). Sair de Agora para Próx. Tempo ou Compasso abre Musical, 1/4 de compasso automaticamente, inclusive após Enquanto Pressionado. Escolha ms explicitamente para duração livre; presets antigos em milissegundos permanecem intactos ao abrir.
- **Duração musical:** Disponível com Curta em Agora, Próx. Tempo e Compasso. Clique diretamente na fração, sem lista ou estimativa em ms. Agora começa imediatamente e usa o BPM/compasso conectado do LUNA para desligar a nota, inclusive com o transporte parado. Metadados musicais desconhecidos ou desconectados bloqueiam a nota com feedback; ms continua disponível. Enquanto Pressionado segue a soltura real do gesto, sem duração fixa.
- **Avançado:** Recolhido por padrão; contém limiar de disparo e comportamento real de perda de sinal. Bind e Trigger Note são escolhidos na entrada, sem repetir o seletor de modo aqui. Presets ficam recolhidos; Bind, Trigger Note, Desfazer o bind, Limpar o controle e Limpar todos os mapeamentos ficam logo abaixo do título do controle e acessíveis durante a rolagem. Vários mapeamentos formam um bloco identificado, com tipo Bind/Trigger Note e destino em cada linha selecionável. Só feedback de nota com conteúdo aparece.
- **Bind:** Botões diretos de Contínuo/Alternar e Linear/Exp/Log/S precedem o gráfico interativo ocupando a largura disponível. Saída mínima/máxima, Drive, Compressão e Suavização são os faders principais. Os três pontos do gráfico seguem a saída efetiva após Drive e Compressão; saída mínima/máxima continuam sendo os limites usados para escalar essa resposta. Arrastar um ponto considera essas configurações, e uma resposta saturada ou plana mantém os valores limitados. Entrada mínima/máxima, escala do alvo, retomada, perda de sinal, valor inativo e neutro ficam em Avançado. Alças menores conservam área de interação maior e reset por duplo clique. No celular, os três pontos do gráfico só editam depois de pressionar e segurar um deles por cerca de 0,6 s: ele ganha um anel, então arraste e solte. Toque rápido, rolagem ou toque no fundo nunca alteram valor; cancelar (gesto do sistema, sair do painel, trocar de aba ou perder a conexão) restaura o valor que o ponto tinha ao ser selecionado. O mouse continua arrastando direto e o duplo clique continua resetando.
- **Ciclo Seguro e Cancelamento:** Notas Próx. Tempo/Compasso ainda não enviadas são canceladas ao parar o transporte, mudar fórmula, saltar em seek/loop, detectar relógio desatualizado (>1000 ms), remover bind ou perder conexão. Uma nota Próx. Tempo/Compasso que já está soando é desligada ao parar o transporte, perder o relógio, remover bind ou perder conexão; depois de seek, salto de loop ou mudança de fórmula, ela termina no próprio Note-Off. Notas Agora não dependem do transporte: Curta termina no próprio Note-Off e Enquanto Pressionado quando o gesto ou controle é solto; remover bind ou perder conexão as desliga antes. Eventos mais de 20 ms atrasados são descartados. O agendamento opera por lane de track, com política de latest-wins e um limite de 64 lanes ativas. Na mesma track, uma nota nova aposenta o timer e envia o OFF anterior antes de seu ON, recebendo a duração integral.

### Campos do editor de mapeamento

Cada destino mapeado pode ser ajustado pelo celular:

| Campo | Significado |
| ----- | ----------- |
| Mode | `continuous`, `toggle` ou `trigger_note`. No modo `trigger_note`, os sliders contínuos (curva, faixas in/out, drive, comp, smooth) ficam ocultos, mas seus valores são preservados se você alternar de volta. |
| Curve | `linear`, `exponential`, `logarithmic`, ou `s-curve`. |
| Target scale | `Auto` mantém mixer e andamento lineares e usa percurso geométrico para faixas de frequência largas e positivas que ele reconhece; `Linear` ou `Geometric` explícitos passam por cima do Auto, quando o destino permite. |
| In Min / In Max | A faixa de entrada lida do controle do celular. |
| Out Min / Out Max | A faixa de saída mandada para o destino no LUNA. |
| Drive | Empurra a curva de resposta para cima ou para baixo. |
| Comp | Comprime ou expande o meio da curva de resposta. |
| Smooth | Acrescenta suavização, para reduzir saltos bruscos de valor. |
| Threshold | Limiar, para os modos não contínuos. |
| MIDI Note | Pitch e oitava, para mapeamentos de trigger note fixa (C-2 a G8). |
| Velocity | Velocity MIDI para trigger note fixa (1 a 127). |
| Timing | Quantização do agendamento da nota (`immediate`, `beat`, `bar`). |
| Gate | Duração da nota (`pulse` com duração configurável, ou `hold`). |

O canvas de curva mostra a forma de resposta atual e um ponto em movimento com
a entrada e a saída ao vivo do controle escolhido no modo contínuo.
As entradas do celular chegam no motor de mapeamento num único domínio
normalizado `0..1`. Centroide, Dispersão e Rolloff mostram Hz na AUD, mas
mapeiam nesse mesmo domínio `0..1`. Pitch, nota detectada e BPM do áudio não
são fornecidos. A escala do destino converte esse
domínio comum na faixa real do parâmetro
do LUNA, e limita no momento da escrita.

### Presets, refresh e desfazer bind

O painel do MAP salva, carrega e apaga presets locais de mapeamento. Os presets
ficam guardados no armazenamento do complemento, no computador.

Use **Refresh** se as tracks ou devices do LUNA mudaram com o modo MAP aberto.
Use **Unbind Target** para remover um destino do controle escolhido, ou
**Clear All** para remover todos os mapeamentos daquele controle.

Remover ou substituir um mapeamento cancela os comandos de parâmetro ainda
não enviados. Um comando já enviado ao LUNA pode terminar; isso não desfaz
uma alteração anterior. Notas de trigger mantidas são liberadas quando o
mapeamento é removido. Se o salvamento falhar, o mapeamento anterior continua
ativo: resolva o erro antes de considerá-lo removido.

Ao sair do modo MAP, o celular volta para a página de performance anterior e o
toque volta a se comportar normalmente.

---

## 9. Aba MIX

A aba MIX tem oito knobs (`knob-1`..`knob-8`) e oito faders
(`fader-1`..`fader-8`).

Os dois painéis dividem igualmente a largura e a altura disponíveis, inclusive
na TELA CHEIA. Knobs planos com arco ficam em uma grade 4×2; a faixa de arrasto não muda.
IDs 1–6 e perfis antigos continuam compatíveis; 7–8 são controles adicionais.
Use Tab e setas (Shift para passos maiores), Home/End para os limites. O reset
do knob volta a 50%; o reset dos faders é descrito abaixo.

### Knobs

- **Arraste na vertical** para definir o valor (`0..1`).

### Faders

- **Arraste na vertical** para definir o valor (`0..1`).
- **Clique duplo ou toque duplo** volta à posição inicial: 85% em mapeamentos
  normais, 50% em parâmetros bipolares como pan. São posições normalizadas da
  superfície; a faixa do parâmetro mapeado determina o valor real em dB.
- Visual: um cursor sobre uma trilha, com a trilha preenchida de baixo até o
  valor atual. Um fader ligado a um parâmetro bipolar, como o pan, preenche a
  partir do centro: o meio é o repouso dele, não meio curso.

Os dois painéis usam a faixa vertical de arrasto da
[§ 13](#13-referencia-rapida).

Na aba MIX você liga volume, pan, sends, EQ e macros do
LUNA. Toque **MAP**, depois toque num knob ou fader, para fazer o bind direto
pelo celular.

---

## 9.5 Modo Config (CFG)

Toque em CFG no cabeçalho e depois no controle. Segurar um controle durante a performance não entra em CFG; o clique direito no desktop só configura depois de ativar CFG. Os oito LFOs oferecem
os mesmos ajustes de onda/modo/ritmo; Square acrescenta swing e ratchet.
Os dois XY oferecem Estático/Física; atrito, ricochete e velocidade aparecem só
em Física. Trocar para Estático preserva esses ajustes para depois. Pads mantêm
A/B/C/D; knobs, alcance do gesto; faders, valor de reset. Reset remove o override
daquele controle; segurar CFG lista overrides e oferece Limpar todos. Esc ou toque
fora fecha o menu.

Onda, modo e tempo usam botões diretos, sem dropdowns; escolher mantém o editor
aberto. Em SYNC, expanda Subdivisão para escolher Global, Auto ou valor da nota
com Reta/Pontuada/Tercina. Só aparecem combinações suportadas pela onda efetiva,
BPM, swing e ratchet, inclusive quando a onda herda Global. FREE oculta essa
seção. Avançado começa recolhido. Os valores dos toggles animam toda a largura
com a cor do modo A/B/C/D.

Cada pad mostra os ajustes do seu modo efetivo, inclusive quando herda Global:

- A: nível ao tocar, curso do arrasto (40–400 px) e resposta Linear/Fina/Rápida; soltar continua enviando zero.
- B: curso/resposta e Manter valor ou Zerar num toque sem arrasto. Toque cancelado não zera o latch.
- C: curso/resposta e Lembrar último ou nível Fixo ao ligar. Outro toque continua desligando para zero.
- D: tempo Global/SYNC/FREE, duração musical ou 40–10000 ms, proporção de ataque e pico. Duração/ataque efetivos aparecem; o piso de transmissão continua um frame de 30 Hz. Ajustes valem no próximo gesto.

Fina dá precisão a movimentos pequenos; Rápida alcança mudanças maiores antes.
Esses níveis controlam o sinal mapeado, não a velocity da nota MIDI. Threshold e
velocity de Trigger Note continuam no MAP. Trocar o modo solta o estado anterior
com segurança. Ajustes individuais entram no perfil de performance e snapshots.
Com CFG ativado, segundo clique direito no mesmo controle fecha seu editor; em outro, troca o editor. CFG permanece ligado até desligar pelo botão do cabeçalho.
Trocar onda, inclusive Square, mantém o toggle ativo sem novo toque; burst do modo
D conserva o fim original. Preenchimento usa transformações e evita reescrever
rótulos/rastros sem mudança; fluidez no dispositivo ainda exige teste físico.

Ajustes de LFO/XY
também passam pela preferência de performance do host, nos perfis de projeto e
nos presets nomeados.
A configuração salva preserva a herança Global; carregar não transforma o modo
global em override por slot. Snapshot inclui configurações e valores atuais. Isso não salva a sessão do LUNA.
Overrides de knob/fader continuam locais ao celular.

## 10. Aba SNP

A aba SNP captura o **estado de todos os controles de performance** num
instante, e deixa você interpolar entre os snapshots capturados.

### Slots

Oito slots, numerados de `1` a `8`. Slots vazios mostram `VAZIO`; os
preenchidos mostram o número do slot.

### Capturar

1. Deixe os controles (pads, XY, LFOs, squares, knobs, faders) no estado que
   você quer guardar.
2. Aperte **CAPTURAR** (o botão vermelho de gravação).
3. Toque num slot vazio. O slot passa a guardar o estado atual.

### Limpar

**Limpar slots** apaga os oito slots.

### Tempo de morph

O slider à direita dos controles define quanto tempo leva a transição até o
snapshot chamado. O
par **Free / Sync** acima dele decide o que o slider significa:

- **Free**: o slider é em segundos, de `0.1 s` a `5.0 s`, padrão `1.0 s`. A
  transição ignora o andamento do LUNA.
- **Sync**: o slider escolhe uma duração musical, e a leitura mostra `4 tempos`
  ou `1/4 tempo` em vez de um número de segundos:

  | 16 tempos | 8 tempos | 4 tempos | 2 tempos | 1 tempo | 1/2 tempo | 1/4 tempo | 1/8 tempo | 1/16 tempo |
  | --- | --- | --- | --- | --- | --- | --- | --- | --- |

  A duração é lida do andamento do LUNA no início da transição, então mudar o
  andamento move todas as transições seguintes sem tocar no slider. A 120 BPM,
  `4 tempos` dá 2 segundos. Cada tempo aqui é uma semínima, independente do compasso.

Essas subdivisões retas também aparecem na grade do square; LFOs têm sua própria
grade rítmica ampliada dentro do teto da forma escolhida. As transições de snapshot também
oferecem 8 e 16 tempos de semínima para gestos mais lentos. Se o LUNA ainda não informou um andamento, a
duração cai para 120 BPM em vez de travar.

### Modos de morph

- **Grade (1-8)**: toque em qualquer slot para fazer morph do estado atual até
  o estado do slot, ao longo do tempo de morph. Toque em outro slot para fazer
  morph de novo. O Tempo de transição (configurado pelos controles Free / Sync)
  aplica-se somente à Grade.
- **Vetor XY (1-4)**: aparece um pad vetorial 2D para interpolação direta,
  sem Transition Time. O pad tem quatro cantos, cada um ligado a um snapshot.
  Arraste o ponto dentro do pad para misturar os quatro contínua e instantaneamente;
  o bloco de tempo de morph (slider Free/Sync) fica desabilitado no modo Vetor.

Os parâmetros mapeados no LUNA acompanham o morph durante a transição. Se um
LFO, square, knob ou fader está mapeado no LUNA, o valor mapeado se move ao
longo da transição, em vez de esperar o morph terminar.

---

## 11. Aba SNS

Leituras ao vivo dos sensores do celular. Não há controles aqui: são os
valores sendo transmitidos para o LUNA, para você conferir que funcionam e
mapear em outro lugar.

### Estado do sensor

Cada painel mostra o estado atual do sensor, informado separadamente por API:

- `ready`: leituras reais e finitas estão chegando e podem ser mapeadas.
- `waiting` / `no-readings`: a página aguarda a primeira leitura. Um
desktop sem hardware de movimento permanece aqui; isso é silêncio, nunca
uma negação de permissão.
- `lost`: um sensor que funcionava parou de entregar por mais de dois
segundos. Valores antigos são descartados e deixam de ser mapeados.
- `denied`: a permissão do navegador foi recusada explicitamente.
- `error`: a chamada de permissão falhou; tente novamente pelo botão.

Movimento e orientação são rastreados de forma independente: uma API negada
não afeta a outra. Os sensores começam automaticamente quando o navegador
permite. Se o acesso precisar de um toque, abra **SNS**, toque no ícone de
engrenagem da barra de cima e depois em **Ativar sensores**. Você pode repetir depois de uma
recusa ou de um erro. Câmera e microfone exigem permissões próprias.

### MOVIMENTO

Seis eixos, do acelerômetro e do giroscópio:

- `GX`, `GY`, `GZ`: velocidade angular do giroscópio (rad/s)
- `AX`, `AY`, `AZ`: aceleração linear (m/s²)

Os valores chegam nos mapeamentos como:

- `sensor.motion.ax`, `sensor.motion.ay`, `sensor.motion.az`
- `sensor.motion.gx`, `sensor.motion.gy`, `sensor.motion.gz`

### ORIENTAÇÃO

Três ângulos, do sensor de orientação do aparelho:

- `YAW` (alpha): direção, como uma bússola
- `PITCH` (beta): inclinação para frente e para trás
- `ROLL` (gamma): inclinação para os lados

Os valores chegam nos mapeamentos sob `sensor.orient.*`. O yaw aparece com uma
órbita de bússola; pitch e roll com órbitas de nível.

A calibração SNS só começa com leituras novas e finitas nos três eixos de
orientação. Em um desktop sem hardware de movimento, o CALIBRAR mostra o aviso
neutro "Sem leituras de movimento neste dispositivo", em vez de um erro de
permissão.

### VISÃO LOCAL

Duas chaves: mostram e escondem os painéis de MOVIMENTO e ORIENTAÇÃO nesta aba.
Elas mexem só no que é exibido aqui. **Não** silenciam a transmissão do
sensor.

---

## 12. Abas AUD e VID

Entradas do microfone e da câmera do celular. Elas exigem que o navegador peça
permissão na primeira vez em que você liga.

Em janelas maiores no desktop, AUD usa dials maiores e campos distribuídos pela
área dos detectores de áudio. Os ponteiros acompanham o arco do valor ao redor do centro do dial.
VID prioriza a largura da câmera, com os controles no topo e uma prévia proporcional
ao lado de três cartões de poses empilhados, com botões de tamanho limitado. Telas baixas em
paisagem mantêm a organização compacta do celular, tanto normal quanto em TELA CHEIA.

### Entrada de áudio

Ligue **Entrada de áudio** para liberar o microfone. No computador, o navegador
também deixa você escolher qual entrada usar, então um loopback ou um canal de
interface pode alimentar a análise no lugar de um microfone de sala.

A captura pede ao navegador que desligue o cancelamento de eco, a supressão de
ruído e o controle automático de ganho, para não remodelar a dinâmica e o espectro.
Navegador, driver e entrada escolhida ainda podem reamostrar ou processar áudio;
não é garantia de captura bit-perfect. Use os controles agrupados dos
detectores abaixo. Não há controle de pitch nem de clareza.

Uma vez ligada:

- `sensor.audio.rms`: amplitude RMS da entrada, `0..1`, não loudness percebido
- `sensor.audio.envelope`: envelope de amplitude de curto prazo
- `sensor.audio.gate`: `1` enquanto o RMS da entrada passa do limiar interno (com histerese)
- `sensor.audio.attack`: força do pico após um ataque, `0..1`; sem reconhecer nota

### Escolher a entrada de áudio do navegador

AUD começa em **Padrão do navegador** na primeira vez; depois lembra a entrada que você escolheu neste navegador. O seletor lista as entradas permitidas
neste navegador (microfone, interface ou loopback/cabo virtual); habilite a
captura para conceder permissão e revelar os nomes disponíveis. A escolha é
salva apenas neste navegador. Trocar uma entrada habilitada libera os valores
antigos e reinicia a captura. Uma entrada explícita removida ou negada exibe
aviso, sem trocar silenciosamente para outro microfone. Escolha uma entrada
disponível e habilite novamente. Recarregar nunca liga a captura sozinho.

O cartão ÁUDIO mostra um histórico ao vivo de 2,5 s: ciano é RMS bruto e
verde é o envelope. A barra mostra o controle RMS suavizado/escalado.
Os doze descritores abaixo são fontes públicas. Follow Detected Note,
sua análise tonal, controles antigos e laboratório foram removidos após
resultados musicais pouco confiáveis. Modos de mapeamento não suportados são
descartados ao carregar; bindings válidos são preservados. BPM/SYNC do LUNA continua.

### Detectores de áudio integrados

Doze cartões expõem as fontes de mapeamento normalizadas `0..1`:

- `sensor.audio.transient`: quanta energia do quadro inteiro é nova.
- `sensor.audio.kick`: uma subida que aconteceu entre 35 e 100 Hz.
- `sensor.audio.snare`: uma subida que aconteceu entre 1,5 e 8 kHz.
- `sensor.audio.brightness`: centroide espectral do escuro ao brilhante, normalizado em escala logarítmica.
- `sensor.audio.centroid`: centro espectral ponderado por magnitude; leitura em Hz, mapeamento = Hz / 20000.
- `sensor.audio.flux`: mudança de forma espectral (metade da distância L1 entre magnitudes normalizadas); mudar apenas o ganho não aumenta o fluxo.
- `sensor.audio.flatness`: média geométrica/aritmética da potência: tonal perto de 0, ruidoso perto de 1.
- `sensor.audio.spread`: desvio padrão espectral ponderado por magnitude; leitura em Hz, mapeamento = Hz / 10000.
- `sensor.audio.rolloff`: frequência que contém 95% da potência espectral; leitura em Hz, mapeamento = Hz / 20000.
- `sensor.audio.low`, `sensor.audio.mid`, `sensor.audio.high`: loudness ponderado K (ITU-R BS.1770-4) nas bandas 20–250, 250–2000 e 2000–20000 Hz, mapeado para `0..1` de −50 LU a −5 LU em relação ao fundo de escala digital da entrada. Cada banda aplica a ponderação K por bin (high-shelf + high-pass RLB) e um integrador momentâneo de 400 ms sobre a potência ponderada K. `sensor.audio.flatness` usa entropia de Wiener em dB: tonal → 0 (−60 dB), ruidoso → 1 (0 dB).

As oito novas medidas usam centros de bins de 20 Hz até min(20 kHz, Nyquist), sem DC. As bandas não se sobrepõem; bins na fronteira pertencem à banda superior. Silêncio digital zera as oito medidas; reiniciar também zera o histórico do fluxo. Brilho preserva o centroide logarítmico ponderado por potência de 100–12000 Hz: é relacionado ao novo centroide por magnitude, mas não idêntico.

**Cor e identificação:** cada grupo tem sua cor (Ataques vermelho, Timbre âmbar, Textura violeta, Bandas ciano), usada no título e nos knobs. Seus três descritores usam tons claro, médio e escuro, iguais na amostra do cartão, na legenda e na curva contínua. As doze marcas superam contraste de 3:1 contra o fundo do gráfico. O tom identifica o descritor, não sua intensidade. A distinção dentro do grupo depende dos nomes e dos botões da legenda, não só da cor: oculte outras curvas se uma sobreposição ou diferença de visão de cores dificultar a leitura. O limiar tracejado do gate em Amplitude continua sendo uma referência, não um descritor.

**Controles dos detectores:** os knobs usam o mesmo corpo radial e ponteiro retangular da MIX, com a cor do grupo no foco e no arraste. Arraste verticalmente, use as setas com o controle focado ou dê um duplo clique para voltar ao padrão. Em Tudo, a faixa quebra em linhas pelo conteúdo no desktop; em telas baixas, deslize-a horizontalmente para alcançar todos os knobs e JANELA. O gráfico ocupa a altura restante, sem uma linha reservada para controles aposentados.

**Organização e gráfico:** os doze cartões ficam visíveis ao mesmo tempo, agrupados em Ataques, Timbre, Textura e Bandas. Um único controle acima do gráfico escolhe o que o histórico de 2,5 segundos desenha: Amplitude, um grupo, ou Tudo, que desenha os doze juntos. Toque no nome colorido da legenda para ocultar ou exibir aquela curva. O gráfico normalizado se ajusta à curva mais alta em tela e mostra o teto usado, por exemplo `0–0,28`, para que um descritor discreto fique legível sem parecer mais forte do que é. A curva rola na taxa da tela em qualquer JANELA: entre dois quadros de análise a última leitura é mantida até a borda direita, por no máximo 120 ms, então uma janela larga parece contínua sem inventar valores que não foram medidos. Cartões em Hz continuam mapeando em 0..1 e o gráfico nunca mistura Hz com amplitude no mesmo eixo. Em telas de celular muito baixas a coluna de cartões rola, em vez de esconder um grupo.

**Janela de timbre:** os oito novos descritores usam janela Hann com o dobro do tamanho da janela de ataque, com sobreposição de 50%. A 48 kHz são 1024 amostras (21,3 ms de sinal), atualizadas a cada 512 amostras. Os valores ficam zerados até completar a primeira janela. O envio de ataques não espera uma janela adicional. Os buffers são reutilizados, sem fila de suavização ou timer por descritor. As bandas têm normalização da energia da janela, sem ganho automático.

**Como um ataque é decidido.** O Transiente compara a energia que subiu no
quadro com a energia que aquele quadro vinha carregando nos últimos ~300 ms,
passando por um joelho suave. Assim uma pancada forte não gruda em `1.000` e a
dinâmica sobrevive. Kick e Snare fazem então uma segunda pergunta: quanto dessa
energia nova caiu na banda deles, comparado com a fatia que aquela banda
costuma ter. Banda que só recebeu a fatia de sempre não dispara. O conteúdo de
banda é lido de um espectro com janela Hann do mesmo tamanho da janela de
ataque, porque o vazamento de um grave forte fingiria um ataque numa banda
vazia; e uma banda mais de 30 dB abaixo do quadro é tratada como mascarada.

Kick e Snare continuam sendo heurísticas, não separação de fontes: qualquer
coisa que acrescente energia naquela banda vai movê-los. O limite honesto é a
resolução em frequência. Na janela estreita, um corpo de caixa perto de 200 Hz
também move o Kick, porque bins de 46–94 Hz não distinguem os dois. Aumente a
JANELA e eles se separam.

Para modular de forma reativa, entre no MAP, selecione um cartão e vincule um
parâmetro do synth. Comece com uma faixa de saída pequena e Smooth em zero.

**Captura contínua** usa AudioWorklet independente da atualização da tela:
janelas contíguas do tamanho escolhido em JANELA, 1024 amostras a 44,1/48 kHz
por padrão. Os pulsos têm ataque imediato e o release que você definir. A janela
padrão equivale a cerca de 21 ms a 48 kHz, e não à latência medida do microfone
até o LUNA. Navegador, rede e escritas no LUNA também contribuem; confira o
alinhamento usando sua entrada e seu synth reais.

**Captura compatível** significa que o worklet não estava disponível ou falhou. A análise continua por um analisador curto lido na atualização da tela; ataques muito curtos entre quadros podem escapar. Não considere esse fallback igualmente reativo. Se o LUNA demorar, o mapeamento mantém só o valor pendente mais recente por parâmetro; não garante alinhamento amostra a amostra nem preserva todos os ataques durante travamentos do navegador, rede ou host.

### Os knobs dos detectores

Os knobs planos com arco abaixo do gráfico ficam em quatro grupos identificados.
Tudo mostra quatro knobs de Ataques e dois de Timbre, Textura e Bandas; uma
visualização de família mostra só seus controles. JANELA tem uma barra separada.
Telas baixas rolam grupos inteiros na horizontal. Arrasto vertical, setas do
teclado e clique duplo para restaurar funcionam sem reiniciar o microfone.

Com **SYNC**, RELEASE e SUAVE escolhem notas de `1/128` até `1/1` no BPM do
LUNA, com opções retas, tercinas (**T**, ×2/3) e pontuadas (**D**, ×1,5),
ordenadas por duração. A 120 BPM, `1/128` vale 15,625 ms e `1/128 T` vale
10,4167 ms; a 240 BPM, esta última vale 5,2083 ms. Só o rótulo arredonda para
milissegundos inteiros; o processamento preserva frações abaixo de 10 ms.
`1/1` é uma nota inteira (um compasso em 4/4), não um compasso dependente da
fórmula de compasso. SUAVE também oferece **OFF**, com resposta imediata.
O valor mostra divisão e milissegundos efetivos; mudanças de BPM atualizam
processamento e leitura sem interromper o arrasto. RELEASE é uma constante
de decaimento exponencial, não uma duração rígida de nota; SUAVE é uma
constante de tempo de um polo, não quantização para o próximo beat.
Suavização longa deixa a modulação deliberadamente menos imediata.

**FREE** recupera os valores em milissegundos salvos separadamente, listados
abaixo. Na migração, tempos não nulos recebem a nota disponível mais próxima;
suavização zero continua OFF. Subdivisões salvas válidas são preservadas;
RELEASE novo de 45 ms escolhe a subdivisão mais próxima (1/64 D a 120 BPM).
O áudio não estima BPM; em SYNC, o relógio vem do LUNA.

Bandas são **loudness ponderado K (ITU-R BS.1770-4)** com integrador momentâneo de 400 ms, mapeado logaritmicamente para `0..1` (0 = −50 LU, 1 = −5 LU, relativos ao fundo de escala digital da entrada, não SPL). O pré-filtro K e o high-pass RLB são aplicados por bin, então uma banda aguda claramente audível que carrega pouca energia RMS deixa de ficar presa perto de zero. Flatness é mapeada em dB (entropia de Wiener): tonal → 0 (−60 dB), ruidoso → 1 (0 dB). O knob de bandas adiciona um offset de ±dB na mesma escala (ganho `×2` → +6 dB, `×0,5` → −6 dB) antes do clamp; ele não multiplica o valor unitário.

| Knob | Grupo | O que decide |
| --- | --- | --- |
| SENS | Ataques | Quanto de subida relativa à banda já vale meia escala (`0..1`, padrão `0.65`). Mais alto pega toque mais fraco e mais da sala. |
| RELEASE | Ataques | Constante de decaimento do pulso (FREE: `10..500 ms`, padrão `45`). SYNC usa divisões de nota. Curto mantém pancadas rápidas separadas; longo vira envelope de pad. |
| CURVA | Ataques | O expoente de resposta (`0.3..3`, padrão `1`). Abaixo de 1 levanta as pancadas médias; acima de 1 o pulso fica mais parecido com gate. Nenhuma das pontas se move. |
| SUAVE | Timbre, Textura, Bandas | Constante de tempo de um polo (FREE: `0..200 ms`, padrão `0`; SYNC: OFF ou divisões de nota). Acalma a curva sem mudar onde ela assenta. |
| GANHO | todos os grupos | O nível de saída do grupo, `×0,25..×8` em torno de 1. Para Ataques, Timbre e Textura o ganho multiplica o valor unitário. Para Bandas é um offset em dB sobre a escala de loudness ponderado K: `×2` soma +6 dB, `×0,5` subtrai 6 dB, `×1` é o ganho unitário. Centroide, Rolloff e Dispersão ficam de fora de qualquer ganho: são impressos em Hz, e escalá-los mostraria uma frequência que o sinal não tem. |
| JANELA | tudo | O tamanho da análise: `x1`, `x2` (padrão) ou `x4`, isto é 512, 1024 ou 2048 amostras a 44,1/48 kHz. Estreita reage antes; larga resolve os graves, que é o que separa um bumbo do corpo de uma caixa. |

Abaixo de 512 amostras não há opção: 256 mandaria mais que as 120 mensagens por
segundo que o caminho de controle aceita.

SENS e RELEASE são compartilhados por Transiente, Kick e Snare: definem uma
resposta para os três detectores, e não há cópia desses knobs por detector.

### Nível de ataque

`sensor.audio.attack` mede o pico numa janela de 35 ms após um onset,
normalizado em 0–1 numa faixa de 40 dB abaixo do maior pico da sessão.
Não identifica notas nem produz velocity MIDI. O primeiro pico não nulo
define a referência; parar/reiniciar captura a reinicia.
Para modulação mais imediata, use Transiente/Kick/Snare, sem essa janela de pico.

### Console de performance da VID

Abra a **VID** com o celular na horizontal. A prévia da câmera ocupa o lado
esquerdo na altura toda da tela. Tudo o que você toca fica na coluna da
direita: os comandos da câmera (**Câmera**, **CONF**, **REC**), o banco rolável
de até quinze poses, os detectores integrados e as leituras de sinal direto. Num
tablet ou desktop os comandos ficam acima da prévia e as leituras ficam
embaixo, na largura toda. Toque em **Câmera** para liberar o acesso. O sistema de visão é
de **uma mão só**, por decisão de projeto: ele rastreia uma mão na frente do
celular.

Se o acesso à câmera falhar, o erro fica dentro da prévia. Resolva a permissão
ou a câmera ocupada que ele apontou e toque em **Câmera** de novo; não precisa
recarregar a página.

O rastreio de mãos por câmera carrega o runtime e os arquivos de modelo do
MediaPipe Hands incluídos no complemento.


No celular ou tablet, a prévia é a imagem ao vivo da câmera, sem a mão
desenhada por cima, e o rastreio de mãos roda num worker em segundo plano
quando o navegador permite (Web Worker com `OffscreenCanvas`), então a
inferência deixa de travar o resto da interface enquanto a câmera está ligada.
Num computador com mouse, a prévia mostra o quadro analisado com a mão
rastreada desenhada por cima, e o rastreio roda na página. No painel do LUNA,
**Latência do MediaPipe** mostra `worker` ou `thread principal` ao lado do
tempo; um navegador sem suporte a worker, ou um worker que falhe, rastreia na
página.

Valores de saída:

- `sensor.vision.x`, `sensor.vision.y`: posição horizontal e vertical da palma,
  em coordenadas normalizadas de imagem
- `sensor.vision.z`: profundidade normalizada pelo tamanho da palma: sobe
  conforme a mão chega perto da câmera. É um sinal direto de performance, não um
  espaço 3D calibrado nem simulado.
- `sensor.vision.fist`, `sensor.vision.pinch`, `sensor.vision.victory`,
  `sensor.vision.open`: canais de gesto
- `sensor.vision.rotateVal` (**Victory Rotate**): rotação contínua do punho,
  neutra em `0.5`, ao vivo só enquanto o Victory está segurado
- `sensor.vision.pinch_x`, `sensor.vision.pinch_y`, `sensor.vision.pinch_z`
  (**Pinch Clutch X / Y / Z**): três eixos contínuos de clutch
- `sensor.vision.gesture.1`, `.2`, `.3`: canais de pose estática aprendida

Faça a pinça para engatar o clutch, mova a mão para conduzir X/Y/Z, e solte. Os
eixos ficam onde foram deixados, então a próxima pinça continua daquela posição
em vez de pular de volta. Esses eixos de clutch estão sempre ao vivo e não
exigem o detector de pinça ligado.

Para uma pinça relaxada, vire a palma para a câmera, aproxime as pontas do
polegar e do indicador e mantenha os outros três dedos parcialmente estendidos.
As pontas não precisam se sobrepor, nem o indicador formar um círculo fechado.
A margem acompanha o tamanho aparente da palma; abrir os dedos solta o clutch.
Dorso da mão, punho fechado e indicador reto apontando não recebem essa
tolerância extra. O reconhecimento real ainda depende do rastreamento da câmera.

A faixa inferior **MAP** oferece **X/Y/Z**, **PALM** (tamanho aparente da palma)
e **FACE** (palma versus dorso da mão, sem rastreamento de rosto). PALM mantém
a leitura bruta 0–1; FACE mostra −1–1 com sinal e mapeia em 0–1. Podem controlar
parâmetros e notas pelas ações e thresholds do mapeador existente.
Pinch Clutch **X/Y/Z**, os quatro detectores opcionais, a rotação do Victory e
poses aprendidas continuam mapeáveis. Contagem de dedos, landmarks individuais
e cor do quadro inteiro continuam internos. Amostras PALM/FACE ausentes ou
inválidas informam perda e seguem o Safe loss de cada destino.

A ausência da mão preserva a pose aprendida ativa como **ÚLTIMO ESTADO**. Um
candidato ainda não confirmado expira depois de `unknownGraceMs` (140 ms por
padrão); após uma ausência longa, precisa cumprir o hold completo para seu
primeiro ON. Eixos e detectores básicos informam perda imediatamente. G1–G15
informam perda somente após essa tolerância; cada mapping aplica Safe loss.
O ícone de engrenagem da aba VID oferece três políticas para os gates de notas
das poses G1–G15: **Manter sem limite**, **Manter com prazo** e **Soltar na
perda**. Um projeto novo usa **10 s** de prazo, que você edita de 0,1–30 s em
passos de 0,1 s. O modo de cada projeto é herdado até você escolher um
explicitamente. O Safe loss de um destino pode soltar antes, e o hold dele não
ultrapassa o prazo VID escolhido. Os controles contínuos, os detectores
nativos, os toggles e os pulsos com duração musical mantêm o
comportamento. Só uma pose nova aceita renova a validade: a presença da mão ou
o último `activeName` conhecido, sozinhos, não restauram a saída. Um retorno
qualificado antes do prazo sustenta a nota existente sem outro Note-On. Depois
do prazo, a confirmação normal da pose é exigida para começar de novo.

Landmarks incompletos contam como ausência. Um erro explícito de inferência
libera a pose ativa e continua visível. Os exemplos salvos permanecem intactos, e
o TESTE continua musicalmente silencioso. Camera OFF, Panic, desvincular e desconectar encerram
as notas sustentadas e as agendadas.

O watchdog do host avança sem novos quadros de inferência. O prazo é medido
desde o último recebimento qualificado no host, e o grace do reconhecimento
consome essa janela. O modo Soltar na perda espera apenas esse grace, e o modo
Manter sem limite não tem prazo global. O badge distingue o tracking atual, o
hold ou a contagem do último estado conhecido, e a liberação. Um host ou um LUNA
travado não garante um prazo em tempo real, e ele avalia o prazo original
quando retoma.

### Poses estáticas aprendidas

Cada slot aprendido guarda uma forma de mão estática. O banco inicial tem três
slots:

1. Segure a forma de mão desejada e toque **CAPTURAR POSE** três vezes,
   variando um pouco a dobra dos dedos ou o ângulo da palma entre os exemplos.
2. Mantenha a mão parada durante cada captura automática, que é rápida.
3. Toque **TESTE** e mostre a pose de novo. O reconhecimento tolera variação
   normal de posição na tela, distância da mão, landmarks de profundidade e um
   pequeno ângulo de punho. Ele é específico por mão: aprenda a pose com a mão
   que vai usar na performance, porque a outra mão é uma forma espelhada e não
   casa.
4. Use **APAGAR ÚLTIMA** para trocar só o exemplo mais novo, ou **LIMPAR** para
   treinar o slot do zero.

Cada slot mostra **0/6 até 6/6** e aceita até **seis tomadas por pose**.
**TESTE e reconhecimento ao vivo funcionam a partir da terceira tomada**;
as capturas quatro a seis são opcionais. Use-as para variantes legítimas de
dobra dos dedos ou ângulo da palma, mantendo a mão estável e sem misturar
gestos diferentes. Todas as tomadas salvas participam do reconhecimento.
Preferências antigas de três tomadas voltam com capacidade para seis e
preservam os exemplos salvos. APAGAR ÚLTIMA e LIMPAR continuam sendo ações
deliberadas.

No TESTE, “mais próxima: tomada N · X% do raio” identifica o exemplo mais
próximo. O percentual compara a distância do segundo vizinho da classe com o
raio de entrada; não é uma probabilidade. Menor é mais próximo; acima de 100%
falha nesse limite. Ambiguidade e dedos em formato oposto ainda podem rejeitar
uma pose próxima. Use o benchmark de sessões rotuladas para comparar acertos,
falso ON/min e latência p95 antes de concluir o efeito das tomadas extras.

As proporções da câmera são corrigidas nas poses aprendidas, inclusive ao alternar entre quadros horizontais e verticais. Uma pose salva no formato da versão 8 mostra **RECAPTURA NECESSÁRIA** e não é usada no reconhecimento. Capture essas poses de novo: os saves antigos guardam os descritores sem as dimensões originais do quadro, portanto não permitem uma conversão segura. Os eixos diretos e os detectores nativos mantêm a geometria deles.

Tomadas muito diferentes ampliam a tolerância da pose. Após três capturas, uma tomada isolada pode mostrar um aviso. **REFAZER** remove exatamente essa tomada, mesmo se foi capturada primeiro. Quando os dedos claramente opostos deixam um banco de três a seis capturas sem maioria, o aviso geral informa que as capturas discordam, e **REFAZER** remove a mais recente como ponto de partida para a revisão. **MANTER** conserva todos os exemplos e dispensa o aviso atual; uma nova captura ou uma recarga revisa o banco de novo. Os avisos são orientações e não alteram thresholds, ranking nem tempos de hold/release. O comportamento com câmera ainda precisa de aceite com mão real.

O preset de reconhecimento **Equilibrado** é o ajuste normal de performance.
**Precisão** rejeita mais variação; **Flexível** aceita mais. O preset **Performance**
é especificamente calibrado para a execução de acordes por gestos ao vivo, tolerando
a variação natural de poses expressivas (como o gesto Rock) e agilizando o rearme físico
sem falsos disparos com mão aberta ou punho fechado. Um slot aprendido é momentâneo
(`0` ou `1`), sobrevive a recarregar a página, e só rearma depois que a pose é desfeita
(com estados de FSM `ready` → `candidate` → `held` → `releasing`).
Toque em **TESTE** para verificar o reconhecimento da pose silenciosamente na câmera sem disparar notas MIDI.
Para ouvir os disparos musicais reais, mapeie o gesto aprendido em MAP e faça a pose diante da câmera. O TESTE do treinamento só verifica o reconhecimento e continua sem enviar MIDI.
O reconhecimento compara contradições fortes da forma dos dedos antes de
aceitar ou manter uma pose. Com três exemplos, exige concordância dos três;
com quatro a seis, pelo menos três exemplos claros e a maioria estrita do banco
protegem o estado do dedo. Uma captura extra incerta ou oposta não desativa essa
proteção. Um banco com três exemplos de cada estado oposto não reconhece nenhum
dos dois; refaça os exemplos conflitantes deliberadamente. Os exemplos salvos
permanecem preservados. Abrir o quinto dedo
(indicador, médio, anelar ou mindinho) que estava consistentemente dobrado na
pose de quatro solta a pose após o intervalo de liberação; se a mão aberta
estiver treinada em outro slot, pode trocar diretamente. O polegar tem um veto
próprio: pode dobrar ou se recolher pela palma mantendo a articulação reta.
Pelo menos duas tomadas claras e maioria estrita dos estados claros do polegar
devem concordar; uma vista extra incerta não apaga essa identidade. Abrir o
polegar aprendido recolhido, ou recolher o aprendido aberto, rejeita entrada
e libera HOLD. Evidência incerta dos dedos não começa nem completa novo disparo;
incerteza breve sozinha não redispara uma pose sustentada. O TESTE mostra DEDOS
INCERTOS ou DEDOS DIFERENTES. Ajuste o ângulo ou repare capturas conflitantes;
polegar oculto numa vista de perfil não é evidência confiável. Pequenas dobras
dentro do mesmo estado mantêm tolerância aprendida. Capturas v9 são preservadas,
inclusive bancos conflitantes; repare esses bancos deliberadamente. Frames sem mão preservam uma pose ativa; candidatos não confirmados expiram após a tolerância. Saves da versão 9 com 42/47 coordenadas carregam sem recaptura, e a versão 8 exige recaptura. O TESTE usa a mesma verificação de compatibilidade do reconhecimento ao vivo.
O aviso de recaptura permanece após salvar, reiniciar a câmera e restaurar o projeto, até uma nova captura bem-sucedida ou um CLR explícito dessa pose.
A dobra das articulações também fornece evidência local para cada dedo,
inclusive o polegar: maioria de pelo menos duas capturas claras pode distinguir
uma cadeia reta, uma dobra parcial e uma dobra profunda mesmo quando varia a
projeção da ponta. Dobras intermediárias mantêm tolerância aprendida. Juntas
colapsadas e palma de perfil não fornecem ângulos confiáveis. São usadas as
coordenadas salvas, sem mudar formato do banco ou tempos de hold/release; isso
não recupera um dedo oculto quando os landmarks da câmera mostram outra forma.

---

## 13. Referência rápida

### Faixa vertical por controle

Todo controle vertical do app usa uma faixa de arrasto de **150 px**, de `0` a
`1`. A mesma escala física em todos os controles faz o mesmo gesto produzir a
mesma mudança relativa em qualquer lugar.

### Resumo dos modos

| Modo | Ativação | Arrasto vertical | Arrasto horizontal |
| ---- | -------- | ---------------- | ------------------ |
| A | enquanto segura | escala o valor 0..1 | sem efeito horizontal |
| B | o toque trava | escala, zero = desliga | mantém travado |
| C | o toque alterna | remodula o valor | sem efeito horizontal |
| D | burst no toque | pico (0.15..1) | sem efeito horizontal |

Em `SYNC`, o modo D tira a duração dos Ajustes de Deep Sync, em vez do envelope
padrão de 520 ms, e vale igual para pads, LFOs e squares. Veja
[§ 2](#2-modos-de-pad-a--b--c--d).

### Nomes de controle (para mapear)

```
pad-1 .. pad-12
knob-1 .. knob-8
fader-1 .. fader-8
xy-1.x, xy-1.y, xy-2.x, xy-2.y
toggle-1 .. toggle-8    (LFOs)
sensor.motion.{ax,ay,az,gx,gy,gz}
sensor.orient.{alpha,beta,gamma}
sensor.audio.{rms,envelope,gate,attack}
sensor.audio.{transient,kick,snare,brightness,centroid,flux,flatness,
              spread,rolloff,low,mid,high}
sensor.vision.{x,y,z,fist,pinch,victory,rotateVal,open,
               pinch_x,pinch_y,pinch_z,gesture.1,gesture.2,gesture.3}
```

---

## 14. Gestos

- **Toque**: pressão momentânea (padrão do modo A).
- **Toque longo**: igual ao toque; não tem ação separada.
- **Arrastar para cima**: aumenta o valor (profundidade, taxa, contagem etc).
- **Arrastar para baixo**: diminui o valor. Chegar ao fim da faixa manda `0`.
- **Arrastar na horizontal num square**: muda a velocidade; na vertical, a amplitude.
- **Arrastar na horizontal num LFO**: muda a taxa de modulação.

---

## 15. Diagnóstico

| Sintoma | Solução |
| ------- | ------- |
| Celular desconectado | Abra o complemento no LUNA e confira a internet nos dois dispositivos. O celular e o computador precisam estar na mesma rede (mesmo Wi-Fi). Recarregue a página do celular e refaça a conexão pelo complemento. Confira o transporte antes de continuar. |
| Falha na ativação | Confira a internet, cole a chave completa sem espaços extras e tente novamente. Se o erro persistir ou não houver ativações disponíveis, envie a mensagem de erro para gabwormtrad@gmail.com sem incluir a chave. |
| Valores de sensor travados ou errados | Aperte **CALIBRAR** com o aparelho numa superfície estável. |
| LFOs fora de sincronia com o LUNA | Aperte **SYNC** para travar de novo no BPM do LUNA. |
| A lista de destinos do MAP parece desatualizada | Aperte **Refresh** no modo MAP, depois de adicionar ou remover devices no LUNA. |
| Destino ausente | Confira a faixa e o parâmetro no LUNA, atualize o MAP e refaça o vínculo. |
| Sensor sem sinal | Permita o acesso a movimento, microfone ou câmera no navegador, reabra a aba e calibre. |
| Detecções de ataque indesejadas | Reduza **SENS** em Ataques e confira a entrada; Kick/Snare são heurísticas, não separação de bateria. |
| A resposta do áudio parece lenta | Confira RELEASE/SUAVE, use SUAVE OFF e JANELA menor; meça separadamente a resposta do conjunto. |
| O toque parece lento | Use rede cabeada, ou fique mais perto do ponto de acesso Wi-Fi. |
| Os indicadores de estado do celular parecem estranhos | Recarregue o navegador do celular; a sessão reinicia limpa. |

Veja [Instalação](INSTALL.pt-BR.md) e [Perguntas frequentes](FAQ.pt-BR.md).

## Configurações de performance e banco de poses

Abra o CFG com o botão do cabeçalho, como descrito na
[§ 9.5](#95-modo-config-cfg). O curso do arrasto oferece Muito curto (60px),
Curto (100px), Médio (150px) e Longo (300px). O nível ao tocar oferece Zero,
Baixo (25%), Médio (50%) e Máximo. As curvas de resposta A/B/C e o C Lembrar
último / Fixo continuam individuais.

No modo D, cada toggle tem **Duração do burst** e ataque próprios,
independentes da subdivisão da onda, que é o período de cada ciclo. A duração
pode seguir o ajuste compartilhado, usar um valor musical fixo em SYNC ou usar
milissegundos em FREE. A seção recolhida de Duração do burst mostra a duração
selecionada. O modo D herdado de Global expõe os mesmos ajustes. Os pins
persistem nos projetos, nos presets e nos snapshots, e abrir o CFG nunca
dispara um controle.

O **+ ADICIONAR POSE**, ao lado do seletor REC de reconhecimento, acrescenta as
identidades numeradas até G15, e fica cinza nos quinze cards. O banco tem uma
barra de rolagem escura e cards compactos. A captura, o reconhecimento e o CLR
mantêm o espaço normal de ações e de resumo, e os avisos de tomada visíveis ou
o diagnóstico do TESTE acrescentam apenas o espaço de que precisam. O **CLR**
remove os exemplos e mantém o card. O pequeno **×** abaixo de G1/G2/etc. remove
aquele card e seus exemplos, cancela a captura e o teste dele, e libera
explicitamente a saída sustentada, inclusive no Manter sem limite. Os outros IDs
e os destinos nunca mudam de posição. O mapping do ID removido continua
disponível no MAP, e o Adicionar reutiliza o primeiro ID numerado livre, com
pose vazia e esse mapping. Limpe os alvos dele no MAP para descartar também o
destino. Remover todos os cards e restaurar um banco esparso são aceitos. Os
slots `sensor.vision.gesture.1` até `.15` seguem as mesmas regras de
qualificação, de MIDI e de perda de tracking. O classificador, as guardas do
polegar e os tempos de captura e de reconhecimento funcionam como está descrito
na § 12. O aceite físico da câmera continua necessário.

## 16. REC

### Prepare a sessão

1. Abra a sessão no LUNA. Confira o roteamento e os níveis de entrada e prepare marcadores para o trecho que deseja gravar.
2. Pare a reprodução e abra **REC**. Arme a entrada desejada com **ARM**. Use **MULTI** para várias entradas. Confira todas as faixas armadas no LUNA antes de gravar.
3. Selecione o marcador inicial. Escolha o próximo marcador ou outro marcador final para delimitar o trecho, ou **Until STOP** para gravar até parar manualmente. Use o zoom para conferir o intervalo.

### Grave e pare

Use **CLICK** para ouvir o metrônomo. Se precisar acompanhar a música antes do início, escolha o **PRE-ROLL** em compassos. Com o pré-roll desligado, esteja pronto no marcador.

Toque em **REC** uma vez. Confirme a gravação no LUNA antes de tocar. Use **STOP** para terminar e confira se a gravação parou. Se a conexão cair, confira o LUNA imediatamente e pare por lá se necessário. Confira as entradas armadas antes de outra passagem.

### LOAD e TAKES

Com a reprodução parada, selecione a faixa gravada e use **LOAD** para conferir a gravação. Abra **TAKES** para ver as passagens disponíveis. Marcar um take como bom, revisão ou limpo renomeia o clip dele na sessão do LUNA (um prefixo no nome), então a marca fica com a sessão. Confira a faixa e o intervalo antes de comparar os takes. Após editar no LUNA, carregue a faixa novamente. Ouça no LUNA e salve a sessão antes de fechar.

## Loops do AUT

SYNC oferece cinco botões de compassos (1–5 compassos). FREE usa um slider de
1–30 segundos em passos de um segundo. Os padrões são 2 compassos e 10 segundos,
e um loop salvo de 10 ou 20 segundos mantém sua duração.

A tecla **SYNC / FREE** do topo define o tempo de um XY que ainda não tem loop: com FREE escolhido, o XY grava com o LUNA parado. Um loop gravado mantém o tempo com que foi gravado; mude-o nos ajustes daquele XY.

**AUT**, ao lado de MAP/CFG, seleciona gravação de automação para XY1 ou XY2. Com AUT ligado, os dois XY ficam destacados e mantêm 100% de suas dimensões sem encolher nem exibir barras individuais. Para abrir os ajustes de um XY, use toque longo (segurar 600ms sem mover) no celular ou clique direito no desktop. Isso nunca inicia captura, playback nem altera o loop. O estado LOOP/REC/contagem permanece dentro do próprio XY.

Para gravar, ative AUT e toque na área de movimento do XY: o modo de seleção fecha para seus próximos toques controlarem normalmente o painel. Três pulsos vermelhos contam 3–2–1, a borda vermelha contínua indica captura e o movimento completo entra em loop automaticamente. Clique direito no XY (celular: segure 600ms sem mover) abre a configuração. Os ajustes incluem **SYNC / FREE**, **1–5 compassos** ou **1–30 segundos em passos de um segundo**, Gravar/substituir, Reproduzir, Parar e Apagar. Trocar SYNC/FREE, o número de compassos ou os segundos mantém o movimento gravado daquele XY e para a reprodução. Use Apagar para limpá-lo ou grave de novo para substituí-lo. Escolher uma ação do menu ou dispensar o menu devolve a performance normal. Abrir configuração não emite controle. MAP, AUT e CFG permanecem visíveis no topo. Suas seleções são exclusivas; sair da seleção AUT não para um loop existente.

SYNC usa posição, andamento e fórmula de compasso observados do playback do LUNA, com horário de recebimento preservado independentemente da renderização do MAP. Contagem/captura exigem LUNA tocando e relógio atualizado. Comandos Play/Pause aguardam confirmação do LUNA; mensagens de tempo/beat não confirmam esses comandos. Posição desatualizada é consultada independentemente de outras mensagens recebidas. Os dados capturados ficam alinhados à grade da música. Durante reprodução, mudanças de posição e voltas do Loop do LUNA seguem a posição atual; STOP do LUNA pausa um loop SYNC habilitado e Play retoma na posição real. Relógio parado/desatualizado, mudança de posição, volta do Loop ou mudança de compasso durante a **captura** cancelam aquela tentativa e mantêm o buffer anterior completo. Para capturar vários compassos, deixe o loop do LUNA desligado até concluir. Mudança de compasso durante reprodução para o loop. FREE usa segundos decorridos e independe do transporte do LUNA.

O pequeno quadrado branco no XY marca o alvo de retomada do mapping. Ele
pisca enquanto a retomada está pendente; o ponto laranja continua indicando a
posição atual do XY. Com a preferência de movimento reduzido do sistema
ativada, o indicador branco fica contínuo.

Segure e mova um XY durante a reprodução para sobrepor seu movimento manual. Ao soltar, ele volta à fase atual do loop, sem reiniciar nem regravar. A física pode fornecer o movimento capturado; durante reprodução, o loop controla ambos os eixos e substitui a inércia. Buffers/configurações dos dois XY são independentes; apenas uma captura/contagem ocorre de cada vez. Falha ao substituir preserva o loop completo anterior. Apagar pede confirmação.

Os pontos completos e as configurações persistem nos projetos, nos presets,
nos snapshots e no armazenamento local. O estado de reprodução, de contagem e
de gravação nunca persiste. Recarregar, reconectar, substituir a sessão, perder
o papel de controlador ou ocultar a página para o AUT; use Reproduzir
explicitamente depois. O Parar segue a política de Safe loss de cada mapping e
libera os gates de Trigger Note. Esta função repete os dados dos controles XY
do RC Surface, e não escreve as lanes de automação nativas do LUNA. Os
pads e os toggles não são gravados pelo AUT nesta versão. O gravador limitado
mira 30 amostras por segundo, com no máximo 1.024 pares de coordenadas por XY.
Uma lacuna de captura acima de 250ms aborta a tentativa. A fluidez real no
navegador e a saída no LUNA ainda exigem aceite no dispositivo.

## Privacidade

Ative apenas os sensores necessários. AUD mede os níveis do microfone, SNS lê movimentos e VID analisa gestos pela câmera. Desative a captura após o uso. A sinalização WebRTC conecta o celular ao complemento. Consulte [Privacidade](PRIVACY.pt-BR.md) para saber sobre licenciamento, atualizações e relatórios opcionais de falhas.
