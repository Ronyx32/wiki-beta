# wiki-betaex

**Character Codex** — enciclopédia de personagens.

## Arquivos

| Arquivo | O que é |
| --- | --- |
| `index.html` | O site (lista, filtros e ficha de cada personagem) |
| `editor.html` | Editor para criar, editar e excluir personagens, o mundo e o mapa |
| `mundo.html` | Locais, itens, facções e criaturas |
| `mapa.html` | Mapa interativo com os locais (e mapas dentro dos locais) |
| `media.js` | Galeria de fotos e tema musical das fichas do mundo |
| `cartas.html` | Cartas holográficas de cada personagem e forma |
| `characters.json` | Os dados de todos os personagens |
| `world.json` | Locais, itens, facções, criaturas e a imagem do mapa |
| `shared.js` | Código usado por todas as páginas (menu, ligações, efeitos) |
| `portrait-fx.js` | Retrato vivo da ficha (partículas, energia, olhos, vento, profundidade, névoa) |
| `mundo.css`, `cartas.css` | Visual das páginas novas |
| `codex.css` | O visual, usado pelas duas páginas |
| `images/` | As imagens dos personagens |
| `music/` | Músicas enviadas pelo editor (temas sem anúncios) |

## Como adicionar um personagem

1. Abra o site e clique em **Editor de personagens** no rodapé (ou vá direto em `/editor.html`).
2. Na primeira vez, conecte ao GitHub (veja abaixo).
3. Clique em **Novo personagem** e siga as 9 etapas: Identidade, Imagens (principal + galeria), Atributos, Formas, História, Habilidades, Relações e mundo, Tema musical e Revisar.
4. Clique em **Salvar no site**. A foto e a ficha vão para este repositório em um único commit e o site atualiza em cerca de 1 minuto.

O editor guarda um rascunho no aparelho enquanto você preenche. Se fechar a página, é só voltar e tocar em **Continuar**.

## Criar a chave de acesso do GitHub (uma vez por aparelho)

1. Abra <https://github.com/settings/personal-access-tokens/new>.
2. **Token name:** `Editor Codex`. **Expiration:** escolha uma data (ex.: 90 dias).
3. **Repository access:** *Only select repositories* → `wiki-beta`.
4. **Permissions → Repository permissions → Contents:** *Read and write*.
5. Clique em **Generate token**, copie a chave (`github_pat_…`) e cole no editor.

A chave fica guardada só no navegador onde você colou (nunca vai para o site nem para o repositório). Ela só consegue mexer no `wiki-beta`. Se perder o aparelho ou achar que alguém viu a chave, apague-a em <https://github.com/settings/personal-access-tokens>.

## Editar à mão (opcional)

Também dá para editar `characters.json` direto pelo GitHub. Cada personagem tem: `id`, `name`, `rarity` (`comum`, `incomum`, `raro`, `epico`, `mitico`, `lendario`, `calamidades`), `image`, `emoji`, `stats` (0 a 100), `story` (HTML com `<h3>` e `<p>`), `relationships`, `abilities` e, opcionalmente, `gallery` (fotos extras: `[{ "src": "./images/foto.jpg", "caption": "legenda" }]`) e `theme` (música do YouTube: `{ "youtube": "link", "title": "", "artist": "", "start": 0 }`).

## Tema musical

Cada personagem pode ter uma música: um **arquivo enviado** (recomendado) ou um link do YouTube. Ela começa a tocar quando alguém abre a ficha do personagem e para quando a ficha é fechada. No editor, é a etapa **Tema musical**: cole o link (botão **Compartilhar → Copiar link** no YouTube) e, se quiser, o nome, o artista e o segundo em que a música deve começar.

Alguns navegadores (principalmente no iPhone) não deixam tocar som sozinho; nesse caso aparece "Toque no play para ouvir o tema". Vídeos em que o dono bloqueou a incorporação não tocam fora do YouTube; o site mostra um link para abrir no YouTube.

- **Arquivo de música (sem anúncios):** na etapa Tema musical, "📁 Escolher arquivo de música" (MP3, M4A ou OGG, até 15 MB). O arquivo vai para a pasta `music/` e a ficha toca direto do site, sem YouTube e sem anúncios. O editor também acha o ritmo (BPM) sozinho para o retrato vivo. Formas podem ter arquivo próprio. Envie só músicas que você pode publicar (suas, ou com licença livre): o repositório é público.
- Com arquivo e link ao mesmo tempo, vale o arquivo.

## Galeria de fotos

Cada personagem pode ter até 12 fotos extras, que aparecem em destaque no topo da ficha (com setas, miniaturas, deslizar no celular e foto ampliada ao tocar). A imagem principal é sempre a primeira foto. No editor, fica na etapa **Imagens**, em "Galeria de fotos".

## Formas e transformações

Na etapa **Formas** do editor, cada personagem pode ganhar formas (ex.: Desperto, Forma Final), cada uma com nome, raridade, imagem, descrição e atributos próprios. Em **✨ Identidade da forma**, cada uma também pode ter cor de aura, música própria (troca ao transformar), habilidades que ela libera e até 6 fotos. Atalhos: **📋 Copiar** atributos da forma anterior, **⬆️ +10% em tudo** e **▶ Ver prévia da transformação**.

Na ficha, o visitante **segura** o botão **⚡ Segure para transformar** até o anel encher (no teclado, Enter transforma direto). Vem uma cena: a tela escurece, a energia converge, flash, onda de choque e o nome da forma em destaque, com a mudança de rank e as habilidades novas. Depois, cada atributo mostra quanto subiu ou caiu e o radar guarda a forma anterior como sombra tracejada. A página inicial mostra o selo **⚡ N formas** e o filtro **Com transformação**.

Nas cartas, cada forma vira uma carta, o verso mostra **Evolui para…** e a carta ampliada tem o botão **⚡ Evoluir**.

## Mundo e mapa

Na tela inicial do editor, aba **Mundo**, você cria **Locais**, **Itens e armas**, **Facções** e **Criaturas**. Na etapa **Relações e mundo** de cada personagem, você escolhe onde ele vive, a facção e os itens que usa. Tudo fica ligado: a ficha do personagem mostra o local, a facção e os itens, e a ficha do local mostra quem vive lá.

Na aba **Mapa** do editor, você envia a imagem do mapa e posiciona cada local tocando no mapa. Sem imagem, o site usa um céu estrelado.

**Mapas dentro do mapa:** na ficha de um local, escolha **Fica dentro de** (por exemplo, a Biblioteca fica dentro da Academia Arcana) e, se quiser, envie o **Mapa deste lugar** (a planta da Academia). No site, o marcador ganha o botão **🚪 Entrar**, que abre o mapa de dentro, com um caminho no topo (Universo › Academia Arcana) para voltar.

**Rostos no mapa:** os marcadores mostram as fotos de quem vive em cada lugar.

**Galeria e música no mundo:** locais, itens, facções e criaturas também podem ter galeria de fotos (até 12) e tema musical do YouTube, que toca quando alguém abre a ficha. O código fica em `media.js`.

## Cartas holográficas

A página **Cartas** mostra cada personagem (e cada forma) como uma carta colecionável:

- **Acabamento por raridade:** Comum fosco, Raro metalizado, Épico holográfico, Lendário em ouro com relevo, Mítico com chamas na borda e Calamidades com arte de borda a borda.
- **Rank e Poder:** calculados somando os atributos (SSS, SS, S, A, B, C, D), também mostrados na ficha.
- **Toque para abrir, segure para virar.** Na carta ampliada: arraste para inclinar, deslize rápido para trocar, ou use "Mover com o celular".
- **Baixar:** só a frente, ou frente + verso com um QR Code que abre a ficha.
- **Edição Especial:** de vez em quando, ao abrir uma carta, aparece uma versão rara com fundo de galáxia. As encontradas ficam contadas no aparelho.
- **No editor (etapa Identidade):** "Nome curto na carta" e o estilo do verso (Cósmico, Runas, Chamas, Gelo, Sombra).
- **Leveza:** as cartas, os cards da página inicial e as miniaturas da galeria usam versões leves em `images/thumbs/` (400 px). A foto grande só carrega quando aparece na tela. O editor cria a miniatura sozinho a cada foto enviada; se faltar alguma, o site usa a foto grande. Telas mais nítidas recebem a versão `-hd` (720 px), e a versão `-tiny` (24 px) aparece desfocada enquanto a imagem carrega; o editor também cria as duas.
- **Ponto de foco:** em "Imagens", toque no rosto do personagem. O site guarda isso em `"imageFocus": "52% 37%"` e usa esse ponto sempre que a imagem precisa ser cortada (card vertical, retrato da ficha, carta, mapa).
- **Foto ampliada:** toque duplo ou pinça dão zoom (no computador, duplo clique ou a roda do mouse), arrastar move a foto ou troca de foto, e um toque esconde os botões. A galeria da ficha toma o formato de cada foto.

## Retrato vivo

O retrato no topo da ficha ganha movimento (desligado para quem pede "reduzir movimento"):

- **Energia pulsando (automático):** o site acha as partes da arte que já brilham (cabelo de energia, raios, brasas) e faz só elas pulsarem. Na transformação, brilham forte.
- **No editor, etapa Imagens → ✨ Retrato vivo:**
  - **Elemento** (Gelo, Fogo, Raio, Sombra, Cosmos, Natureza): partículas e névoa no retrato e em volta dele. Raio também solta relâmpagos na cor da aura.
  - **👁️ Olhos:** toque no centro de cada olho (até 4). Eles acendem de tempos em tempos e forte na transformação.
  - **🌬️ Partes ao vento:** pinte cabelo, capa ou roupa solta; só isso balança.
  - **✂️ Contorno:** arraste um retângulo em volta do personagem e o editor separa personagem e fundo sozinho. Se algo ficar errado, risque com ➕ Personagem ou ➖ Fundo (o recorte se refaz) ou use ↩️ Desfazer. Na ficha, personagem e fundo passam a se mover separados, com partículas e névoa entre eles. Nos cards, a cabeça do personagem sai por cima da moldura.
- **🥁 Ritmo:** com arquivo de música, o ritmo é detectado sozinho. Com link do YouTube, use "🎤 Detectar pelo microfone": a música toca em voz alta (sem fone) e o editor escuta por 20 segundos, tudo no aparelho, sem gravar nem enviar nada. Ou, à mão, toque em "▶ Tocar para medir" e depois em "🥁 Toque no ritmo" junto com a batida. O editor calcula o BPM e onde cai a primeira batida (`"bpm"` e `"beatOffset"` dentro de `"theme"`). Com a música tocando na ficha, a energia pulsa em cada batida, os olhos acendem nas batidas fortes e vem um brilho maior a cada frase (com relâmpago, no elemento Raio). Formas com música própria medem o ritmo no mesmo lugar ("Ritmo de").
- Fica guardado em `"element"`, `"eyes"`, `"windMask"` e `"cutMask"`. Olhos e máscaras valem para a imagem principal; formas com imagem própria usam só a energia e o elemento. Trocar a imagem apaga as marcações antigas.

## Links diretos

- Personagem: `index.html#p/1`
- Ficha do mundo: `mundo.html#locais/academia-arcana`
- Local no mapa: `mapa.html#local/academia-arcana`
- Mapa de dentro de um local: `mapa.html#dentro/academia-arcana`
- Carta: `cartas.html#c/1`
