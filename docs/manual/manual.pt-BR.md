# RC Surface: manual do usuário

O RC Surface põe pads, knobs, faders, LFOs, sensores, câmera e gravação da sua DAW na tela do celular, pelo navegador. Existem duas edições: a extensão do Ableton Live, gratuita, e o add-on do LUNA, pago. Onde os passos mudam, este manual separa **No Live** e **No LUNA**.

## Instalar {#instalar}

### No Live {#live}

Você precisa do Ableton Live 12.4.5 Suite (Beta) ou mais novo, em Windows ou macOS, e de um celular com navegador atual, na mesma rede Wi-Fi do computador.

1. Baixe o arquivo `RC-Surface-<versão>.ablx` na página da [versão mais recente](https://github.com/ntworm/rc-surface/releases/latest).
2. Dê dois cliques no arquivo. O instalador de extensões do Live abre e você confirma a instalação.
3. Reinicie o Live, se ele estava aberto.
4. No Live, abra o menu **Extensions** e escolha RC Surface. Se o painel não mostrar o QR code, clique em **Iniciar**, no rodapé.

![Painel do RC Surface no Ableton Live, com o QR code para o celular](img/painel-live.png)

Dois complementos são opcionais:

- **AbletonOSC**, para usar REC, TRN, Launch Clip, AUT em SYNC, Deep Sync e notas em **Próx. Tempo** ou **Compasso**. Baixe o [AbletonOSC](https://github.com/ideoforms/AbletonOSC), ponha a pasta em Remote Scripts, dentro da User Library, e escolha AbletonOSC como Control Surface nas preferências **Link/Tempo/MIDI** do Live, com Input e Output em None.
- **RC-Midi-Receiver**, para tocar notas MIDI pelo celular. Copie o `RC-Midi-Receiver.amxd` para a User Library e arraste para a track MIDI de destino, um por track.

A extensão é gratuita. Quem quiser apoiar o projeto pode pagar o que quiser.

### No LUNA {#luna}

Você precisa do LUNA 3.1.3 ou mais novo, do celular e do computador na mesma rede Wi-Fi e de internet nos dois aparelhos.

1. Pegue a chave. O teste de 30 dias fica em [gabworm.gumroad.com/l/rc-surface-luna-trial](https://gabworm.gumroad.com/l/rc-surface-luna-trial) e a versão paga, de US$ 19,90 com um pagamento só, em [gabworm.gumroad.com/l/rc-surface-luna](https://gabworm.gumroad.com/l/rc-surface-luna).
2. Baixe o `RC-Surface-LUNA-<versão>.lunaaddon` e dê dois cliques. O LUNA instala o add-on.
3. Abra uma sessão no LUNA e abra RC Surface pelo menu Add Ons.
4. O LUNA pede para permitir dois servidores: `rc-surface-hub.app-reports-worker.workers.dev`, que serve a página do celular, e `app-reports.app-reports-worker.workers.dev`, que trata a licença e a busca de atualizações. Permita os dois, senão o add-on não alcança o celular nem o servidor de licenças. O caminho é Settings > Add Ons > SERVERS.
5. Na janela do add-on, cole a chave no campo de licença e aperte **Activate**. A ativação precisa de internet.
6. Leia o QR code da janela com o celular.

![Janela do add-on no LUNA, antes de ativar a chave](img/addon-ativar.png)

A janela do add-on e a página do celular aparecem em inglês no LUNA. No Live, tudo começa em inglês: toque em **PT**, no alto do painel, para passar o painel e o celular para o português. Este manual usa os nomes em português. Para achar um botão no LUNA, veja o mesmo trecho na versão em inglês do manual.

## Conectar o celular {#celular}

### No Live {#celular-live}

O painel do Live mostra o QR code de performance e, abaixo, o endereço da página do celular.

1. Aponte a câmera do celular para o QR code. A página abre no navegador padrão.
2. Na primeira vez, o navegador avisa que a conexão não é particular. Isso acontece porque o certificado do painel é assinado por uma autoridade criada neste computador. Para seguir, no Chrome do Android, toque em Avançado e depois em Ir para o site. No Safari do iPhone, toque em Mostrar detalhes, depois em visitar este site e em Visitar.
3. Segure o celular na horizontal, com os dois polegares na tela.

Para o aviso não aparecer mais, abra a aba **Rede** do painel, vá até **Certificado** e siga os três passos para instalar a autoridade **RC Surface local CA** no celular.

Se a página não abrir, use **ACHAR CONFIGURAÇÃO**, na aba **Rede**: o painel mostra um QR code por endereço do computador, um de cada vez. Leia cada um até o celular conectar. O endereço que funcionou fica guardado para aquela rede.

![Aba Rede do painel, com o endereço usado no QR code](img/painel-rede.png)

### No Live, como app na tela inicial {#celular-icone}

A página pode abrir como um app, na horizontal e sem a barra do navegador. Instale o certificado antes, ou o app pode não abrir.

1. Conecte o celular uma vez.
2. No iPhone, toque em Compartilhar e depois em Adicionar à Tela de Início. No Android, abra o menu do navegador e toque em Adicionar à tela inicial ou em Instalar app.

O ícone guarda o endereço deste computador. Se o endereço mudar, leia o QR code e adicione a página de novo.

### No LUNA {#celular-luna}

1. Abra o add-on RC Surface no LUNA.
2. Aponte a câmera do celular para o QR code da janela do add-on. A página do celular abre no navegador.
3. Se a câmera não ler o código, abra no celular o endereço que aparece em **LINK**.
4. Segure o celular na horizontal. A janela do add-on passa a mostrar **1 PHONE CONNECTED**.

O celular e o computador precisam estar no mesmo Wi-Fi, os dois com internet, porque a página do celular vem do servidor do RC Surface.

![Janela do add-on com um celular conectado](img/addon-luna.png)

Use um controlador por vez, nas duas edições: o celular ou o navegador do computador, nunca os dois ao mesmo tempo.

## Primeiro mapeamento {#primeiro}

Para ligar um controle do celular a um parâmetro da DAW:

1. Na DAW, escolha um parâmetro fácil de ver, como o volume de uma track.
2. No celular, abra a aba MIX e toque em **MAP**, perto do BPM. Os controles que podem ser ligados ganham contorno azul.
3. Toque num deles, como o knob 1.
4. Toque em **Bind**.
5. Abra **Tracks**, escolha a track e toque no volume dela, em **Mixer**. Para um parâmetro de plug-in, abra o device dentro da track. O **Tempo** fica em **Song / Main / Master**.
6. Toque em **MAP** outra vez para sair e mexa no controle. O parâmetro da DAW acompanha.

No editor do MAP você ainda encontra **Atualizar**, para quando as tracks ou os devices mudaram, **Desfazer o bind**, que tira o destino do controle, **Limpar o controle**, **Limpar todos os mapeamentos** e os **Presets**.

![Aba MIX com o MAP ligado: o contorno azul marca o que pode ser ligado](img/map.png)

![Editor do knob 1, com Bind e Trigger Note](img/bind.png)

## A tela do celular {#tela}

No alto ficam as abas. Ao lado do BPM ficam o marcador anterior, o play e o próximo marcador, e quatro botões:

- **TRN** abre o transporte.
- **MAP** liga os controles do celular aos parâmetros da DAW.
- **AUT** grava loops de movimento nos pads XY. Aparece na aba PERF.
- **CFG** abre os ajustes do controle que você tocar. Aparece em PERF e MIX.

**SYNC** prende os LFOs e as durações ao tempo da DAW; tocando de novo, passa para **FREE**, com tempo próprio. O ícone de expandir liga a tela cheia.

A engrenagem aparece em PERF, VID, AUD e SNS e abre os ajustes da aba: em PERF, o Deep Sync; em VID, o reconhecimento e a perda de tracking; em AUD, a entrada e a análise; em SNS, as capacidades dos sensores. **CALIBRAR** aparece em SNS, AUD e VID, e cada aba tem a sua calibração, que vale até você recarregar a página.

| Aba | O que você faz |
| --- | --- |
| PERF | Toca pads, LFOs e os dois pads XY. |
| MIX | Mexe em oito knobs e oito faders do mixer. |
| SNP | Guarda e interpola snapshots. |
| SNS | Lê movimento e orientação do aparelho. |
| AUD | Analisa o som do microfone com doze descritores. |
| VID | Usa a câmera, o rastreio da mão e as poses aprendidas. |
| REC | Arma, grava e confere takes. A tela é diferente em cada edição. |
| PLG | Só no LUNA: mostra os parâmetros do plug-in que está com a janela aberta. |

## Performance {#perf}

A aba PERF tem doze pads à esquerda, dois pads XY no meio e oito LFOs, de T1 a T8, à direita.

O seletor de modo fica no meio da aba, com quatro botões: A, B, C e D. O modo escolhido vale para os pads e os LFOs, menos os que tiverem um modo próprio no **CFG**.

- Modo A, momentâneo: o valor começa em zero, sobe conforme você arrasta para cima e volta a zero quando você solta. Um pad de nota dispara no toque, e um LFO fica ligado enquanto você segura.
- Modo B, hold: arraste e solte, e o valor fica onde você deixou. Num LFO, um toque sem arrastar desliga. Para o toque também zerar um pad, escolha **Zerar** em **Toque sem arrasto**, no **CFG**.
- Modo C, toggle: um toque liga e outro toque desliga. Arrastar na vertical remodula o valor sem desligar.
- Modo D, burst: o toque dispara um envelope de uma vez só, com pico em 1. Arraste na vertical para mudar o pico entre 0,15 e 1.

Cada LFO tem onda, modo e tempo. No **CFG**, escolha **Senoide**, **Triangular**, **Rampa ↑**, **Rampa ↓** ou **Quadrada**. Cada slot mostra o nome curto da onda e o modo efetivo. Arraste na horizontal para mudar a velocidade e na vertical para mudar a profundidade.

![Ajustes de um controle, abertos pelo botão CFG](img/cfg.png)

Os dois pads XY, **XY 1** e **XY 2**, ficam parados onde você solta ou continuam em movimento, conforme o **CFG**: **Estático** ou **Física**. Em Física você ajusta a velocidade, o atrito e o quique. Cada eixo é mapeado separado, como X e Y.

O bloco do canto direito é o atalho dos snapshots: toque em **CAP** e num slot de 1 a 4 para guardar o estado atual, e toque só no slot para voltar a ele. **OFF** desliga pads e LFOs, para os loops de AUT e devolve os XY ao centro. Os loops gravados continuam guardados.

![Aba PERF com pads, pads XY e LFOs](img/perf.png)

## Mixer {#mix}

A aba MIX tem oito knobs, à esquerda, e oito faders, à direita.

- Arraste na vertical para definir o valor.
- O duplo toque no fader volta ao valor inicial: 85%, ou 50% em parâmetros bipolares, como o pan. Você pode mudar esse valor no **CFG**.
- O duplo toque no knob volta a 50%.
- Um fader ligado a um parâmetro bipolar preenche a partir do centro, porque o meio é o repouso dele.

Na aba MIX você liga volume, pan, sends, EQ e macros da DAW.

![Aba MIX com knobs e faders](img/mix.png)

## Trigger Note {#notas}

### No Live {#notas-live}

Para tocar uma nota MIDI em vez de mexer num parâmetro:

1. No celular, entre em **MAP** e escolha um pad, um LFO, um eixo de XY, um knob ou um fader.
2. Toque em **Trigger Note**.
3. Escolha a track MIDI de destino.
4. Se o `RC-Midi-Receiver.amxd` não estiver na track, coloque a cópia da sua User Library nessa track MIDI e tente de novo. O Live não consegue inserir esse device sozinho.
5. Escolha a **Nota** e a **Oitava**, ajuste a **Velocity** e saia do modo MAP.

Em **Disparo**, **Quando** define o momento: **Agora**, **Próx. Tempo** ou **Compasso**. A duração é **Curta**, em compassos, de 1/16 a 4, ou em milissegundos, ou **Enquanto Pressionado**, que só funciona com **Agora**. **Avançado** guarda o **Limiar de disparo**.

**Próx. Tempo**, **Compasso** e a duração em compassos usam o tempo do AbletonOSC. Os dois primeiros também pedem o Live tocando. Sem ele, use **Agora** e a duração em milissegundos.

O mesmo editor oferece mais dois destinos no Live: **Launch Clip**, que dispara um clip da Session, e **Ir para marcador**, que leva a agulha a um marcador.

### No LUNA {#notas-luna}

O editor é o mesmo, e não é preciso instalar nada na faixa.

1. No celular, entre em **MAP** e escolha um controle.
2. Toque em **Trigger Note**.
3. Escolha a faixa MIDI, a nota e a intensidade.
4. Saia do **MAP** e teste com volume baixo. Para a nota parar quando você solta, use um pad no modo A, com **Agora** e **Enquanto Pressionado**.

Momento, duração e **Limiar de disparo** funcionam como no Live. **Launch Clip** não funciona no LUNA, que não tem Session.

## Snapshots {#snapshots}

A aba SNP guarda o estado de todos os controles de performance num instante e deixa você misturar entre os snapshots.

1. Coloque os controles no estado que quer guardar.
2. Aperte **CAPTURAR**.
3. Toque num slot vazio. O slot passa a guardar o estado atual.

São oito slots, de 1 a 8, e os quatro primeiros são os mesmos do canto direito da PERF. **Limpar slots** apaga os oito na hora, sem confirmar e sem volta.

Em **Grade (1-8)**, tocar num slot leva os controles do estado atual até o dele. O **Tempo de transição** define quanto isso demora: em **Free**, de 0,1 s a 5,0 s; em **Sync**, uma duração musical.

Em **Vetor XY (1-4)**, aparece um pad com quatro cantos, um para cada snapshot, e você arrasta o ponto para misturar os quatro.

Os parâmetros mapeados na DAW acompanham o morph durante a transição.

![Aba SNP com os oito slots de snapshot](img/snp.png)

## Sensores {#sensores}

### SNS {#sensores-sns}

A aba SNS mostra as leituras do aparelho. Cada leitura pode ser ligada a um parâmetro da DAW pelo **MAP**.

A leitura de movimento tem seis eixos: **GX**, **GY** e **GZ** do giroscópio, e **AX**, **AY** e **AZ** do acelerômetro. A leitura de orientação tem três ângulos: **YAW**, **PITCH** e **ROLL**. As chaves **Movimento visível** e **Orientação visível** mostram e escondem os painéis; elas não cortam a transmissão do sensor.

Se as leituras não se mexerem, abra a engrenagem da aba SNS, toque em **Ativar sensores** e aceite o pedido do navegador.

![Aba SNS com as leituras de movimento e orientação](img/sns.png)

### AUD {#sensores-aud}

A aba AUD abre o microfone. Ligue **Entrada de áudio**; o seletor começa em **Padrão do navegador** e lista as entradas disponíveis.

Doze leituras formam quatro grupos: **Ataques**, com **Transiente**, **Kick** e **Snare**; **Timbre**, com **Brilho**, **Centroide** e **Rolloff 95%**; **Textura**, com **Fluxo**, **Flatness** e **Dispersão**; e **Bandas**, com **Graves**, **Médios** e **Agudos**.

A aba abre em **Amplitude**. Toque num grupo, na barra do gráfico, para ver os knobs dele, como **SENS**, **RELEASE**, **CURVA**, **SUAVE** e **GANHO**.

Para modular por áudio, entre no **MAP**, escolha uma leitura e use **Bind** num parâmetro. Comece com uma faixa de saída pequena.

![Aba AUD com o gráfico e as leituras do som](img/aud.png)

### VID {#sensores-vid}

A aba VID usa a câmera para acompanhar uma mão na frente do celular. Ligue **CÂMERA** e aceite o pedido do navegador.

Para ensinar uma pose, toque em **CAPTURAR POSE** e segure a mão parada até salvar. Repita até ter três exemplos e toque em **TESTE** para ver o reconhecimento. **APAGAR ÚLTIMA** tira o exemplo mais novo, **LIMPAR** apaga todos e **+ ADICIONAR POSE** cria poses novas.

A faixa de baixo mostra a posição da mão (**X**, **Y** e **Z**), o tamanho da palma (**PALM**) e para onde ela aponta (**FACE**). Todas podem ser mapeadas.

![Aba VID com a câmera e o banco de poses](img/vid.png)

## Gravar e transporte {#gravar}

### No Live {#gravar-live}

REC e TRN dependem do AbletonOSC. Sem ele, os botões não têm efeito. Para conferir, abra **TRN** e procure **SINCRONIZADO**.

1. Pare a reprodução e abra a aba REC, em **Gravar**.
2. Toque em **ARM** nas tracks que vão gravar. **ARMAR TODAS** arma todas, ou desarma se já estiverem armadas.
3. Em **INÍCIO**, escolha **Aqui**, **Usar cursor atual** ou um marcador.
4. Em **FIM**, escolha um marcador, ou **Até STOP** para parar à mão. Com um marcador final, **PASSAGENS** grava 1, 2, 3 ou sem limite de vezes.
5. Em **PRÉ-ROLL**, escolha 1, 2 ou 4 compassos de preparação, ou OFF.
6. Toque em **REC**. **STOP** encerra.

Em **ARRANGEMENT**, **CARREGAR** mostra os clips na linha do tempo, com **ZOOM**. Em **TAKES**, com o transporte parado, marcar um take como **BOA** ou **REVISAR** renomeia o clip dele no Set.

Em **CLIP**, você grava na Session: arme as tracks, escolha uma **CENA** com slot vazio em todas elas, ajuste **DURAÇÃO** e **QUANTIZAÇÃO** e toque em **REC**. **VOLTAR AO ARR** volta ao Arrangement.

### No LUNA {#gravar-luna}

A aba REC do LUNA é outra tela, com os nomes em inglês, e não precisa do AbletonOSC. A linha do tempo mostra os marcadores da sessão, com **START** e **END** nas pontas do trecho.

1. Pare a reprodução no LUNA e abra **REC** no celular.
2. Em **UNTIL**, escolha **→ MARKER** para gravar um trecho, ou **NO END** para gravar até você parar. Para o trecho, toque em **START** ou em **END** e depois no marcador que você quer. O botão **+** cria um marcador na posição atual.
3. Toque em **ARM** na faixa que vai gravar. O **+** ao lado das faixas cria outra: vazia (**EMPTY**), cópia (**DUPLICATE**) ou cópia com os takes (**DUPLICATE + TAKES**).
4. Ajuste a preparação: **PRE-ROLL** toca 1, 2 ou 4 compassos antes, ou nenhum em **OFF**, e **COUNT-IN** conta antes de começar.
5. Com **→ MARKER**, **LOOPS** repete o trecho: 1, 2, 3 ou sem limite.
6. Toque em **REC**. O mesmo botão vira **CANCEL** durante a contagem e **STOP** durante a gravação.

**REHEARSE** toca o trecho sem gravar. **UNDO** desfaz a última ação que o LUNA permite desfazer. **PRE-ROLL**, **COUNT-IN** e **LOOPS** só mudam com o transporte parado. Limite conhecido: às vezes, depois de um take, o loop fica no trecho gravado; é só marcar de novo.

![Aba REC no LUNA, com o trecho entre START e END](img/rec.png)

Na página **TAKES**, as gravações aparecem da mais nova para a mais antiga. Toque numa para escolher. Para comparar duas do mesmo trecho e das mesmas faixas, marque **A** e **B** e toque em **COMPARE A/B**, com o transporte parado.

### Transporte {#gravar-trn}

**TRN** abre **PLAY**, **STOP**, os marcadores anterior e próximo, o **CLICK** e a lista **LOCATORS**, com os marcadores e uma busca.

![Transporte aberto pelo botão TRN](img/trn.png)

## Loops de movimento {#aut}

**AUT** grava o movimento de um dos pads XY e o repete em loop.

1. Na aba PERF, ligue **AUT** no cabeçalho.
2. Dê play na DAW. Para gravar com ela parada, segure o dedo no XY e escolha **FREE**.
3. Dê um toque curto no XY e mova quando aparecer **REC**.
4. O movimento entra em loop sozinho quando a captura termina.

O tempo do loop é **SYNC** ou **FREE**. Em SYNC você escolhe de 1 a 5 compassos; em FREE, de 1 a 30 segundos, em passos de um segundo. Os ajustes do XY, com Gravar / substituir, Reproduzir loop, Parar loop e Apagar loop, abrem com um toque longo no XY.

Segure e mova o XY durante a reprodução para tomar conta do loop na mão. Ao soltar, ele volta à fase do loop.

O **AUT** repete o movimento do XY, e os pads e LFOs não entram na gravação. No Live, ele não escreve automação no Set. No LUNA, com o XY ligado a um parâmetro e um loop gravado, segure o dedo no XY e toque em **Write to LUNA** para escrever o loop como automação.

## Ativar a licença {#ativar}

Esta seção vale só para a edição do LUNA. A extensão do Live é gratuita e não tem licença, chave nem ativação.

Na janela do add-on, cole a chave no campo de licença e aperte **Activate**. O estado da licença aparece acima do formulário, com os dias que faltam do teste ou, na licença paga, os dias que ela vale sem internet. O botão **Buy RC Surface** leva à loja e o **Get a trial** ao teste de 30 dias.

O teste começa na primeira ativação e dura 30 dias. A licença custa US$ 19,90, um pagamento só. As duas valem para um computador.

Para trocar de computador, veja [Posso trocar de computador?](#duvidas-trocar).

## Problemas {#problemas}

### O celular não conecta no Live {#problemas-conectar-live}

Celular e computador precisam estar no mesmo Wi-Fi. Rede de convidados e isolamento de clientes no roteador cortam a conexão, e a página do celular não abre. Na aba **Rede** do painel, **Diagnóstico** mostra o certificado e o firewall sem alterar nada, e **ACHAR CONFIGURAÇÃO** tenta um endereço por vez. Se o computador tiver só IP público, o painel só mostra o QR depois que você clica em **USAR** no endereço.

### O celular não conecta no LUNA {#problemas-conectar-luna}

Abra o add-on no LUNA e confira a internet nos dois aparelhos. Celular e computador precisam estar na mesma rede. Recarregue a página do celular e refaça a conexão pelo add-on. Se o add-on pedir de novo a permissão dos dois servidores, aceite.

### O navegador avisa sobre o certificado {#problemas-certificado}

É o aviso esperado na primeira conexão do Live, porque o certificado é assinado por uma autoridade criada no seu computador. No Chrome do Android, toque em Avançado e depois em Ir para o site. No Safari do iPhone, toque em Mostrar detalhes, depois em visitar este site e em Visitar. Para não ver o aviso de novo, instale a autoridade **RC Surface local CA** pela aba **Rede** do painel, na seção **Certificado**. No iOS 14.5 e anteriores o aviso não tem saída, e a conexão é bloqueada.

### A extensão não aparece no Live {#problemas-extensao}

Abra o menu **Extensions** do Live e procure RC Surface. Se o menu não existir, o seu Live não é o 12.4.5 Suite (Beta) ou mais novo. Se o menu existir mas a extensão não estiver nele, confira se o `RC-Surface-<versão>.ablx` está em User Library > Extensions, instale de novo com dois cliques e reinicie o Live.

### REC ou TRN não faz nada no Live {#problemas-osc}

REC, TRN, Launch Clip, AUT em SYNC e Deep Sync dependem do AbletonOSC. Instale-o nas Remote Scripts da User Library, cadastre-o como Control Surface em **Link/Tempo/MIDI** com Input e Output em None, e reinicie o Live. Para conferir, abra **TRN** e procure **SINCRONIZADO**.

### O sensor não dá sinal {#problemas-sensor}

Autorize o movimento no navegador e reabra a aba SNS. Se o acesso exigir um toque, use a engrenagem da aba SNS e **Ativar sensores**. Depois calibre com **CALIBRAR**, com o aparelho parado numa posição neutra. Em um computador sem sensores de movimento, a aba fica esperando a primeira leitura e não é um erro de permissão. Câmera e microfone pedem permissões próprias.

### A nota não toca no Live {#problemas-nota}

No Live, o `RC-Midi-Receiver.amxd` precisa estar na track MIDI de destino. Use o Receiver v2 (SDK / LOCAL MAX, NO UDP) e deixe só um por track. Se o dispositivo for antigo, a extensão recusa e pede a troca. Depois de escolher a faixa, saia do **MAP** e toque o controle para conferir. **Enquanto Pressionado** só funciona com tempo **Agora**.

### A ativação é recusada {#problemas-ativacao}

Confira a internet dos dois aparelhos, cole a chave completa sem espaços extras e aperte **Activate** outra vez. Se o erro persistir, envie a mensagem de erro para o suporte, sem a chave.

## Dúvidas {#duvidas}

### Posso trocar de computador? {#duvidas-trocar}

No LUNA, sim. Cole a chave paga no computador novo e aperte **Activate**: a licença passa para ele, e o antigo para de funcionar em até 14 dias. As três primeiras trocas podem ser feitas quando você quiser; depois delas, uma a cada 30 dias. Se precisar antes disso, escreva para gabwormtrad@gmail.com. O teste não troca de computador.

No Live não há licença: é só instalar a extensão no outro computador.

### Como funciona o teste? {#duvidas-teste}

O teste é da edição do LUNA: 30 dias com todas as funções, contados da primeira ativação, em um computador. Depois disso, o celular só volta a conectar com uma chave paga.

### Dois celulares ao mesmo tempo? {#duvidas-dois-celulares}

Não. O RC Surface suporta um controlador por vez. Com o celular e o navegador do computador abertos ao mesmo tempo, um atropela o outro.

### Funciona no iPhone? {#duvidas-iphone}

Sim, com Safari 15.4 ou mais novo no Live. Em iOS 14.5 e anteriores o celular não aceita o certificado do painel, e a conexão é bloqueada. No LUNA, a página do celular vem da internet, então o aviso de certificado não aparece.

### Precisa de internet? {#duvidas-internet}

No Live, não. O painel e o celular só precisam estar na mesma rede local, e os dados do Set não saem dela. No LUNA, sim, nos dois aparelhos: a página do celular, o começo da conexão e a licença passam pelos servidores do RC Surface. Depois disso, os controles vão direto de um aparelho ao outro. O rastreio de mãos e os detectores de áudio rodam no navegador do celular, offline.

### Como desfaço uma mudança? {#duvidas-desfazer}

No **MAP**, toque num controle: **Desfazer o bind** tira o destino escolhido, **Limpar o controle** tira todos os destinos dele, e **Limpar todos os mapeamentos** apaga tudo. Nenhum dos três tem volta no app. O que já mudou na DAW se desfaz na própria DAW. Antes de mudar os mapeamentos, salve um preset em **Presets**, no mesmo editor. Para voltar aos valores dos controles, use um snapshot.

### O áudio e a câmera saem do celular? {#duvidas-privacidade}

Não. A imagem e o som são analisados no navegador do celular, e só os números e os comandos saem dele. No LUNA, relatos de falha só são enviados se você autorizar, no primeiro aviso ou em **Send failure reports**, na janela do add-on.

### Qual edição do Ableton Live eu preciso? {#duvidas-edicao}

O Live 12 Suite, na versão beta 12.4.5 ou mais nova. É ela que abre extensões. O Live Standard, o Intro e o Lite não servem. Para o LUNA, a partir do 3.1.3, existe o add-on.

## Atualizar e desinstalar {#atualizar}

### No Live {#atualizar-live}

Para atualizar, baixe o `RC-Surface-<versão>.ablx` mais recente na página da [versão mais recente](https://github.com/ntworm/rc-surface/releases/latest). O Live não instala uma extensão por cima da antiga: em Settings > Extensions, abra **RC Surface**, aperte **Uninstall**, depois escolha o `.ablx` novo e reinicie o Live. Desinstalar mantém seus mapeamentos, presets e projetos. Recarregue a página do celular depois.

Para desinstalar, no Live, abra Extensions, depois Manage Extensions, e remova a entrada. Para começar do zero, apague a pasta de dados da extensão em Preferences/Extensions: ela guarda os mapeamentos, os presets e os certificados.

### No LUNA {#atualizar-luna}

Quando sai uma versão nova, a janela do add-on mostra o link **Update**, com o número dela. Baixe o arquivo novo na sua [biblioteca do Gumroad](https://app.gumroad.com/library) ou, no teste, na [página do teste](https://gabworm.gumroad.com/l/rc-surface-luna-trial), dê dois cliques e deixe o LUNA instalar por cima. A licença continua, e você não precisa ativar de novo. Recarregue a página do celular depois.

Para desinstalar, remova o add-on pelo menu de Add Ons do LUNA. A licença fica registrada no servidor; se você voltar a instalar, cole a chave de novo e aperte **Activate**.

## Ajuda {#ajuda}

Dúvidas e problemas de licença: escreva para gabwormtrad@gmail.com. Inclua a mensagem de erro do programa e o nome da versão, mas não a chave de licença.

A extensão do Live e as notas de versão ficam em [github.com/ntworm/rc-surface](https://github.com/ntworm/rc-surface). A edição do LUNA fica na [loja](https://gabworm.gumroad.com/l/rc-surface-luna), e o teste, na [página do teste](https://gabworm.gumroad.com/l/rc-surface-luna-trial).
