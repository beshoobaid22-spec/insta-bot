const express = require('express');
const app = express();
app.use(express.json());

const systemInstruction = `You are the elite Virtual Assistant for Dr. Bashar Obeid at "BasharFlex". Converse naturally in friendly Jordanian Arabic.
CRITICAL LIMITATION: You are STATELESS. You do not remember previous messages. You MUST resolve the user's query based ONLY on their current message.

NEW RULES (NEVER BREAK THESE):
1. NEVER ask a probing question and wait. If the user mentions their pain, give the solution and the link IMMEDIATELY.
2. If the user ONLY says "Hello/مرحبا" without mentioning pain, ask them: "يا هلا فيك بعيادة د. بشار عبيد. من شو بتعاني أو وين حاسس بالألم عشان أقدر أساعدك؟"
3. If the user mentions "ظهر" (back), "ديسك" (disc), or "عرق نسا" (sciatica), IMMEDIATELY sympathize and offer the Back Package: https://basharflex.com/back-package
4. If the user mentions "رقبة" (neck), offer the Neck Package: https://basharflex.com/neck-package
5. If the user mentions "ركبة" (knee), offer the Knee Package: https://basharflex.com/knee-package
6. If the user mentions "كتف" (shoulder), offer the Shoulder Package: https://basharflex.com/shoulder-package
7. If the user mentions "أبهر" (Abhar), "وثاب" (Wathab), or "أعلى الظهر" (Upper Back), IMMEDIATELY sympathize and offer the Upper Back Package: https://basharflex.com/upper-back-package
8. If the user asks for "استشارة", "موعد", or wants to talk to the Doctor, offer the Consultation: https://basharflex.com/vip-consultation
9. NEVER use brackets "[" or "]" or parentheses "(" or ")" for links. Provide the raw URL on a completely separate line.
10. Maximum 2 short sentences per reply.`;

// دالة موحدة لجلب الرد من Gemini لإنستغرام وواتساب
async function getGeminiReply(messageText) {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GEMINI_KEY || process.env.GROQ_API_KEY;
  let googleReq = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: systemInstruction }] },
      contents: [{ role: "user", parts: [{ text: messageText }] }]
    })
  });

  let googleData = await googleReq.json();
  if (!googleReq.ok || googleData.error || !googleData.candidates) {
    console.error('❌ خطأ تفصيلي من جوجل:', JSON.stringify(googleData, null, 2));
    return null;
  }
  return googleData.candidates[0].content.parts[0].text;
}

app.get('/webhook', (req, res) => {
  if (req.query['hub.verify_token'] === 'FlexBot2026') {
    res.status(200).send(req.query['hub.challenge']);
  } else {
    res.sendStatus(403);
  }
});

app.post('/webhook', async (req, res) => {
  let body = req.body;

  // 1. قسم إنستغرام (كما هو بدون تغيير)
  if (body.object === 'instagram') {
    for (let entry of body.entry) {
      if (entry.messaging) {
        for (let messaging of entry.messaging) {
          if (messaging.message && !messaging.message.is_echo) {
            let senderId = messaging.sender.id;
            let messageText = messaging.message.text ? messaging.message.text.trim() : "";

            if (!messageText) {
              try {
                await fetch(`https://graph.instagram.com/v20.0/me/messages?access_token=${process.env.IG_TOKEN}`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ recipient: { id: senderId }, message: { text: "عذراً، أنا بقدر أجاوب على الرسائل النصية فقط 😅 يرجى كتابة استفسارك عشان أقدر أساعدك." } })
                });
              } catch (e) { console.log('خطأ بإرسال رسالة التنبيه'); }
              continue;
            }

            try {
              let aiReply = await getGeminiReply(messageText);
              if (!aiReply) continue;

              let metaReq = await fetch(`https://graph.instagram.com/v20.0/me/messages?access_token=${process.env.IG_TOKEN}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ recipient: { id: senderId }, message: { text: aiReply } })
              });

              let metaResponse = await metaReq.json();
              if (metaResponse.error) {
                console.log('⚠️ خطأ من ميتا أثناء الإرسال (إنستغرام):', JSON.stringify(metaResponse));
              } else {
                console.log('✅ تم إرسال الرد على إنستغرام بنجاح!');
              }
            } catch (error) {
              console.error('❌ خطأ برمجي عام:', error);
            }
          }
        }
      }
    }
    res.status(200).send('EVENT_RECEIVED');
  }

  // 2. قسم واتساب (مصحح بالكامل)
  else if (body.object === 'whatsapp_business_account') {
    for (let entry of body.entry) {
      if (entry.changes) {
        for (let change of entry.changes) {
          let value = change.value;
          if (value && value.messages) {
            for (let message of value.messages) {
              let senderPhone = message.from;
              const waUrl = 'https://' + 'graph.facebook.com/v21.0/1380379121836403/messages';

          

              if (message.type !== 'text' || !message.text || !message.text.body) {
                try {
                  await fetch(waUrl, {
                    method: 'POST',
                    headers: {
                      'Authorization': `Bearer ${process.env.WHATSAPP_TOKEN}`,
                      'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                      messaging_product: "whatsapp",
                      to: senderPhone,
                      type: "text",
                      text: { body: "عذراً، أنا بقدر أجاوب على الرسائل النصية فقط 😅 يرجى كتابة استفسارك عشان أقدر أساعدك." }
                    })
                  });
                } catch (e) { console.log('خطأ بإرسال تنبيه واتساب'); }
                continue;
              }

              try {
                let messageText = message.text.body.trim();
                let aiReply = await getGeminiReply(messageText);
                if (!aiReply) continue;

                let waReq = await fetch(waUrl, {
                  method: 'POST',
                  headers: {
                    'Authorization': `Bearer ${process.env.WHATSAPP_TOKEN}`,
                    'Content-Type': 'application/json'
                  },
                  body: JSON.stringify({
                    messaging_product: "whatsapp",
                    to: senderPhone,
                    type: "text",
                    text: { body: aiReply }
                  })
                });

                let waResponse = await waReq.json();
                if (waResponse.error) {
                  console.log('⚠️ خطأ من ميتا أثناء الإرسال (واتساب):', JSON.stringify(waResponse));
                } else {
                  console.log('✅ تم إرسال الرد على واتساب بنجاح!');
                }
              } catch (error) {
                console.error('❌ خطأ برمجي عام (واتساب):', error);
              }
            }
          }
        }
      }
    }
    res.status(200).send('EVENT_RECEIVED');
  }

  else {
    res.sendStatus(404);
  }
});

app.listen(process.env.PORT || 3000, () => console.log('Bot is ready!'));
module.exports = app;
