
import "dotenv/config";
import express from "express";
import cors from "cors";
import { GoogleGenAI } from "@google/genai";

const app = express();
const PORT = 3000;

// التأكد من وجود مفتاح Gemini
if (!process.env.GEMINI_API_KEY) {
  console.error("خطأ: مفتاح Gemini غير موجود في ملف .env");
  process.exit(1);
}

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY
});

// انتظار قبل إعادة المحاولة
const wait = (ms) =>
  new Promise(resolve => setTimeout(resolve, ms));

// إعداد الاتصال
app.use(cors({
  origin: [
    "http://127.0.0.1:5500",
    "http://localhost:5500"
  ]
}));

app.use(express.json({ limit: "50kb" }));

// فحص السيرفر
app.get("/", (req, res) => {
  res.json({
    status: "online",
    message: "Sika AI يعمل بنجاح"
  });
});

// إرسال الطلب مع إعادة المحاولة عند الضغط
async function generateWithRetry(contents) {
  const maxAttempts = 3;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await ai.models.generateContent({
        model: "gemini-3.8-flash",
        contents,
        config: {
          systemInstruction:
            "أنت سيكا، مساعد ذكي داخل تطبيق Kada Chat. " +
            "تحدث بالعربية المصرية بشكل واضح وودود. " +
            "أجب باختصار ودقة إلا إذا طلب المستخدم التفصيل. " +
            "استخدم لغة المستخدم إذا كتب بلغة أخرى. " +
            "ساعد في التعليم والبرمجة والأسئلة العامة والكتابة. " +
            "لا تخترع معلومات إذا لم تعرف الإجابة.",

          temperature: 0.6,
          maxOutputTokens: 500
        }
      });

    } catch (error) {
      const status = Number(error.status);

      const temporaryErrors = [
        408, 429, 500, 502, 503, 504, 529
      ];

      // لا نعيد المحاولة للأخطاء غير المؤقتة
      if (
        !temporaryErrors.includes(status) ||
        attempt === maxAttempts
      ) {
        throw error;
      }

      const delay = 1500 * Math.pow(2, attempt - 1)
        + Math.floor(Math.random() * 500);

      console.log(
        `Gemini مشغول. إعادة المحاولة ${attempt + 1} بعد ${delay}ms`
      );

      await wait(delay);
    }
  }
}

// محادثة سيكا
app.post("/api/chat", async (req, res) => {
  try {
    const history = req.body?.history;

    // التحقق من المحادثة
    if (
      !Array.isArray(history) ||
      history.length === 0 ||
      history.length > 6
    ) {
      return res.status(400).json({
        error: "المحادثة غير صحيحة."
      });
    }

    const contents = [];

    for (const item of history) {
      if (
        !item ||
        !["user", "model"].includes(item.role) ||
        typeof item.text !== "string" ||
        item.text.trim().length === 0 ||
        item.text.length > 3000
      ) {
        return res.status(400).json({
          error: "يوجد نص غير صالح في المحادثة."
        });
      }

      contents.push({
        role: item.role,
        parts: [{ text: item.text }]
      });
    }

    // التأكد أن آخر رسالة من المستخدم
    if (
      contents[contents.length - 1].role !== "user"
    ) {
      return res.status(400).json({
        error: "آخر رسالة يجب أن تكون من المستخدم."
      });
    }

    // طلب الرد من Gemini
    const response = await generateWithRetry(contents);

    const reply = response.text;

    if (!reply || !reply.trim()) {
      return res.status(502).json({
        error: "سيكا لم تستطع إنشاء رد. حاول مرة أخرى."
      });
    }

    return res.json({ reply });

  } catch (error) {
    console.error("Sika API Error:", {
      status: error.status,
      message: error.message
    });

    const status = Number(error.status);

    if (status === 503 || status === 529) {
      return res.status(503).json({
        error: "Gemini مشغول حاليًا. انتظر قليلًا وحاول مرة أخرى."
      });
    }

    if (status === 429) {
      return res.status(429).json({
        error: "تم الوصول إلى حد الطلبات حاليًا. حاول لاحقًا."
      });
    }

    return res.status(500).json({
      error: "حصلت مشكلة أثناء الاتصال بسيكا. حاول مرة أخرى."
    });
  }
});

// تشغيل السيرفر
app.listen(PORT, () => {
  console.log(
    `Sika AI يعمل على http://localhost:${PORT}`
  );
});
