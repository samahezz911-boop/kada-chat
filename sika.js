
const openBtn = document.getElementById("openSikaBtn");
const closeBtn = document.getElementById("closeSikaBtn");
const panel = document.getElementById("sikaPanel");
const form = document.getElementById("sikaForm");
const input = document.getElementById("sikaInput");
const messages = document.getElementById("sikaMessages");
const status = document.getElementById("sikaStatus");
const sendBtn = document.getElementById("sikaSendBtn");

let history = [];
let busy = false;

openBtn.onclick = () => {
  panel.hidden = false;
  input.focus();
};

closeBtn.onclick = () => {
  panel.hidden = true;
};

function addBubble(text, type) {
  const bubble = document.createElement("div");

  bubble.className = "sika-bubble " +
    (type === "user" ? "sika-user" : "sika-bot");

  bubble.textContent = text;
  messages.appendChild(bubble);
  messages.scrollTop = messages.scrollHeight;

  return bubble;
}

form.addEventListener("submit", async event => {
  event.preventDefault();

  const text = input.value.trim();

  if (!text || busy) return;

  busy = true;
  sendBtn.disabled = true;
  input.disabled = true;

  addBubble(text, "user");

  history.push({
    role: "user",
    text
  });

  input.value = "";
  status.textContent = "سيكا بيفكر...";

  try {
    const response = await fetch("http://localhost:3000/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        history: history.slice(-12)
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "حدث خطأ في الاتصال.");
    }

    const reply = data.reply || "لم يصل رد من سيكا.";

    addBubble(reply, "bot");

    history.push({
      role: "model",
      text: reply
    });

    history = history.slice(-12);

    status.textContent = "";

  } catch (error) {
    console.error("Sika:", error);

    history.pop();

    status.textContent =
      error.message || "تعذر الاتصال بسيكا.";
  } finally {
    busy = false;
    sendBtn.disabled = false;
    input.disabled = false;
    input.focus();
  }
});
