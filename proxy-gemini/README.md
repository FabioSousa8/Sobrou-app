# sobrou-proxy

Proxy serverless para a API Gemini do app **Sobrou?** e para a
verificação de vídeo do YouTube.

## Por que existe?
A chave da API Gemini fica APENAS aqui, no servidor. O app mobile nunca vê a chave.

## Endpoints

### `POST /api/gemini`
Repassa o corpo da requisição para a API Gemini (modelo definido em
`api/gemini.js`), usando a variável de ambiente `GEMINI_API_KEY`.

### `POST /api/youtube`
Recebe `{ "nome": "Crepioca de queijo" }` e responde se existe um vídeo
**real** daquela receita no YouTube, sem chave de API nova: busca a
página pública de resultados e só aceita vídeo cujo título contenha
todas as palavras significativas do nome da receita (ver
`lib/youtube.js`). Respostas:

- Encontrou: `{ "encontrado": true, "videoId": "...", "titulo": "...", "url": "https://www.youtube.com/watch?v=..." }`
- Não encontrou (ou qualquer erro): `{ "encontrado": false }` — o app
  simplesmente não mostra o botão, sem erro para o usuário.

Nunca devolve URL inventada nem link de busca genérico: só vídeo real
daquela receita, ou nada.

> **Atenção ao deploy:** adicionar ou alterar endpoints aqui só vale em
> produção depois do redeploy: `vercel --prod` dentro desta pasta,
> vinculando ao projeto Vercel **existente** (`proxy-gemini-two`), para
> a URL continuar a mesma e o app não precisar de mudança.

## Deploy (5 minutos, grátis)

1. Instale a CLI do Vercel: `npm i -g vercel`
2. Entre nesta pasta: `cd proxy-gemini`
3. Faça login: `vercel login`
4. Configure a variável de ambiente com sua chave:
   ```
   vercel env add GEMINI_API_KEY
   ```
   (cole sua chave quando pedir)
5. Deploy: `vercel --prod`
6. Anote a URL que aparecer, ex: `https://sobrou-proxy.vercel.app`
7. Abra `src/Services/ia.ts` e troque o valor de `PROXY_URL` pela sua URL + `/api/gemini`

## Dev local
```bash
npm i -g vercel
vercel dev
# roda em http://localhost:3000/api/gemini e /api/youtube
```
