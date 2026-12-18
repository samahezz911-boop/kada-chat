
import {
  auth,
  db,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut
} from "./firebase.js";

import {
  collection,
  addDoc,
  query,
  orderBy,
  onSnapshot,
  serverTimestamp,
  doc,
  setDoc,
  getDoc,
  where
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

import {
  sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";

// عناصر التطبيق
const $ = id => document.getElementById(id);

const authSection = $("authSection");
const chatSection = $("chatSection");
const emailInput = $("email");
const passwordInput = $("password");
const authMessage = $("authMessage");
const chatMessage = $("chatMessage");
const messages = $("messages");
const messageInput = $("messageInput");
const settingsModal = $("settingsModal");

let unsubscribeMessages = null;
let unsubscribeGroups = null;
let firstMessageSnapshot = true;
let currentChat = { type: "public", id: "public" };

// الأخطاء
function showError(error) {
  const errors = {
    "auth/email-already-in-use": "هذا البريد مسجل بالفعل.",
    "auth/invalid-email": "البريد الإلكتروني غير صحيح.",
    "auth/weak-password": "كلمة المرور يجب أن تكون 6 أحرف على الأقل.",
    "auth/invalid-credential": "البريد أو كلمة المرور غير صحيحة.",
    "auth/network-request-failed": "تحقق من اتصال الإنترنت.",
    "auth/too-many-requests": "محاولات كثيرة، حاول لاحقًا.",
    "permission-denied": "ليس لديك صلاحية تنفيذ هذه العملية."
  };

  return errors[error.code] || error.message;
}

// إنشاء حساب
$("registerBtn").onclick = async () => {
  const email = emailInput.value.trim();
  const password = passwordInput.value;

  authMessage.textContent = "";

  if (!email || !password) {
    authMessage.textContent = "اكتب البريد وكلمة المرور.";
    return;
  }

  try {
    await createUserWithEmailAndPassword(auth, email, password);
  } catch (error) {
    authMessage.textContent = showError(error);
  }
};

// تسجيل الدخول
$("loginBtn").onclick = async () => {
  const email = emailInput.value.trim();
  const password = passwordInput.value;

  authMessage.textContent = "";

  if (!email || !password) {
    authMessage.textContent = "اكتب البريد وكلمة المرور.";
    return;
  }

  try {
    await signInWithEmailAndPassword(auth, email, password);
  } catch (error) {
    authMessage.textContent = showError(error);
  }
};

// بيانات المستخدم
function getDisplayName() {
  return localStorage.getItem("kadaDisplayName") || "";
}

function updateProfile() {
  const user = auth.currentUser;
  if (!user) return;

  $("profileName").textContent =
    getDisplayName() || "مستخدم Kada Chat";

  $("profileEmail").textContent = user.email || "";
  $("accountEmail").textContent = user.email || "";
  $("displayName").value = getDisplayName();
}

// ضغط الصورة قبل حفظها
function compressImage(file) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const objectUrl = URL.createObjectURL(file);

    image.onload = () => {
      try {
        const canvas = document.createElement("canvas");

        const maxSize = 256;
        let width = image.width;
        let height = image.height;

        if (width > height) {
          if (width > maxSize) {
            height = Math.round(height * maxSize / width);
            width = maxSize;
          }
        } else {
          if (height > maxSize) {
            width = Math.round(width * maxSize / height);
            height = maxSize;
          }
        }

        canvas.width = width;
        canvas.height = height;

        const context = canvas.getContext("2d");

        if (!context) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error("تعذر معالجة الصورة."));
          return;
        }

        context.drawImage(image, 0, 0, width, height);

        const imageData = canvas.toDataURL("image/jpeg", 0.7);

        URL.revokeObjectURL(objectUrl);
        resolve(imageData);
      } catch (error) {
        URL.revokeObjectURL(objectUrl);
        reject(error);
      }
    };

    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("تعذر فتح الصورة."));
    };

    image.src = objectUrl;
  });
}

// عرض صورة البروفايل
function displayProfileImage(imageUrl) {
  const avatar = $("profileAvatar");
  if (!avatar) return;

  avatar.replaceChildren();

  if (imageUrl) {
    const img = document.createElement("img");
    img.src = imageUrl;
    img.alt = "صورة البروفايل";
    img.className = "profile-image";

    avatar.appendChild(img);
  } else {
    avatar.textContent = "👤";
  }
}

// تحميل صورة البروفايل من Firestore
async function loadProfileImage() {
  const user = auth.currentUser;
  if (!user) return;

  try {
    const profileRef = doc(db, "users", user.uid);
    const profileSnap = await getDoc(profileRef);

    if (profileSnap.exists()) {
      const imageUrl = profileSnap.data().photoURL;
      displayProfileImage(imageUrl || "");
    } else {
      displayProfileImage("");
    }
  } catch (error) {
    console.error("Profile image:", error);
  }
}

// اختيار وحفظ صورة البروفايل
$("profileImageInput").addEventListener("change", async event => {
  const file = event.target.files[0];
  const user = auth.currentUser;

  if (!file || !user) return;

  if (!file.type.startsWith("image/")) {
    alert("اختر ملف صورة صحيح.");
    event.target.value = "";
    return;
  }

  if (file.size > 5 * 1024 * 1024) {
    alert("حجم الصورة الأصلية يجب ألا يتجاوز 5 ميجابايت.");
    event.target.value = "";
    return;
  }

  try {
    $("profileAvatar").textContent = "جارٍ تجهيز الصورة...";

    const compressedImage = await compressImage(file);

    // حفظ الصورة داخل مستند المستخدم في Firestore
    await setDoc(doc(db, "users", user.uid), {
      photoURL: compressedImage,
      email: user.email
    }, { merge: true });

    displayProfileImage(compressedImage);

    alert("تم تحديث صورة البروفايل بنجاح.");
  } catch (error) {
    console.error("Save profile image:", error);
    alert("تعذر حفظ الصورة: " + showError(error));
    await loadProfileImage();
  }

  event.target.value = "";
});

// متابعة المستخدم
onAuthStateChanged(auth, async user => {
  if (unsubscribeMessages) unsubscribeMessages();
  if (unsubscribeGroups) unsubscribeGroups();

  unsubscribeMessages = null;
  unsubscribeGroups = null;

  messages.replaceChildren();
  authMessage.textContent = "";
  chatMessage.textContent = "";
  firstMessageSnapshot = true;

  if (user) {
    authSection.hidden = true;
    chatSection.hidden = false;

    updateProfile();
    await loadProfileImage();

    startChat();
    startGroups();
  } else {
    authSection.hidden = false;
    chatSection.hidden = true;
    settingsModal.hidden = true;
  }
});

// استقبال الرسائل
function startChat() {
  let q;

  if (currentChat.type === "public") {
    q = query(
      collection(db, "messages"),
      orderBy("createdAt", "asc")
    );
  } else {
    q = query(
      collection(db, "groupMessages"),
      where("groupId", "==", currentChat.id),
      orderBy("createdAt", "asc")
    );
  }

  if (unsubscribeMessages) unsubscribeMessages();

  unsubscribeMessages = onSnapshot(q, snapshot => {
    messages.replaceChildren();

    snapshot.forEach(messageDoc => {
      const data = messageDoc.data();

      const item = document.createElement("div");
      item.className = "message";

      const sender = document.createElement("strong");
      sender.textContent = (data.name || "مستخدم") + ": ";

      const content = document.createElement("span");
      content.textContent = data.text || "";

      item.append(sender, content);
      messages.appendChild(item);
    });

    messages.scrollTop = messages.scrollHeight;

    if (firstMessageSnapshot) {
      firstMessageSnapshot = false;
      return;
    }

    if (
      localStorage.getItem("kadaNotifications") === "true" &&
      "Notification" in window &&
      Notification.permission === "granted"
    ) {
      snapshot.docChanges().forEach(change => {
        const data = change.doc.data();

        if (
          change.type === "added" &&
          data.uid !== auth.currentUser?.uid
        ) {
          new Notification("رسالة جديدة في Kada Chat", {
            body: (data.name || "مستخدم") + ": " + (data.text || "")
          });
        }
      });
    }
  }, error => {
    chatMessage.textContent =
      "خطأ في استقبال الرسائل: " + error.message;
  });
}

// إرسال الرسائل
async function sendMessage() {
  const text = messageInput.value.trim();
  const user = auth.currentUser;

  if (!text || !user) return;

  try {
    const data = {
      text,
      name: getDisplayName() || user.email || "مستخدم",
      uid: user.uid,
      createdAt: serverTimestamp()
    };

    if (currentChat.type === "public") {
      await addDoc(collection(db, "messages"), data);
    } else {
      await addDoc(collection(db, "groupMessages"), {
        ...data,
        groupId: currentChat.id
      });
    }

    messageInput.value = "";
    chatMessage.textContent = "";
  } catch (error) {
    chatMessage.textContent =
      "تعذر إرسال الرسالة: " + showError(error);
  }
}

$("sendBtn").onclick = sendMessage;

messageInput.addEventListener("keydown", event => {
  if (event.key === "Enter") sendMessage();
});

// الإيموجي
$("emojiBtn").onclick = () => {
  $("emojiPicker").hidden = !$("emojiPicker").hidden;
};

document.querySelectorAll("#emojiPicker button").forEach(button => {
  button.onclick = () => {
    messageInput.value += button.textContent;
    messageInput.focus();
    $("emojiPicker").hidden = true;
  };
});

// إنشاء المجموعات
$("createGroupBtn").onclick = () => {
  $("groupModal").hidden = false;
  $("groupName").value = "";
  $("groupMembers").value = "";
  $("groupMessage").textContent = "";
};

$("closeGroupModal").onclick = () => {
  $("groupModal").hidden = true;
};

$("saveGroupBtn").onclick = async () => {
  const user = auth.currentUser;
  const name = $("groupName").value.trim();

  if (!user || !name) {
    $("groupMessage").textContent = "اكتب اسم المجموعة.";
    return;
  }

  try {
    const groupRef = await addDoc(collection(db, "groups"), {
      name,
      owner: user.uid,
      members: [user.uid],
      createdAt: serverTimestamp()
    });

    $("groupMessage").textContent =
      "تم إنشاء المجموعة بنجاح.";

    $("groupModal").hidden = true;
    openGroup(groupRef.id, name);
  } catch (error) {
    $("groupMessage").textContent =
      "تعذر إنشاء المجموعة: " + showError(error);
  }
};

// استقبال المجموعات
function startGroups() {
  const user = auth.currentUser;
  if (!user) return;

  const q = query(
    collection(db, "groups"),
    where("members", "array-contains", user.uid)
  );

  unsubscribeGroups = onSnapshot(q, snapshot => {
    const list = $("groupsList");
    list.replaceChildren();

    snapshot.forEach(groupDoc => {
      const data = groupDoc.data();
      const button = document.createElement("button");

      button.className = "conversation";
      button.textContent = "👥 " + data.name;
      button.onclick = () => openGroup(groupDoc.id, data.name);

      list.appendChild(button);
    });
  }, error => {
    chatMessage.textContent =
      "تعذر تحميل المجموعات: " + showError(error);
  });
}

// فتح مجموعة
function openGroup(id, name) {
  currentChat = { type: "group", id };

  $("chatTitle").textContent = name;
  $("chatSubtitle").textContent = "مجموعة";
  firstMessageSnapshot = true;

  startChat();
}

// المحادثة العامة
document.querySelector(".conversation.active").onclick = () => {
  currentChat = { type: "public", id: "public" };

  $("chatTitle").textContent = "المحادثة العامة";
  $("chatSubtitle").textContent = "غرفة دردشة عامة";

  firstMessageSnapshot = true;
  startChat();
};

// تسجيل الخروج
$("logoutBtn").onclick = async () => {
  try {
    await signOut(auth);
  } catch (error) {
    chatMessage.textContent = showError(error);
  }
};

// الإعدادات
$("settingsBtn").onclick = () => {
  settingsModal.hidden = false;
  updateProfile();
  syncSettings();
};

$("closeSettings").onclick = () => {
  settingsModal.hidden = true;
};

settingsModal.addEventListener("click", event => {
  if (event.target === settingsModal) {
    settingsModal.hidden = true;
  }
});

// التنقل بين صفحات الإعدادات
const settingsHome = $("settingsHome");
const settingsPages = $("settingsPages");
const allSettingsPages = document.querySelectorAll(".settings-page");

document.querySelectorAll("[data-page]").forEach(button => {
  button.onclick = () => {
    const page = $(button.dataset.page);
    if (!page) return;

    settingsHome.hidden = true;
    settingsPages.hidden = false;

    allSettingsPages.forEach(item => item.hidden = true);
    page.hidden = false;

    $("settingsTitle").textContent =
      button.querySelector("strong")?.textContent || "الإعدادات";

    if (page.id === "accountPage") updateProfile();
    if (page.id === "storagePage") calculateStorage();

    if (page.id === "invitePage") {
      $("inviteLink").value = location.href;
    }
  };
});

$("backSettings").onclick = () => {
  settingsPages.hidden = true;
  settingsHome.hidden = false;
  $("settingsTitle").textContent = "الإعدادات";
};

// الاسم الشخصي
const displayName = $("displayName");
displayName.value = getDisplayName();

// المظهر والألوان
const themeSelect = $("themeSelect");
const colorSelect = $("colorSelect");
const pageTheme = $("pageTheme");
const pageColor = $("pageColor");

function applyKadaTheme() {
  const theme = localStorage.getItem("kadaTheme") || "light";
  const color = localStorage.getItem("kadaColor") || "#008069";

  document.body.classList.toggle("dark-mode", theme === "dark");
  document.body.style.setProperty("--main-color", color);
}

function syncSettings() {
  const theme = localStorage.getItem("kadaTheme") || "light";
  const color = localStorage.getItem("kadaColor") || "#008069";

  themeSelect.value = theme;
  pageTheme.value = theme;
  colorSelect.value = color;
  pageColor.value = color;
  displayName.value = getDisplayName();

  const enabled =
    localStorage.getItem("kadaNotifications") === "true";

  $("notificationsToggle").checked = enabled;
  $("pageNotifications").checked = enabled;
}

applyKadaTheme();
syncSettings();

// حفظ الإعدادات
$("saveSettings").onclick = () => {
  localStorage.setItem("kadaDisplayName", displayName.value.trim());
  localStorage.setItem("kadaTheme", themeSelect.value);
  localStorage.setItem("kadaColor", colorSelect.value);

  const enabled = $("notificationsToggle").checked;
  localStorage.setItem("kadaNotifications", String(enabled));

  if (enabled) requestNotificationPermission();

  applyKadaTheme();
  syncSettings();
  updateProfile();

  $("settingsMessage").textContent = "تم حفظ الإعدادات بنجاح.";
};

$("saveChatSettings").onclick = () => {
  localStorage.setItem("kadaTheme", pageTheme.value);
  localStorage.setItem("kadaColor", pageColor.value);

  applyKadaTheme();
  syncSettings();

  $("chatSettingsMessage").textContent =
    "تم حفظ المظهر واللون بنجاح.";
};

// الإشعارات
async function requestNotificationPermission() {
  if (!("Notification" in window)) {
    $("notificationMessage").textContent =
      "المتصفح لا يدعم الإشعارات.";
    return false;
  }

  if (Notification.permission === "granted") return true;

  const permission = await Notification.requestPermission();

  if (permission !== "granted") {
    $("notificationMessage").textContent =
      "لم تسمح للمتصفح بإرسال الإشعارات.";
    return false;
  }

  return true;
}

async function changeNotifications(enabled, element) {
  if (enabled) {
    const allowed = await requestNotificationPermission();

    if (!allowed) {
      localStorage.setItem("kadaNotifications", "false");
      syncSettings();
      return;
    }
  }

  localStorage.setItem("kadaNotifications", String(enabled));
  element.textContent = enabled
    ? "تم تفعيل الإشعارات."
    : "تم إيقاف الإشعارات.";

  syncSettings();
}

$("pageNotifications").onchange = () => {
  changeNotifications(
    $("pageNotifications").checked,
    $("notificationMessage")
  );
};

$("notificationsToggle").onchange = () => {
  changeNotifications(
    $("notificationsToggle").checked,
    $("settingsMessage")
  );
};

// تغيير كلمة المرور
$("resetPasswordBtn").onclick = async () => {
  const user = auth.currentUser;

  if (!user?.email) {
    $("accountMessage").textContent =
      "لم يتم العثور على البريد الإلكتروني.";
    return;
  }

  try {
    await sendPasswordResetEmail(auth, user.email);
    $("accountMessage").textContent =
      "تم إرسال رابط تغيير كلمة المرور إلى بريدك.";
  } catch (error) {
    $("accountMessage").textContent = showError(error);
  }
};

// حساب التخزين المحلي
function calculateStorage() {
  let total = 0;

  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    total += ((key || "").length +
      (localStorage.getItem(key) || "").length) * 2;
  }

  $("storageSize").textContent =
    (total / 1024).toFixed(2) + " KB";
}

$("clearSettingsBtn").onclick = () => {
  [
    "kadaTheme",
    "kadaColor",
    "kadaNotifications",
    "kadaDisplayName"
  ].forEach(key => localStorage.removeItem(key));

  applyKadaTheme();
  syncSettings();
  updateProfile();
  calculateStorage();

  $("storageMessage").textContent =
    "تم مسح إعدادات التطبيق المحفوظة.";
};

// دعوة صديق
$("shareInviteBtn").onclick = async () => {
  const link = $("inviteLink").value;

  try {
    if (navigator.share) {
      await navigator.share({
        title: "Kada Chat",
        text: "تعال وتواصل معي على Kada Chat",
        url: link
      });
    } else {
      await navigator.clipboard.writeText(link);
      $("inviteMessage").textContent = "تم نسخ الرابط.";
    }
  } catch {
    $("inviteMessage").textContent = "لم تتم المشاركة.";
  }
};

$("copyInviteBtn").onclick = async () => {
  try {
    await navigator.clipboard.writeText($("inviteLink").value);
    $("inviteMessage").textContent = "تم نسخ الرابط بنجاح.";
  } catch {
    $("inviteMessage").textContent = "تعذر النسخ.";
  }
};
