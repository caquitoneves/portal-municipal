export const ESTILO_MENCER = `
  :root {
    color-scheme: light;
    --tinta: #162c36;
    --marinho: #112e39;
    --verde: #006b62;
    --suave: #4d6068;
    --linha: #d7e4e3;
    --fundo: #edf4f3;
    --papel: #fff;
    font-family: "Segoe UI", Arial, sans-serif;
    color: var(--tinta);
  }
  *, *::before, *::after { box-sizing: border-box; }
  a { color: var(--verde); text-underline-offset: .2em; }
  a:focus-visible, [tabindex]:focus-visible { outline: 2px solid var(--verde); outline-offset: 3px; }
  .marca { font-size: .78em; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; }
`;
