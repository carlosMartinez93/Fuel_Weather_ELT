# Radar Combustível (app Android)

App em Expo (React Native) que mostra o preço da gasolina, do etanol e do diesel na sua cidade, com tendência
semanal, calculadora etanol x gasolina para o seu carro e a lista de postos pesquisados pela ANP.

É a camada de produto deste repositório: o pipeline (Python, BigQuery, dbt, GitHub Actions) gera os dados, e o app
só lê arquivos JSON estáticos publicados no GitHub Pages.

## Arquitetura

```mermaid
flowchart LR
  ANP[ANP: últimas 4 semanas, por posto] -->|ingestion/anp_latest_prices.py| BR[bronze_anp_station_prices]
  BDD[Base dos Dados: histórico] --> STG
  BR --> STG[app_stg_station_prices]
  STG --> CITY[app_dim_city]
  STG --> WEEK[app_fct_city_weekly_prices]
  STG --> ST[app_station_latest_prices]
  CITY & WEEK & ST -->|scripts/export_app_json.py| JSON[GitHub Pages /data/v1]
  JSON --> APP[App Expo]
```

- O workflow `pages.yml` roda às segundas e quintas: baixa os arquivos da ANP, roda `dbt build` dos modelos do app
  com testes, exporta o JSON e publica junto com a documentação do dbt.
- O app nunca consulta o BigQuery: sem credencial no aparelho, sem custo por usuário, e o CDN do GitHub Pages
  aguenta qualquer volume.
- Sem internet, o app mostra a última cópia salva no aparelho e avisa.

## Limites do dado (e por que o app fala deles)

O Levantamento de Preços da ANP é uma pesquisa amostral, semanal, em cerca de 460 cidades. Não existe preço em tempo
real por posto em dado aberto. O app mostra a mediana e a faixa típica (p10 a p90) da cidade, e o último preço
coletado em cada posto, sempre com a data.

## Rodar no celular (sem Mac)

```bash
cd app
npm install -q
npm test            # testes da lógica da calculadora
npm run typecheck
npx expo start      # abre um QR code: leia com o app Expo Go no Android
```

## Gerar o APK e o AAB (na nuvem, com EAS)

```bash
npm install -q -g eas-cli
eas login
eas build:configure          # só na primeira vez: liga o projeto à sua conta Expo
eas build -p android --profile preview      # APK para instalar e testar
eas build -p android --profile production   # AAB para a Google Play
eas submit -p android                        # envia o AAB para a Play Console
```

Para iOS no futuro: `eas build -p ios` compila na nuvem da Expo, sem Mac. Precisa da conta Apple Developer
(US$ 99 por ano).

## Estrutura

| Pasta | O que tem |
|---|---|
| `App.tsx` | Cabeçalho com a cidade, abas e seletor de cidade |
| `src/screens` | Preços, Etanol x Gasolina, Postos, Sobre, seletor de cidade |
| `src/logic.ts` | Cálculo de custo por km e ponto de equilíbrio (funções puras, testadas em `tests/`) |
| `src/api.ts` | Download do JSON com cache local para uso offline |
| `src/notifications.ts` | Lembrete semanal local (sem servidor de push) |
