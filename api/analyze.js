export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método não permitido' });
  const apiKey = process.env.AI_API_KEY;
  if (!apiKey) return res.status(500).json({ error: 'Variável AI_API_KEY não configurada no Vercel.' });

  const { image, prompt } = req.body;
  const sys = `És um chef anti-desperdício. Analisa a imagem e o pedido ("${prompt || 'Sugere 2 refeições'}"). Responde APENAS em JSON válido: {"detected":["ingrediente 1"],"meals":[{"title":"Refeição 1","steps":"Passos rápidos","missing":["opcional"]},{"title":"Refeição 2","steps":"Passos rápidos","missing":[]}]}`;

  try {
    if (apiKey.startsWith('AIza')) {
      const r = await fetch(`https://googleapis.com{apiKey}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text: sys }, { inline_data: { mime_type: 'image/jpeg', data: image } }] }], generationConfig: { response_mime_type: "application/json" } })
      });
      const d = await r.json();
      return res.status(200).json(JSON.parse(d.candidates[0].content.parts[0].text));
    } else {
      const r = await fetch('https://openai.com', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
        body: JSON.stringify({ model: 'gpt-4o-mini', response_format: { type: "json_object" }, messages: [{ role: 'user', content: [{ type: 'text', text: sys }, { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${image}` } }] }] })
      });
      const d = await r.json();
      return res.status(200).json(JSON.parse(d.choices[0].message.content));
    }
  } catch (e) {
    return res.status(500).json({ error: 'Erro ao processar imagem na IA.' });
  }
}
