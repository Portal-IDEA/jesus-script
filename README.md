# Jesusscript

Este projeto e o código JavaScript nele contido são **proprietários do Portal IDEA**; o Portal IDEA é o seu titular.

Em caso de fork ou uso (total ou parcial), é obrigatório incluir a licença aplicável e **citar o autor (Portal IDEA)**.

---

## Processar salmos (TXT → JSON)

Na raiz do projeto:

```bash
node scripts/parse-salmos.js
```

Gera `data/salmos.json` e `data/salmos-revisao.md`. O relatório regista correções OCR e casos ambíguos.

## Versículo aleatório no site

1. Incluir no HTML um elemento com id `versiculo-biblico` e, opcionalmente, o atributo `data-json-url` com o caminho para o JSON (por defeito o script usa `/data/salmos.json`).
2. Incluir o script: `<script src="js/versiculo-aleatorio.js"></script>`.
3. Servir o site de forma a que o JSON seja acessível (ex.: colocar `data/salmos.json` em `public/data/` e servir a pasta `public`).

Exemplo mínimo: abrir `public/versiculo-exemplo.html`. Para evitar CORS ao usar `fetch`, servir por HTTP (ex.: `npx serve public` na pasta do projeto e aceder a `http://localhost:3000/versiculo-exemplo.html`).
