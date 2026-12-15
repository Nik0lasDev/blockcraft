# Blockcraft

<p align="center">
  <img src="IMG/Aventura%20Voxel%20ao%20P%C3%B4r%20do%20Sol.png" alt="Arte principal de Blockcraft: aventureiro diante de um vasto mundo voxel ao pôr do sol" width="100%" />
</p>

<p align="center">
  <strong>Explore, construa e sobreviva em um mundo 3D feito de blocos.</strong>
  <br />
  Um projeto de jogo para navegador, com exploração em primeira pessoa, construção livre e mecânicas de sobrevivência.
</p>

<p align="center">
  <a href="https://nik0lasdev.github.io/blockcraft/"><strong>▶ Jogar Blockcraft</strong></a>
  ·
  <a href="#controles"><strong>Ver controles</strong></a>
  ·
  <a href="#como-executar-localmente"><strong>Executar localmente</strong></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/status-em%20desenvolvimento-orange" alt="Status: em desenvolvimento" />
  <img src="https://img.shields.io/badge/plataforma-navegador-blue" alt="Plataforma: navegador" />
  <img src="https://img.shields.io/badge/renderiza%C3%A7%C3%A3o-Three.js-black" alt="Renderização: Three.js" />
  <img src="https://img.shields.io/badge/idioma-portugu%C3%AAs-green" alt="Idioma: português" />
</p>

---

## Sobre o projeto

**Blockcraft** é um protótipo de jogo 3D em primeira pessoa inspirado na liberdade dos jogos de construção em blocos. A experiência acontece diretamente no navegador, sem exigir a instalação de um cliente.

O projeto está em evolução contínua. A proposta atual reúne exploração de ambientes, coleta e posicionamento de blocos, gerenciamento de recursos e personalização do personagem.

## O mundo de Blockcraft

<p align="center">
  <img src="IMG/Captura%20de%20tela%202026-12-07%20075024.png" alt="Arte conceitual de Blockcraft mostrando uma vila voxel, cachoeiras, montanhas e aventureiros explorando uma região" width="82%" />
</p>

As imagens desta apresentação são artes conceituais que representam a direção visual e a atmosfera desejadas para o universo de Blockcraft. Elas não são capturas da versão jogável atual.

## Recursos disponíveis

- **Exploração em primeira pessoa:** movimentação pelo cenário com câmera controlada pelo mouse.
- **Construção e mineração:** quebre blocos do mundo e coloque novos elementos no ambiente.
- **Mundos e sementes:** crie e selecione mundos usando identificadores (*seeds*).
- **Sobrevivência:** acompanhe indicadores de vida e fome durante a partida.
- **Inventário e barra rápida:** organize materiais e selecione itens para usar.
- **Equipamento e acessórios:** quatro peças de armadura e seis espaços de acessórios com bônus próprios.
- **Criação de itens:** utilize a interface de receitas e bancada de criação.
- **Personalização:** edite a aparência do personagem com o editor de skin.
- **Interface de jogo:** menus, configurações, inventário, chat e indicadores de posição.

Os recursos e o equilíbrio das mecânicas podem mudar conforme o desenvolvimento avança.

## Sistema de acessórios

O inventário possui seis espaços independentes: amuleto, dois anéis, talismã, insígnia e relíquia. Clique em um acessório no inventário para equipá-lo; arraste-o até o espaço correspondente ou use o botão direito no espaço equipado para removê-lo.

| Acessório | Efeito |
|---|---|
| Pingente Vital | +10 de vida máxima e +1 de defesa |
| Anel da Brasa | +12% de dano corpo a corpo |
| Anel do Olhar | +12% de dano com arcos e +5% de chance crítica |
| Talismã de Éter | +15% de dano mágico e recarga de mana 20% mais rápida |
| Insígnia do Escavador | Mineração 25% mais rápida |
| Relíquia dos Ventos | +12% de velocidade e +10% de impulso no salto |

Os dois espaços de anel aceitam qualquer anel, inclusive duas unidades do mesmo tipo. Os bônus são somados. Os acessórios permanecem equipados ao salvar e carregar o mundo.

## Como jogar

Acesse a versão publicada:

**[Abrir Blockcraft no navegador](https://nik0lasdev.github.io/blockcraft/)**

Recomendamos utilizar uma versão atualizada de Chrome, Edge ou Firefox, com aceleração de hardware habilitada.

## Controles

| Tecla / ação | Função |
|---|---|
| `W` `A` `S` `D` | Movimentar-se |
| Mouse | Olhar ao redor |
| `Espaço` | Pular |
| `Shift` | Correr |
| Clique esquerdo | Quebrar bloco |
| Clique direito | Colocar bloco |
| `1` / `2` | Selecionar grama ou pedra |
| `Esc` | Pausar e liberar o mouse |

## Tecnologias

| Tecnologia | Utilização |
|---|---|
| HTML5 | Estrutura da aplicação |
| CSS3 | Interface, menus e HUD |
| JavaScript | Lógica e sistemas do jogo |
| [Three.js](https://threejs.org/) | Renderização 3D no navegador |
| GitHub Pages | Publicação da versão web |
| GitHub Actions | Fluxo automatizado de testes e publicação |

O Three.js é carregado por CDN. Por isso, é necessária uma conexão com a internet para iniciar o jogo.

## Como executar localmente

1. Clone o repositório:

   ```bash
   git clone https://github.com/Nik0lasDev/blockcraft.git
   cd blockcraft
   ```

2. Inicie um servidor HTTP local na pasta do projeto. Por exemplo, com Python:

   ```bash
   python -m http.server 8000
   ```

3. Abra [http://localhost:8000](http://localhost:8000) no navegador.

> Não é necessário instalar dependências com npm para executar a versão atual. Mantenha a conexão com a internet ativa para carregar o Three.js via CDN.

## Estrutura do repositório

```text
blockcraft/
├── .github/
│   └── workflows/       # Testes e publicação no GitHub Pages
├── IMG/                 # Artes conceituais usadas no README
├── docs/
│   └── assets/          # Recursos gráficos da documentação
├── tests/               # Testes de regressão
├── index.html           # Aplicação e jogo
├── guia-engenharia-software.md
└── README.md
```

## Desenvolvimento e contribuições

O projeto está em desenvolvimento e recebe melhorias incrementais. Antes de propor uma alteração:

1. Verifique o comportamento atual e os arquivos envolvidos.
2. Preserve os recursos existentes e evite mudanças fora do escopo.
3. Execute os testes disponíveis quando aplicável.
4. Descreva claramente o objetivo e o impacto da contribuição.

Relatos de bugs, sugestões e melhorias são bem-vindos por meio das [Issues](https://github.com/Nik0lasDev/blockcraft/issues).

## Próximos passos

O escopo pode evoluir com melhorias visuais, novos blocos e materiais, expansão das mecânicas de sobrevivência, aprimoramentos de desempenho e novas possibilidades de exploração.

## Licença

Consulte as informações de licença do repositório antes de reutilizar ou redistribuir o projeto.
