export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método não permitido' });

  // Validação secreta do PIN de fundador no servidor
  if (req.body.action === 'verify_pin') {
    const validPin = process.env.ADMIN_PIN;
    if (validPin && req.body.pin === validPin) {
      return res.status(200).json({ ok: true });
    }
    return res.status(401).json({ ok: false });
  }

  const apiKey = process.env.AI_API_KEY;
  if (!apiKey) return res.status(500).json({ error: 'Variável AI_API_KEY não configurada no Vercel.' });

  const { image, prompt, mode, pantry } = req.body;
  const pantryContext = (pantry && pantry.length) 
    ? `Alimentos guardados na despensa (prioriza os que vencem mais cedo!): ${pantry.map(p => `${p.name} (${p.days} dias)`).join(', ')}.` 
    : 'A despensa guardada está vazia.';

  const sys = mode === 'pantry'
    ? `És um assistente de despensa. Analisa a imagem e o pedido ("${prompt || 'Fica de olho nos prazos'}"). Estima ou lê os dias até expirar cada alimento. Responde APENAS em JSON válido: {"detected":["item 1"],"items":[{"name":"Nome do produto","days":5}]}`
    : `És um chef anti-desperdício com memória. ${pantryContext} Analisa a imagem e o pedido ("${prompt || 'Sugere 2 refeições'}"). Inclui calorias estimadas por dose. Responde APENAS em JSON válido: {"detected":["ingrediente 1"],"meals":[{"title":"Refeição 1 (~450 kcal)","steps":"Passos rápidos","missing":["opcional"]},{"title":"Refeição 2 (~380 kcal)","steps":"Passos rápidos","missing":[]}]}`;

  try {
    const isGemini = apiKey.startsWith('AIza');
    const url = isGemini
      ? 'https://' + 'https://googleapis.com' + '/v1beta/models/gemini-2.5-flash:generateContent?key=' + apiKey
      : 'https://' + 'https://openai.com' + '/v1/chat/completions';

    const payload = isGemini
      ? { contents: [{ parts: [{ text: sys }, { inline_data: { mime_type: 'image/jpeg', data: image } }] }], generationConfig: { response_mime_type: "application/json" } }
      : { model: 'gpt-4o-mini', response_format: { type: "json_object" }, messages: [{ role: 'user', content: [{ type: 'text', text: sys }, { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${image}` } }] }] };

    const r = await fetch(url, {
      method: 'POST',
      headers: isGemini ? { 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
      body: JSON.stringify(payload)
    });
    const d = await r.json();
    const rawText = isGemini ? d.candidates[0].content.parts[0].text : d.choices[0].message.content;
    return res.status(200).json(JSON.parse(rawText));
  } catch (e) {
    return res.status(500).json({ error: 'Erro ao processar imagem na IA.' });
  }
}
