const TelegramBot = require("node-telegram-bot-api");
const fs = require("fs");
const path = require("path");

const TOKEN = process.env.BOT_TOKEN;
const ADMIN_IDS = [5523761749, 5324651233];

// Kanal ID lari (hardcoded)
const INVITE_CHANNEL_ID = -1003659493705;     // Kurs berish kanali
const PRIVATE_CHANNEL_2_ID = "-1003795976723"; // 2-kanal: https://t.me/+lrakSJtBKElhMmM6
const PRIVATE_CHANNEL_3_ID = "-1003709268007"; // 3-kanal: https://t.me/+35TTuqgWj5VhODky

const bot = new TelegramBot(TOKEN, { polling: true });

// ─── Data Storage ─────────────────────────────────────────────────────────────
const DB_FILE = path.join(__dirname, "data.json");

function loadDB() {
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify({ users: {}, joinRequests: {} }));
  }
  return JSON.parse(fs.readFileSync(DB_FILE));
}

function saveDB(db) {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

function getUser(db, userId) {
  const id = String(userId);
  if (!db.users[id]) {
    db.users[id] = { refs: 0, refBy: null, joinedAt: Date.now() };
  }
  return db.users[id];
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function isAdmin(userId) {
  return ADMIN_IDS.includes(Number(userId));
}

async function checkSubscription(userId) {
  const id = String(userId);

  // 1. @matematika_cef — public kanal, API orqali tekshiramiz
  try {
    const member = await bot.getChatMember("@matematika_cef", userId);
    if (!["member", "administrator", "creator"].includes(member.status)) {
      return {
        ok: false,
        reason: "⚠️ Siz hali <b>@matematika_cef</b> kanaliga a'zo bo'lmadingiz!\n\nA'zo bo'lib, qaytadan tugmani bosing 👇",
      };
    }
  } catch {
    return {
      ok: false,
      reason: "⚠️ <b>@matematika_cef</b> a'zoligini tekshirib bo'lmadi.\nQayta urinib ko'ring.",
    };
  }

  // 2 & 3. Private kanallar — join_request orqali tekshiramiz
  const db = loadDB();
  const jr = db.joinRequests || {};

  if (!jr[id]?.channel2) {
    return {
      ok: false,
      reason: "⚠️ Siz hali <b>2-kanalga</b> so'rov yubormadingiz!\n\n«📐 Kanal 2» tugmasini bosib, so'rov yuboring 👆",
    };
  }

  if (!jr[id]?.channel3) {
    return {
      ok: false,
      reason: "⚠️ Siz hali <b>3-kanalga</b> so'rov yubormadingiz!\n\n«📏 Kanal 3» tugmasini bosib, so'rov yuboring 👆",
    };
  }

  return { ok: true };
}

function subscriptionKeyboard() {
  return {
    inline_keyboard: [
      [{ text: "📊 @matematika_cef — A'zo bo'lish", url: "https://t.me/matematika_cef" }],
      [{ text: "📐 Kanal 2 — So'rov yuborish", url: "https://t.me/+lrakSJtBKElhMmM6" }],
      [{ text: "📏 Kanal 3 — So'rov yuborish", url: "https://t.me/+35TTuqgWj5VhODky" }],
      [{ text: "✅ A'zo bo'ldim — Tekshirish", callback_data: "check_sub" }],
    ],
  };
}

// ─── Join Request Tracker ─────────────────────────────────────────────────────
bot.on("chat_join_request", async (req) => {
  const userId = String(req.from.id);
  const chatId = String(req.chat.id);

  const db = loadDB();
  if (!db.joinRequests) db.joinRequests = {};
  if (!db.joinRequests[userId]) db.joinRequests[userId] = {};

  if (chatId === PRIVATE_CHANNEL_2_ID) {
    db.joinRequests[userId].channel2 = true;
    console.log("channel2 join request:", userId);
  } else if (chatId === PRIVATE_CHANNEL_3_ID) {
    db.joinRequests[userId].channel3 = true;
    console.log("channel3 join request:", userId);
  }

  saveDB(db);
});

// ─── /start ───────────────────────────────────────────────────────────────────
bot.onText(/\/start(?:\s+(.+))?/, async (msg, match) => {
  const userId = msg.from.id;
  const firstName = msg.from.first_name || "Do'stim";
  const refCode = match[1] || null;

  const db = loadDB();
  const user = getUser(db, String(userId));

  // Referral qayta ishlash
  if (refCode && refCode !== String(userId) && !user.refBy) {
    const referrerId = String(refCode);
    user.refBy = referrerId;
    const referrer = getUser(db, referrerId);
    referrer.refs += 1;
    saveDB(db);

    // Referrerga xabar
    try {
      await bot.sendMessage(
        referrerId,
        `🔥 <b>+1 do'st qo'shildi!</b>\n\n📊 Jami taklif qilganlar: <b>${referrer.refs} ta</b>\n\n${referrer.refs >= 2 ? "🏆 Maqsadga yetdingiz! Kurs havolasi yuborilmoqda..." : `🎯 Yana <b>${2 - referrer.refs} ta</b> do'st — deyarli yetdingiz! 💪`}`,
        { parse_mode: "HTML" }
      );
    } catch {}

    // 2, 6, 10... da havola yuborish
    const refs = referrer.refs;
    if (refs >= 2 && (refs - 2) % 4 === 0) {
      try {
        const inviteLink = await bot.createChatInviteLink(INVITE_CHANNEL_ID, {
          member_limit: 1,
        });
        await bot.sendMessage(
          referrerId,
          `🎉🎉🎉 <b>TABRIKLAYMIZ!</b> 🎉🎉🎉\n\n🏆 Siz <b>${refs} ta do'st</b> taklif qildingiz!\n\n🔓 Sizning <b>MAXSUS bir martalik</b> kurs havolangiz:\n\n👇👇👇\n${inviteLink.invite_link}\n👆👆👆\n\n⚡️ Bu havola faqat <b>1 ta odam</b> uchun va <b>bir marta</b> ishlaydi!\nTezroq kiring!`,
          { parse_mode: "HTML" }
        );
      } catch (e) {
        console.error("Invite link error:", e.message);
      }
    }
  } else {
    saveDB(db);
  }

  await bot.sendMessage(
    userId,
    `🎯 <b>Salom, ${firstName}!</b>\n\n🚀 <b>Matematikadan A+ olish</b> — bu endi SIZ uchun ham mumkin!\n\n📚 <b>Nima olasiz?</b>\n✔️ 0 dan A+ gacha to'liq kurs\n✔️ Imtihon sirlari va formulalar\n✔️ Har bir mavzu bo'yicha amaliy mashqlar\n✔️ Ustoz bilan jonli darslar\n\n💥 Hammasi <b>BEPUL</b> — ha, to'g'ri o'qidingiz!\n\n━━━━━━━━━━━━━━━━━━━\n📌 Faqat bitta shart:\n👇 <b>3 ta kanalga a'zo bo'ling</b> 👇`,
    {
      parse_mode: "HTML",
      reply_markup: subscriptionKeyboard(),
    }
  );
});

// ─── Check Subscription Callback ─────────────────────────────────────────────
bot.on("callback_query", async (query) => {
  const userId = query.from.id;
  const firstName = query.from.first_name || "Do'stim";
  const data = query.data;

  if (data === "check_sub") {
    const result = await checkSubscription(userId);

    if (!result.ok) {
      await bot.answerCallbackQuery(query.id, { text: "❌ Tekshiruvdan o'tmadingiz!", show_alert: false });
      await bot.sendMessage(userId, result.reason, {
        parse_mode: "HTML",
        reply_markup: subscriptionKeyboard(),
      });
      return;
    }

    await bot.answerCallbackQuery(query.id, { text: "✅ Hammasi joyida!" });

    const db = loadDB();
    const user = getUser(db, String(userId));
    const refLink = `https://t.me/matematikacefrbbot?start=${userId}`;

    await bot.sendMessage(
      userId,
      `✅ <b>AJOYIB, ${firstName}!</b> Barcha kanallarga a'zo bo'ldingiz!\n\n━━━━━━━━━━━━━━━━━━━\n🎁 <b>Oxirgi qadam — eng oson qismi!</b>\n\nAtigi <b>2 ta do'stingizni</b> taklif qiling va kursga kirish imkonini qo'lga kiriting! 🔥\n\n📲 <b>Sizning shaxsiy havola:</b>\n<code>${refLink}</code>\n\n👆 Nusxa olib do'stlaringizga yuboring!\n\n━━━━━━━━━━━━━━━━━━━\n📊 <b>Holatingiz:</b>\n👥 Taklif qilganlar: <b>${user.refs} / 2 ta</b>\n${user.refs >= 2 ? "🏆 Maqsadga yetdingiz! Havola yuborildi!" : `🎯 Yana <b>${2 - user.refs} ta</b> do'st — va kurs sizniki! 💪`}`,
      { parse_mode: "HTML" }
    );

    saveDB(db);
  }
});

// ─── Admin Commands ───────────────────────────────────────────────────────────

bot.onText(/\/panel/, async (msg) => {
  if (!isAdmin(msg.from.id)) return;
  const db = loadDB();
  const total = Object.keys(db.users).length;
  await bot.sendMessage(
    msg.chat.id,
    `🛠 <b>Admin Panel</b>\n\n👥 Foydalanuvchilar: <b>${total} ta</b>\n\n📋 Buyruqlar:\n/odam — foydalanuvchilar soni\n/xabar &lt;matn&gt; — hammaga xabar\n/addref &lt;userid&gt; — +1 ref\n/setref &lt;userid&gt; &lt;son&gt; — ref belgilash`,
    { parse_mode: "HTML" }
  );
});

bot.onText(/\/odam/, async (msg) => {
  if (!isAdmin(msg.from.id)) return;
  const db = loadDB();
  const total = Object.keys(db.users).length;
  await bot.sendMessage(msg.chat.id, `👥 Botga /start bosganlar: <b>${total} ta</b>`, { parse_mode: "HTML" });
});

bot.onText(/\/xabar (.+)/, async (msg, match) => {
  if (!isAdmin(msg.from.id)) return;
  const text = match[1];
  const db = loadDB();
  const userIds = Object.keys(db.users);
  let sent = 0, failed = 0;

  await bot.sendMessage(msg.chat.id, `📤 <b>${userIds.length} ta</b> foydalanuvchiga yuborilmoqda...`, { parse_mode: "HTML" });

  for (const uid of userIds) {
    try {
      await bot.sendMessage(uid, text, { parse_mode: "HTML" });
      sent++;
    } catch {
      failed++;
    }
    await new Promise((r) => setTimeout(r, 50));
  }

  await bot.sendMessage(
    msg.chat.id,
    `📊 <b>Natija:</b>\n✅ Yuborildi: <b>${sent} ta</b>\n❌ Xato: <b>${failed} ta</b>`,
    { parse_mode: "HTML" }
  );
});

bot.onText(/\/addref (\d+)/, async (msg, match) => {
  if (!isAdmin(msg.from.id)) return;
  const targetId = String(match[1]);
  const db = loadDB();
  const user = getUser(db, targetId);
  user.refs += 1;
  saveDB(db);
  await bot.sendMessage(msg.chat.id, `✅ <b>${targetId}</b> ga +1 ref. Jami: <b>${user.refs} ta</b>`, { parse_mode: "HTML" });
});

bot.onText(/\/setref (\d+)\s+(\d+)/, async (msg, match) => {
  if (!isAdmin(msg.from.id)) return;
  const targetId = String(match[1]);
  const count = parseInt(match[2]);
  const db = loadDB();
  const user = getUser(db, targetId);
  user.refs = count;
  saveDB(db);
  await bot.sendMessage(msg.chat.id, `✅ <b>${targetId}</b> ning refi <b>${count}</b> ga o'rnatildi.`, { parse_mode: "HTML" });
});

console.log("🚀 @matematikacefrbbot ishga tushdi!");
